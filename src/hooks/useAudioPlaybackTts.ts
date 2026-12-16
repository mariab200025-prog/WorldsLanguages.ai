import { useCallback, useEffect, useRef, useState } from 'react';
import {
  clampSpeechRate,
  getVoiceProfileByIdOrName,
  pickBrowserSpeechVoice,
  resolveEffectiveSpeechPitch,
  resolveEffectiveSpeechRate,
} from '../config/voices';
import { fetchTtsWavArrayBuffer, streamTtsPcm } from '../services/apiClient';
import { pcm16LeBytesToFloat32 } from '../utils/vadMath';
import type { GeminiVoiceName, SpeakingPace, TtsEngineMode } from '../types';

export interface SpeakOptions {
  text: string;
  bcp47: string;
  targetLangName: string;
  engine: TtsEngineMode;
  voice: GeminiVoiceName;
  voiceId?: string;
  pace: SpeakingPace;
  speechRate?: number;
  speechPitch?: number;
  allowBrowserFallback?: boolean;
  onEnd?: () => void;
}

export type SpeechQueueOptions = Omit<SpeakOptions, 'text'>;

export interface SpeakResult {
  engineUsed: TtsEngineMode | null;
  firstAudioMs: number | null;
  warning: string | null;
}

export interface UseAudioPlaybackTtsResult {
  isSpeaking: boolean;
  isBuffering: boolean;
  isMuted: boolean;
  activeEngine: TtsEngineMode | null;
  playbackAnalyser: AnalyserNode | null;
  lastError: string | null;
  unlock: () => void;
  speak: (options: SpeakOptions) => Promise<SpeakResult>;
  startSpeechQueue: (options: SpeechQueueOptions) => void;
  enqueueSpeechChunk: (text: string) => void;
  finishSpeechQueue: () => Promise<SpeakResult>;
  stop: () => void;
  toggleMute: () => void;
  setMuted: (muted: boolean) => void;
  clearError: () => void;
}

interface SpeechQueueState {
  token: number;
  options: SpeechQueueOptions;
  startedAt: number;
  nextStartTime: number;
  sampleRate: number;
  chain: Promise<void>;
  enqueuedCount: number;
  firstAudioMs: number | null;
  engineUsed: TtsEngineMode | null;
  warning: string | null;
  controller: AbortController;
  allSourcesDoneResolvers: Array<() => void>;
}

