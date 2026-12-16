import type { RemoteVideoTile } from '../types';
import {
  buildLocalVideoConstraintAttempts,
  checkMediaEnvironment,
  classifyApiRtcErrorWithSdk,
  hasLiveVideoTracks,
  isRetryableCameraConstraintError,
  mergeRemoteTilePatch,
} from '../utils/apirtcHelpers';
import type { ApiRtcConnectCallbacks } from './apirtcService';

export interface NativeWebRtcSignalClientCallbacks extends ApiRtcConnectCallbacks {
  sendWsMessage: (payload: Record<string, unknown>) => boolean;
}

type RtcSignalPayload =
  | { type: 'offer'; sdp: RTCSessionDescriptionInit }
  | { type: 'answer'; sdp: RTCSessionDescriptionInit }
  | { type: 'candidate'; candidate: RTCIceCandidateInit };

interface PeerEntry {
  peerId: string;
  peerName: string;
  pc: RTCPeerConnection;
  remoteStream: MediaStream;
  makingOffer: boolean;
  ignoreOffer: boolean;
  isPolite: boolean;
  pendingCandidates: RTCIceCandidateInit[];
  trackCleanups: Array<() => void>;
}

const ICE_SERVERS: RTCIceServer[] = [
  { urls: ['stun:stun.l.google.com:19302', 'stun:stun1.l.google.com:19302'] },
  { urls: 'stun:stun.cloudflare.com:3478' },
];

function stopNativeMediaStream(stream: MediaStream | null | undefined): void {
  if (!stream || typeof stream.getTracks !== 'function') return;
  for (const track of stream.getTracks()) {
    try {
      track.stop();
    } catch {
      // Ignore already stopped tracks
    }
  }
}

async function probeMediaDevices(): Promise<{
  videoInputCount?: number;
  audioInputCount?: number;
  preferredVideoDeviceId?: string;
}> {
  if (typeof navigator === 'undefined' || !navigator.mediaDevices?.enumerateDevices) {
    return {};
  }
  try {
    const devices = await navigator.mediaDevices.enumerateDevices();
    const videoInputs = devices.filter((d) => d.kind === 'videoinput');
    const audioInputs = devices.filter((d) => d.kind === 'audioinput');
    return {
      videoInputCount: videoInputs.length,
      audioInputCount: audioInputs.length,
      preferredVideoDeviceId: videoInputs.find((d) => d.deviceId)?.deviceId || undefined,
    };
  } catch {
    return {};
  }
}

export class NativeWebRtcCallClient {
  private opts: NativeWebRtcSignalClientCallbacks | null = null;
  private localStream: MediaStream | null = null;
  private peers = new Map<string, PeerEntry>();
  private remoteTiles: RemoteVideoTile[] = [];
  private disposed = false;
  private audioOnlyFallback = false;
  private desiredCameraOn = true;
  private desiredMicMuted = false;

  public async joinConversation(opts: NativeWebRtcSignalClientCallbacks): Promise<void> {
    this.disposed = false;
    this.opts = opts;
    this.desiredCameraOn = !opts.audioOnly;
    this.desiredMicMuted = false;

    if (typeof RTCPeerConnection === 'undefined' || !navigator?.mediaDevices?.getUserMedia) {
      opts.onPhaseChange('error', 'WebRTC is not supported in this browser.');
      opts.onError(
        'This browser does not support WebRTC video calling. Try Chrome, Edge, Firefox, or Safari.',
        'WEBRTC_UNSUPPORTED'
      );
      return;
    }

    try {
      opts.onPhaseChange('connecting', `Connecting to ${opts.conversationName}...`);
      const wantVideo = !opts.audioOnly && this.desiredCameraOn;
      const captured = await this.captureLocalMedia(opts, wantVideo);

      if (this.disposed) {
        stopNativeMediaStream(captured.stream);
        return;
      }

      this.localStream = captured.stream;
      this.audioOnlyFallback = captured.audioOnlyFallback;
      if (this.desiredMicMuted) {
        await this.setMicMuted(true);
      }

      opts.onLocalStreamReady(captured.stream, captured.audioOnlyFallback);
      opts.onLocalTrackStateChange?.({
        hasVideo: hasLiveVideoTracks(captured.stream),
        isCameraOn:
          hasLiveVideoTracks(captured.stream) &&
          this.desiredCameraOn &&
          !captured.audioOnlyFallback,
        isMicMuted: this.desiredMicMuted,
        audioOnlyFallback: captured.audioOnlyFallback,
      });

      opts.sendWsMessage({
        type: 'rtc:join',
        conversationName: opts.conversationName,
      });

      opts.onPhaseChange('connected', 'Connected via direct WebRTC');
    } catch (err) {
      if (this.disposed) return;
      const parsed = classifyApiRtcErrorWithSdk(err, null);
      opts.onPhaseChange('error', parsed.message);
      opts.onError(parsed.message, parsed.code);
    }
  }

  public handleServerEvent(event: string, payload: Record<string, unknown>): void {
    const opts = this.opts;
    if (this.disposed || !opts) return;
    const convName = typeof payload.conversationName === 'string' ? payload.conversationName : '';
    if (convName !== opts.conversationName) return;

    if (event === 'rtc:peers') {
      const list = Array.isArray(payload.peers)
        ? (payload.peers as Array<{ userId?: string; userName?: string }>)
        : [];
      for (const peer of list) {
        if (peer?.userId && peer.userId !== opts.userId) {
          this.ensurePeerConnection(peer.userId, peer.userName || 'Partner', true);
        }
      }
      return;
    }

    if (event === 'rtc:peer-joined') {
      const peerId = typeof payload.userId === 'string' ? payload.userId : '';
      const peerName = typeof payload.userName === 'string' ? payload.userName : 'Partner';
      if (peerId && peerId !== opts.userId) {
        this.ensurePeerConnection(peerId, peerName, false);
      }
      return;
    }

    if (event === 'rtc:peer-left') {
      const peerId = typeof payload.userId === 'string' ? payload.userId : '';
      if (peerId) {
        this.removePeer(peerId);
      }
      return;
    }

    if (event === 'rtc:signal') {
      const fromUserId = typeof payload.fromUserId === 'string' ? payload.fromUserId : '';
      const fromUserName =
        typeof payload.fromUserName === 'string' ? payload.fromUserName : 'Partner';
      const signal = payload.signal as RtcSignalPayload | undefined;
      if (!fromUserId || !signal) return;
      void this.handlePeerSignal(fromUserId, fromUserName, signal);
    }
  }