export function useAudioPlaybackTts(): UseAudioPlaybackTtsResult {
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [isBuffering, setIsBuffering] = useState(false);
  const [isMuted, setIsMutedState] = useState(false);
  const [activeEngine, setActiveEngine] = useState<TtsEngineMode | null>(null);
  const [lastError, setLastError] = useState<string | null>(null);
  const [playbackAnalyser, setPlaybackAnalyser] = useState<AnalyserNode | null>(null);

  const audioCtxRef = useRef<AudioContext | null>(null);
  const gainNodeRef = useRef<GainNode | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const activeSourcesRef = useRef<Set<AudioBufferSourceNode>>(new Set());
  const abortCtrlRef = useRef<AbortController | null>(null);
  const sessionTokenRef = useRef(0);
  const mutedRef = useRef(false);
  const browserVoicesRef = useRef<SpeechSynthesisVoice[]>([]);
  const queueRef = useRef<SpeechQueueState | null>(null);

  // Preload browser SpeechSynthesis voice list so voice differentiation works on first speak
  useEffect(() => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    const synth = window.speechSynthesis;
    const syncVoices = () => {
      try {
        browserVoicesRef.current = synth.getVoices();
      } catch {
        // ignore
      }
    };
    syncVoices();
    if (typeof synth.addEventListener === 'function') {
      synth.addEventListener('voiceschanged', syncVoices);
      return () => {
        synth.removeEventListener('voiceschanged', syncVoices);
      };
    }
    return undefined;
  }, []);

  const ensureAudioGraph = useCallback(async (): Promise<{
    ctx: AudioContext;
    gain: GainNode;
    analyser: AnalyserNode;
  }> => {
    if (!audioCtxRef.current || audioCtxRef.current.state === 'closed') {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      const ctx = new AudioCtx();
      const gain = ctx.createGain();
      gain.gain.value = mutedRef.current ? 0 : 1;
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 256;
      analyser.smoothingTimeConstant = 0.72;
      gain.connect(analyser);
      analyser.connect(ctx.destination);

      audioCtxRef.current = ctx;
      gainNodeRef.current = gain;
      analyserRef.current = analyser;
      setPlaybackAnalyser(analyser);
    }
    if (audioCtxRef.current.state === 'suspended') {
      await Promise.race([
        audioCtxRef.current.resume().catch(() => {}),
        new Promise<void>((r) => window.setTimeout(r, 400)),
      ]);
    }
    return {
      ctx: audioCtxRef.current,
      gain: gainNodeRef.current!,
      analyser: analyserRef.current!,
    };
  }, []);

  const unlock = useCallback(() => {
    if (typeof window === 'undefined') return;
    void ensureAudioGraph().catch(() => {});
  }, [ensureAudioGraph]);

  const stop = useCallback(() => {
    sessionTokenRef.current += 1;
    if (queueRef.current) {
      const resolvers = queueRef.current.allSourcesDoneResolvers.splice(0);
      for (const resolve of resolvers) resolve();
      queueRef.current = null;
    }
    if (abortCtrlRef.current) {
      abortCtrlRef.current.abort();
      abortCtrlRef.current = null;
    }
    for (const src of activeSourcesRef.current) {
      try {
        src.onended = null;
        src.stop();
        src.disconnect();
      } catch {
        // Ignore already ended source
      }
    }
    activeSourcesRef.current.clear();

    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // ignore
      }
    }
    setIsBuffering(false);
    setIsSpeaking(false);
    setActiveEngine(null);
  }, []);

  const setMuted = useCallback((muted: boolean) => {
    mutedRef.current = muted;
    setIsMutedState(muted);
    if (gainNodeRef.current && audioCtxRef.current) {
      gainNodeRef.current.gain.setTargetAtTime(muted ? 0 : 1, audioCtxRef.current.currentTime, 0.02);
    }
    if (muted && typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // ignore
      }
    }
  }, []);

  const toggleMute = useCallback(() => {
    setMuted(!mutedRef.current);
  }, [setMuted]);

  const speakViaBrowser = useCallback(
    (
      text: string,
      bcp47: string,
      pace: SpeakingPace,
      token: number,
      voiceId?: string,
      legacyVoice?: GeminiVoiceName,
      speechRate?: number,
      speechPitch?: number,
      onEnd?: () => void,
      cancelExisting = true
    ): Promise<boolean> => {
      return new Promise((resolve) => {
        if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
          resolve(false);
          return;
        }
        try {
          if (cancelExisting) {
            window.speechSynthesis.cancel();
          }
          const profile = getVoiceProfileByIdOrName(voiceId, legacyVoice);
          const utterance = new SpeechSynthesisUtterance(text);
          utterance.lang = bcp47;
          utterance.rate = resolveEffectiveSpeechRate(pace, speechRate, profile.defaultRateModifier);
          utterance.pitch = resolveEffectiveSpeechPitch(speechPitch, profile.defaultPitch);
          utterance.volume = mutedRef.current ? 0 : 1;

          const latestVoices = window.speechSynthesis.getVoices();
          const voices = latestVoices.length > 0 ? latestVoices : browserVoicesRef.current;
          const matched = pickBrowserSpeechVoice(voices, bcp47, profile);
          if (matched) utterance.voice = matched;

          utterance.onstart = () => {
            if (sessionTokenRef.current !== token) return;
            setIsBuffering(false);
            setIsSpeaking(true);
            setActiveEngine('browser');
          };
          utterance.onend = () => {
            if (sessionTokenRef.current !== token) {
              resolve(false);
              return;
            }
            if (cancelExisting) {
              setIsSpeaking(false);
              setActiveEngine(null);
            }
            onEnd?.();
            resolve(true);
          };
          utterance.onerror = () => {
            if (sessionTokenRef.current !== token) {
              resolve(false);
              return;
            }
            setIsBuffering(false);
            if (cancelExisting) {
              setIsSpeaking(false);
              setActiveEngine(null);
            }
            resolve(false);
          };

          window.speechSynthesis.speak(utterance);
        } catch {
          resolve(false);
        }
      });
    },
    []
  );

  const schedulePcmAndWaitNetworkDone = useCallback(
    async (
      chunkText: string,
      q: SpeechQueueState,
      ctx: AudioContext,
      gain: GainNode
    ): Promise<void> => {
      const profile = getVoiceProfileByIdOrName(q.options.voiceId, q.options.voice);
      const effectiveVoice = q.options.voiceId
        ? profile.geminiVoice
        : q.options.voice || profile.geminiVoice;
      const effectivePlaybackRate = clampSpeechRate(
        (q.options.speechRate ?? 1.0) * (0.94 + profile.defaultRateModifier * 0.06),
        1.0
      );

      let leftoverByte: Uint8Array | null = null;
      await streamTtsPcm(
        {
          text: chunkText,
          voice: effectiveVoice,
          voiceId: profile.id,
          pace: q.options.pace,
          speechRate: q.options.speechRate,
          speechPitch: q.options.speechPitch,
          targetLang: q.options.targetLangName,
        },
        {
          onMeta: (meta) => {
            if (meta.sampleRate > 0) q.sampleRate = meta.sampleRate;
          },
          onPcmChunk: (chunkBytes) => {
            if (sessionTokenRef.current !== q.token) return;
            let combined = chunkBytes;
            if (leftoverByte) {
              combined = new Uint8Array(leftoverByte.length + chunkBytes.length);
              combined.set(leftoverByte, 0);
              combined.set(chunkBytes, leftoverByte.length);
              leftoverByte = null;
            }
            if (combined.byteLength % 2 === 1) {
              leftoverByte = combined.slice(combined.byteLength - 1);
              combined = combined.slice(0, combined.byteLength - 1);
            }
            if (combined.byteLength < 2) return;

            const floatSamples = pcm16LeBytesToFloat32(combined);
            const buffer = ctx.createBuffer(1, floatSamples.length, q.sampleRate);
            buffer.getChannelData(0).set(floatSamples);

            const source = ctx.createBufferSource();
            source.buffer = buffer;
            source.playbackRate.value = effectivePlaybackRate;
            source.connect(gain);

            const scheduleAt = Math.max(q.nextStartTime, ctx.currentTime + 0.015);
            q.nextStartTime = scheduleAt + buffer.duration / effectivePlaybackRate;

            activeSourcesRef.current.add(source);
            source.onended = () => {
              activeSourcesRef.current.delete(source);
              try {
                source.disconnect();
              } catch {
                // ignore
              }
              if (activeSourcesRef.current.size === 0) {
                const resolvers = q.allSourcesDoneResolvers.splice(0);
                for (const resolve of resolvers) resolve();
              }
            };

            if (q.firstAudioMs === null) {
              q.firstAudioMs = Math.round(performance.now() - q.startedAt);
              q.engineUsed = 'gemini-stream';
              setIsBuffering(false);
              setIsSpeaking(true);
            }
            source.start(scheduleAt);
          },
        },
        q.controller.signal
      );
    },
    []
  );

  const scheduleWavChunk = useCallback(
    async (
      chunkText: string,
      q: SpeechQueueState,
      ctx: AudioContext,
      gain: GainNode
    ): Promise<void> => {
      const profile = getVoiceProfileByIdOrName(q.options.voiceId, q.options.voice);
      const effectiveVoice = q.options.voiceId
        ? profile.geminiVoice
        : q.options.voice || profile.geminiVoice;
      const effectivePlaybackRate = clampSpeechRate(
        (q.options.speechRate ?? 1.0) * (0.94 + profile.defaultRateModifier * 0.06),
        1.0
      );

      const wavBytes = await fetchTtsWavArrayBuffer(
        {
          text: chunkText,
          voice: effectiveVoice,
          voiceId: profile.id,
          pace: q.options.pace,
          speechRate: q.options.speechRate,
          speechPitch: q.options.speechPitch,
          targetLang: q.options.targetLangName,
        },
        q.controller.signal
      );
      if (sessionTokenRef.current !== q.token) return;

      const audioBuffer = await ctx.decodeAudioData(wavBytes.slice(0));
      if (sessionTokenRef.current !== q.token) return;

      const source = ctx.createBufferSource();
      source.buffer = audioBuffer;
      source.playbackRate.value = effectivePlaybackRate;
      source.connect(gain);

      const scheduleAt = Math.max(q.nextStartTime, ctx.currentTime + 0.015);
      q.nextStartTime = scheduleAt + audioBuffer.duration / effectivePlaybackRate;

      activeSourcesRef.current.add(source);
      source.onended = () => {
        activeSourcesRef.current.delete(source);
        try {
          source.disconnect();
        } catch {
          // ignore
        }
        if (activeSourcesRef.current.size === 0) {
          const resolvers = q.allSourcesDoneResolvers.splice(0);
          for (const resolve of resolvers) resolve();
        }
      };

      if (q.firstAudioMs === null) {
        q.firstAudioMs = Math.round(performance.now() - q.startedAt);
        q.engineUsed = 'gemini-wav';
        setIsBuffering(false);
        setIsSpeaking(true);
      }
      source.start(scheduleAt);
    },
    []
  );

  const startSpeechQueue = useCallback(
    (options: SpeechQueueOptions) => {
      stop();
      const token = sessionTokenRef.current;
      const controller = new AbortController();
      abortCtrlRef.current = controller;
      setLastError(null);
      setIsBuffering(true);
      setActiveEngine(options.engine);

      queueRef.current = {
        token,
        options,
        startedAt: performance.now(),
        nextStartTime: 0,
        sampleRate: 24000,
        chain: Promise.resolve(),
        enqueuedCount: 0,
        firstAudioMs: null,
        engineUsed: null,
        warning: null,
        controller,
        allSourcesDoneResolvers: [],
      };

      if (options.engine !== 'browser') {
        void ensureAudioGraph().catch(() => {});
      }
    },
    [ensureAudioGraph, stop]
  );

  const enqueueSpeechChunk = useCallback(
    (rawText: string) => {
      const cleaned = rawText.trim();
      const q = queueRef.current;
      if (!cleaned || !q || sessionTokenRef.current !== q.token) return;

      q.enqueuedCount += 1;
      const profile = getVoiceProfileByIdOrName(q.options.voiceId, q.options.voice);
      const effectiveVoice = q.options.voiceId
        ? profile.geminiVoice
        : q.options.voice || profile.geminiVoice;

      q.chain = q.chain.then(async () => {
        if (sessionTokenRef.current !== q.token || q.controller.signal.aborted) return;

        if (q.options.engine === 'browser') {
          const ok = await speakViaBrowser(
            cleaned,
            q.options.bcp47,
            q.options.pace,
            q.token,
            profile.id,
            effectiveVoice,
            q.options.speechRate,
            q.options.speechPitch,
            undefined,
            false
          );
          if (ok && q.firstAudioMs === null) {
            q.firstAudioMs = Math.round(performance.now() - q.startedAt);
            q.engineUsed = 'browser';
          } else if (!ok && sessionTokenRef.current === q.token) {
            q.warning = 'Browser speech unavailable.';
          }
          return;
        }

        try {
          const { ctx, gain } = await ensureAudioGraph();
          if (sessionTokenRef.current !== q.token) return;
          if (q.nextStartTime === 0) {
            q.nextStartTime = ctx.currentTime + 0.03;
          }

          if (q.options.engine === 'gemini-stream') {
            await schedulePcmAndWaitNetworkDone(cleaned, q, ctx, gain);
          } else {
            await scheduleWavChunk(cleaned, q, ctx, gain);
          }
        } catch (err) {
          if (q.controller.signal.aborted || sessionTokenRef.current !== q.token) return;
          const message = err instanceof Error ? err.message : 'Neural TTS failed.';

          if (
            q.options.allowBrowserFallback !== false &&
            typeof window !== 'undefined' &&
            'speechSynthesis' in window
          ) {
            const warn = `Neural TTS unavailable (${message}). Played using browser SpeechSynthesis instead.`;
            q.warning = warn;
            setLastError(warn);
            const ok = await speakViaBrowser(
              cleaned,
              q.options.bcp47,
              q.options.pace,
              q.token,
              profile.id,
              effectiveVoice,
              q.options.speechRate,
              q.options.speechPitch,
              undefined,
              false
            );
            if (ok && q.firstAudioMs === null) {
              q.firstAudioMs = Math.round(performance.now() - q.startedAt);
              q.engineUsed = 'browser';
            }
            return;
          }

          q.warning = message;
          setLastError(message);
        }
      });
    },
    [ensureAudioGraph, schedulePcmAndWaitNetworkDone, scheduleWavChunk, speakViaBrowser]
  );

  const finishSpeechQueue = useCallback(async (): Promise<SpeakResult> => {
    const q = queueRef.current;
    if (!q) {
      return { engineUsed: null, firstAudioMs: null, warning: null };
    }

    await q.chain;

    if (sessionTokenRef.current !== q.token) {
      return { engineUsed: null, firstAudioMs: null, warning: null };
    }

    if (activeSourcesRef.current.size > 0) {
      await new Promise<void>((resolve) => {
        q.allSourcesDoneResolvers.push(resolve);
      });
    }

    if (sessionTokenRef.current === q.token) {
      setIsBuffering(false);
      setIsSpeaking(false);
      setActiveEngine(null);
      q.options.onEnd?.();
      queueRef.current = null;
    }

    return {
      engineUsed: q.engineUsed,
      firstAudioMs: q.firstAudioMs,
      warning: q.warning,
    };
  }, []);

  const speak = useCallback(
    async (options: SpeakOptions): Promise<SpeakResult> => {
      const trimmed = options.text.trim();
      if (!trimmed) {
        stop();
        return { engineUsed: null, firstAudioMs: null, warning: null };
      }
      startSpeechQueue({
        bcp47: options.bcp47,
        targetLangName: options.targetLangName,
        engine: options.engine,
        voice: options.voice,
        voiceId: options.voiceId,
        pace: options.pace,
        speechRate: options.speechRate,
        speechPitch: options.speechPitch,
        allowBrowserFallback: options.allowBrowserFallback,
        onEnd: options.onEnd,
      });
      enqueueSpeechChunk(trimmed);
      return finishSpeechQueue();
    },
    [enqueueSpeechChunk, finishSpeechQueue, startSpeechQueue, stop]
  );

  useEffect(() => {
    return () => {
      stop();
      if (audioCtxRef.current && audioCtxRef.current.state !== 'closed') {
        void audioCtxRef.current.close();
      }
    };
  }, [stop]);

  const clearError = useCallback(() => setLastError(null), []);

  return {
    isSpeaking,
    isBuffering,
    isMuted,
    activeEngine,
    playbackAnalyser,
    lastError,
    unlock,
    speak,
    startSpeechQueue,
    enqueueSpeechChunk,
    finishSpeechQueue,
    stop,
    toggleMute,
    setMuted,
    clearError,
  };
}