  private async captureLocalMedia(
    opts: ApiRtcConnectCallbacks,
    wantVideo: boolean
  ): Promise<{ stream: MediaStream; audioOnlyFallback: boolean }> {
    const hardware = await probeMediaDevices();
    const envCheck = checkMediaEnvironment({
      isSecureContext: typeof window !== 'undefined' ? window.isSecureContext !== false : true,
      hostname: typeof window !== 'undefined' ? window.location.hostname : 'localhost',
      hasMediaDevices: typeof navigator !== 'undefined' && Boolean(navigator.mediaDevices),
      hasGetUserMedia:
        typeof navigator !== 'undefined' &&
        typeof navigator.mediaDevices?.getUserMedia === 'function',
      videoInputCount: wantVideo ? hardware.videoInputCount : undefined,
      audioInputCount: hardware.audioInputCount,
    });

    if (!envCheck.ok) {
      if (wantVideo && envCheck.code === 'MEDIA_DEVICE_NOT_FOUND') {
        opts.onError(envCheck.message, envCheck.code);
        const micOnly = await navigator.mediaDevices.getUserMedia({
          audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
          video: false,
        });
        return { stream: micOnly, audioOnlyFallback: true };
      }
      throw Object.assign(new Error(envCheck.message), { code: envCheck.code });
    }

    if (!wantVideo) {
      const audioStream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
        video: false,
      });
      return { stream: audioStream, audioOnlyFallback: Boolean(opts.audioOnly) };
    }

    const attempts = buildLocalVideoConstraintAttempts(hardware.preferredVideoDeviceId);
    let lastCameraError: unknown = null;

    for (let i = 0; i < attempts.length; i += 1) {
      try {
        const candidate = await navigator.mediaDevices.getUserMedia({
          audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
          video: attempts[i].video,
        });
        if (hasLiveVideoTracks(candidate)) {
          return { stream: candidate, audioOnlyFallback: false };
        }
        stopNativeMediaStream(candidate);
        lastCameraError = Object.assign(
          new Error('Camera stream started without an active video track.'),
          { name: 'NotFoundError', code: 'MEDIA_DEVICE_NOT_FOUND' }
        );
      } catch (err) {
        lastCameraError = err;
        const parsed = classifyApiRtcErrorWithSdk(err, null);
        if (
          parsed.code === 'MEDIA_PERMISSION_DENIED' ||
          parsed.code === 'MEDIA_DEVICE_BUSY' ||
          parsed.code === 'MEDIA_INSECURE_CONTEXT'
        ) {
          break;
        }
        if (!isRetryableCameraConstraintError(err) && i > 0) {
          break;
        }
      }
    }

    const parsedCamErr = classifyApiRtcErrorWithSdk(lastCameraError, null);
    opts.onError(parsedCamErr.message, parsedCamErr.code);

    try {
      const micOnly = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
        video: false,
      });
      return { stream: micOnly, audioOnlyFallback: true };
    } catch (micErr) {
      throw lastCameraError ?? micErr;
    }
  }

  private ensurePeerConnection(peerId: string, peerName: string, initiateOffer: boolean): PeerEntry {
    const existing = this.peers.get(peerId);
    if (existing) return existing;

    const opts = this.opts!;
    const pc = new RTCPeerConnection({ iceServers: ICE_SERVERS });
    const remoteStream = new MediaStream();
    const isPolite = opts.userId < peerId;

    const entry: PeerEntry = {
      peerId,
      peerName,
      pc,
      remoteStream,
      makingOffer: false,
      ignoreOffer: false,
      isPolite,
      pendingCandidates: [],
      trackCleanups: [],
    };
    this.peers.set(peerId, entry);

    if (this.localStream) {
      for (const track of this.localStream.getTracks()) {
        pc.addTrack(track, this.localStream);
      }
    }

    pc.onicecandidate = (ev) => {
      if (this.disposed || !ev.candidate || !this.opts) return;
      this.opts.sendWsMessage({
        type: 'rtc:signal',
        conversationName: this.opts.conversationName,
        toUserId: peerId,
        signal: { type: 'candidate', candidate: ev.candidate.toJSON() },
      });
    };

    const syncRemoteState = () => {
      if (this.disposed || !this.opts) return;
      const vidTracks = remoteStream.getVideoTracks().filter((t) => t.readyState === 'live');
      const audTracks = remoteStream.getAudioTracks().filter((t) => t.readyState === 'live');
      const hasVideo = vidTracks.length > 0;
      const hasAudio = audTracks.length > 0;
      const isVideoMuted = !hasVideo || vidTracks.every((t) => !t.enabled || t.muted);
      const isAudioMuted = !hasAudio || audTracks.every((t) => !t.enabled || t.muted);
      this.remoteTiles = mergeRemoteTilePatch(this.remoteTiles, {
        streamId: `webrtc-${peerId}`,
        contactId: peerId,
        contactName: peerName,
        mediaStream: remoteStream,
        hasVideo,
        hasAudio,
        isAudioMuted,
        isVideoMuted,
      });
      this.opts.onRemoteTilesChange(this.remoteTiles);
    };

    pc.ontrack = (ev) => {
      const track = ev.track;
      if (!remoteStream.getTracks().some((t) => t.id === track.id)) {
        remoteStream.addTrack(track);
      }
      const onChange = () => syncRemoteState();
      track.addEventListener('mute', onChange);
      track.addEventListener('unmute', onChange);
      track.addEventListener('ended', onChange);
      entry.trackCleanups.push(() => {
        track.removeEventListener('mute', onChange);
        track.removeEventListener('unmute', onChange);
        track.removeEventListener('ended', onChange);
      });
      syncRemoteState();
    };

    pc.onnegotiationneeded = async () => {
      if (this.disposed || !this.opts) return;
      try {
        entry.makingOffer = true;
        await pc.setLocalDescription();
        if (pc.localDescription) {
          this.opts.sendWsMessage({
            type: 'rtc:signal',
            conversationName: this.opts.conversationName,
            toUserId: peerId,
            signal: { type: 'offer', sdp: pc.localDescription },
          });
        }
      } catch {
        // Ignore transient negotiation races
      } finally {
        entry.makingOffer = false;
      }
    };

    pc.onconnectionstatechange = () => {
      if (pc.connectionState === 'failed') {
        pc.restartIce?.();
      }
    };

    // Seed initial remote tile immediately once peer enters room
    syncRemoteState();

    if (initiateOffer) {
      void (async () => {
        if (this.disposed || !this.opts) return;
        try {
          entry.makingOffer = true;
          const offer = await pc.createOffer();
          await pc.setLocalDescription(offer);
          if (pc.localDescription) {
            this.opts.sendWsMessage({
              type: 'rtc:signal',
              conversationName: this.opts.conversationName,
              toUserId: peerId,
              signal: { type: 'offer', sdp: pc.localDescription },
            });
          }
        } catch {
          // Ignore transient offer failure
        } finally {
          entry.makingOffer = false;
        }
      })();
    }

    return entry;
  }

  private async handlePeerSignal(
    peerId: string,
    peerName: string,
    signal: RtcSignalPayload
  ): Promise<void> {
    if (this.disposed || !this.opts) return;
    const entry = this.ensurePeerConnection(peerId, peerName, false);
    const { pc } = entry;

    try {
      if (signal.type === 'offer') {
        const offerCollision = entry.makingOffer || pc.signalingState !== 'stable';
        entry.ignoreOffer = !entry.isPolite && offerCollision;
        if (entry.ignoreOffer) return;

        await pc.setRemoteDescription(new RTCSessionDescription(signal.sdp));
        while (entry.pendingCandidates.length > 0) {
          const cand = entry.pendingCandidates.shift()!;
          await pc.addIceCandidate(new RTCIceCandidate(cand)).catch(() => {});
        }
        const answer = await pc.createAnswer();
        await pc.setLocalDescription(answer);
        if (pc.localDescription && this.opts) {
          this.opts.sendWsMessage({
            type: 'rtc:signal',
            conversationName: this.opts.conversationName,
            toUserId: peerId,
            signal: { type: 'answer', sdp: pc.localDescription },
          });
        }
      } else if (signal.type === 'answer') {
        if (pc.signalingState === 'have-local-offer') {
          await pc.setRemoteDescription(new RTCSessionDescription(signal.sdp));
          while (entry.pendingCandidates.length > 0) {
            const cand = entry.pendingCandidates.shift()!;
            await pc.addIceCandidate(new RTCIceCandidate(cand)).catch(() => {});
          }
        }
      } else if (signal.type === 'candidate' && signal.candidate) {
        try {
          if (!pc.remoteDescription) {
            entry.pendingCandidates.push(signal.candidate);
          } else {
            await pc.addIceCandidate(new RTCIceCandidate(signal.candidate));
          }
        } catch {
          if (!entry.ignoreOffer) {
            // Ignore late candidate errors cleanly
          }
        }
      }
    } catch {
      // Ignore malformed/stale remote signaling frames
    }
  }

  private removePeer(peerId: string): void {
    const entry = this.peers.get(peerId);
    if (!entry) return;
    this.peers.delete(peerId);
    entry.trackCleanups.forEach((fn) => fn());
    try {
      entry.pc.close();
    } catch {
      // Ignore close failures
    }
    const streamId = `webrtc-${peerId}`;
    const prevLen = this.remoteTiles.length;
    this.remoteTiles = this.remoteTiles.filter((t) => t.streamId !== streamId);
    if (this.remoteTiles.length !== prevLen) {
      this.opts?.onRemoteTilesChange(this.remoteTiles);
    }
  }

  public async setMicMuted(muted: boolean): Promise<boolean> {
    this.desiredMicMuted = muted;
    this.localStream?.getAudioTracks().forEach((t) => {
      t.enabled = !muted;
    });
    return true;
  }

  public async setCameraEnabled(enabled: boolean): Promise<boolean> {
    const opts = this.opts;
    if (!this.localStream) return false;
    const hasVideo = hasLiveVideoTracks(this.localStream);

    if (!enabled) {
      this.desiredCameraOn = false;
      this.localStream.getVideoTracks().forEach((t) => {
        t.enabled = false;
      });
      opts?.onLocalTrackStateChange?.({
        hasVideo,
        isCameraOn: false,
        isMicMuted: this.desiredMicMuted,
        audioOnlyFallback: this.audioOnlyFallback,
      });
      return true;
    }

    if (hasVideo) {
      this.desiredCameraOn = true;
      this.localStream.getVideoTracks().forEach((t) => {
        t.enabled = true;
      });
      this.audioOnlyFallback = false;
      opts?.onLocalStreamReady(this.localStream, false);
      opts?.onLocalTrackStateChange?.({
        hasVideo: true,
        isCameraOn: true,
        isMicMuted: this.desiredMicMuted,
        audioOnlyFallback: false,
      });
      return true;
    }

    if (!opts) return false;
    this.desiredCameraOn = true;
    try {
      const upgraded = await this.captureLocalMedia(opts, true);
      if (this.disposed) {
        stopNativeMediaStream(upgraded.stream);
        return false;
      }
      if (upgraded.audioOnlyFallback || !hasLiveVideoTracks(upgraded.stream)) {
        stopNativeMediaStream(upgraded.stream);
        this.audioOnlyFallback = true;
        return false;
      }

      const oldStream = this.localStream;
      this.localStream = upgraded.stream;
      this.audioOnlyFallback = false;
      if (this.desiredMicMuted) {
        await this.setMicMuted(true);
      }

      const newVideoTrack = upgraded.stream.getVideoTracks()[0];
      const newAudioTrack = upgraded.stream.getAudioTracks()[0];
      for (const entry of this.peers.values()) {
        const senders = entry.pc.getSenders();
        const videoSender = senders.find((s) => s.track?.kind === 'video');
        const audioSender = senders.find((s) => s.track?.kind === 'audio');
        if (videoSender && newVideoTrack) {
          await videoSender.replaceTrack(newVideoTrack);
        } else if (newVideoTrack) {
          entry.pc.addTrack(newVideoTrack, upgraded.stream);
        }
        if (audioSender && newAudioTrack) {
          await audioSender.replaceTrack(newAudioTrack);
        }
      }

      stopNativeMediaStream(oldStream);
      opts.onLocalStreamReady(upgraded.stream, false);
      opts.onLocalTrackStateChange?.({
        hasVideo: true,
        isCameraOn: true,
        isMicMuted: this.desiredMicMuted,
        audioOnlyFallback: false,
      });
      return true;
    } catch (err) {
      const parsed = classifyApiRtcErrorWithSdk(err, null);
      opts.onError(parsed.message, parsed.code);
      return false;
    }
  }

  public async disconnect(): Promise<void> {
    this.disposed = true;
    const opts = this.opts;
    this.opts = null;
    if (opts) {
      opts.sendWsMessage({
        type: 'rtc:leave',
        conversationName: opts.conversationName,
      });
    }
    for (const peerId of Array.from(this.peers.keys())) {
      this.removePeer(peerId);
    }
    this.remoteTiles = [];
    stopNativeMediaStream(this.localStream);
    this.localStream = null;
  }
}
