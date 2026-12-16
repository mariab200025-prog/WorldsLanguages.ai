import { memo, useEffect, useRef, useState, type MutableRefObject } from 'react';
import { LINGOBOT_TUTOR_IMAGE_URL } from '../data/scenarios';
import {
  averageSampledColor,
  drawNaturalAnimatedEye,
  extractEyebrowPatch,
  extractIrisPatch,
  inpaintBackgroundEllipses,
  inpaintBrowRegionOnCanvas,
} from '../utils/avatarCanvasHelpers';
import type { LipSyncVisemes } from '../utils/lipSyncEngine';
import {
  computeRobotRigPose,
  type RobotGlowTone,
  type RobotRigPose,
  type RobotTutorState,
} from '../utils/robotRigMath';

interface LingoBotHumanCanvasProps {
  tutorState: RobotTutorState;
  visemesRef?: MutableRefObject<LipSyncVisemes>;
  isAudioSpeaking: boolean;
  micEnergyRef?: MutableRefObject<number>;
  pointerRef: MutableRefObject<{ x: number; y: number }>;
  interactive?: boolean;
  isQuestion?: boolean;
  onModelReady?: () => void;
  onModelError?: () => void;
  onPoseSample?: (mouthOpen: number) => void;
}

const SRC_W = 1402;
const SRC_H = 1122;

const NECK_PIVOT = { x: 522, y: 416 };
const HEAD_BOX = { x: 308, y: 20, w: 404, h: 422 };
const TORSO_BOX = { x: 148, y: 392, w: 740, h: 730 };
const RIGHT_ARM_BOX = { x: 785, y: 540, w: 465, h: 310 };
const RIGHT_ARM_PIVOT = { x: 836, y: 760 };
const LEFT_ARM_BOX = { x: 165, y: 765, w: 455, h: 325 };
const LEFT_ARM_PIVOT = { x: 248, y: 868 };

const EYE_LEFT = { x: 478, y: 215, rx: 32, ry: 14.5 };
const EYE_RIGHT = { x: 606, y: 236, rx: 30, ry: 14 };
const FACE_TILT_RAD = Math.atan2(EYE_RIGHT.y - EYE_LEFT.y, EYE_RIGHT.x - EYE_LEFT.x);

const BROW_LEFT = { x: 440, y: 170, w: 76, h: 24 };
const BROW_RIGHT = { x: 574, y: 194, w: 72, h: 24 };

const MOUTH_CENTER = { x: 523, y: 324 };
const LOWER_JAW_BOX = { x: 474, y: 326, w: 98, h: 66 };

const GLOW_PALETTE: Record<RobotGlowTone, string> = {
  cyan: '56, 189, 248',
  emerald: '16, 185, 129',
  amber: '245, 158, 11',
  violet: '139, 92, 246',
};

interface HumanLingoBotLayers {
  cleanBgCanvas: HTMLCanvasElement;
  torsoCanvas: HTMLCanvasElement;
  headCanvas: HTMLCanvasElement;
  rightArmCanvas: HTMLCanvasElement;
  leftArmCanvas: HTMLCanvasElement;
  leftIris: HTMLCanvasElement;
  rightIris: HTMLCanvasElement;
  leftBrow: HTMLCanvasElement;
  rightBrow: HTMLCanvasElement;
  lowerLipJawPatch: HTMLCanvasElement;
  skinUpper: string;
  skinBase: string;
  skinShadow: string;
  lidColor: string;
  lipColor: string;
  lipShadow: string;
}

function createFeatheredBoxCutout(
  src: HTMLCanvasElement,
  box: { x: number; y: number; w: number; h: number },
  edgeFeather = 0.08
): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = box.w;
  c.height = box.h;
  const ctx = c.getContext('2d')!;
  ctx.drawImage(src, box.x, box.y, box.w, box.h, 0, 0, box.w, box.h);
  ctx.globalCompositeOperation = 'destination-in';
  const g = ctx.createRadialGradient(
    box.w * 0.5,
    box.h * 0.5,
    Math.min(box.w, box.h) * (0.5 - edgeFeather * 2.2),
    box.w * 0.5,
    box.h * 0.5,
    Math.max(box.w, box.h) * 0.54
  );
  g.addColorStop(0, 'rgba(0,0,0,1)');
  g.addColorStop(0.76, 'rgba(0,0,0,0.96)');
  g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, box.w, box.h);
  ctx.globalCompositeOperation = 'source-over';
  return c;
}

function buildHumanLingoBotLayers(img: HTMLImageElement): HumanLingoBotLayers {
  const srcCanvas = document.createElement('canvas');
  srcCanvas.width = SRC_W;
  srcCanvas.height = SRC_H;
  const sctx = srcCanvas.getContext('2d', { willReadFrequently: true })!;
  sctx.drawImage(img, 0, 0, SRC_W, SRC_H);

  const imgData = sctx.getImageData(0, 0, SRC_W, SRC_H);

  const upperMouthSkin = averageSampledColor(imgData, SRC_W, [
    [504, 296],
    [524, 296],
    [544, 300],
  ]);
  const lowerMouthSkin = averageSampledColor(imgData, SRC_W, [
    [502, 355],
    [522, 358],
    [544, 356],
  ]);
  const lidTone = averageSampledColor(imgData, SRC_W, [
    [478, 198],
    [606, 219],
  ]);
  const lipTone = averageSampledColor(imgData, SRC_W, [
    [514, 310],
    [524, 311],
    [532, 312],
  ]);

  // 1. Clean studio backdrop with subtle horizontal inpainting behind articulated arms & head edge
  const cleanBgCanvas = document.createElement('canvas');
  cleanBgCanvas.width = SRC_W;
  cleanBgCanvas.height = SRC_H;
  cleanBgCanvas.getContext('2d')!.drawImage(srcCanvas, 0, 0);
  inpaintBackgroundEllipses(cleanBgCanvas, [
    // Behind extending viewer-right cuff & open palm (preserves horizontal monitor frame & "Made by Sajid Khan" above!)
    { cx: 1055, cy: 655, rx: 195, ry: 112, angle: -0.22, direction: 'horizontal' },
    // Behind viewer-left lower forearm/hand
    { cx: 400, cy: 960, rx: 225, ry: 120, direction: 'horizontal' },
    // Subtle outer hair/head halo so subtle head nods/tilts never show edge doubles
    { cx: 525, cy: 215, rx: 155, ry: 195, direction: 'horizontal' },
  ]);

  // 2. Iris + eyebrow + jaw patches from unedited face
  const leftIris = extractIrisPatch(srcCanvas, EYE_LEFT, 1.3);
  const rightIris = extractIrisPatch(srcCanvas, EYE_RIGHT, 1.3);
  const leftBrow = extractEyebrowPatch(srcCanvas, BROW_LEFT);
  const rightBrow = extractEyebrowPatch(srcCanvas, BROW_RIGHT);

  const lowerLipJawPatch = document.createElement('canvas');
  lowerLipJawPatch.width = LOWER_JAW_BOX.w;
  lowerLipJawPatch.height = LOWER_JAW_BOX.h;
  const jctx = lowerLipJawPatch.getContext('2d')!;
  jctx.drawImage(
    srcCanvas,
    LOWER_JAW_BOX.x,
    LOWER_JAW_BOX.y,
    LOWER_JAW_BOX.w,
    LOWER_JAW_BOX.h,
    0,
    0,
    LOWER_JAW_BOX.w,
    LOWER_JAW_BOX.h
  );
  jctx.globalCompositeOperation = 'destination-in';
  const jGrad = jctx.createRadialGradient(
    LOWER_JAW_BOX.w / 2,
    LOWER_JAW_BOX.h * 0.44,
    LOWER_JAW_BOX.w * 0.16,
    LOWER_JAW_BOX.w / 2,
    LOWER_JAW_BOX.h * 0.48,
    LOWER_JAW_BOX.w * 0.5
  );
  jGrad.addColorStop(0, 'rgba(0,0,0,1)');
  jGrad.addColorStop(0.68, 'rgba(0,0,0,0.92)');
  jGrad.addColorStop(1, 'rgba(0,0,0,0)');
  jctx.fillStyle = jGrad;
  jctx.fillRect(0, 0, LOWER_JAW_BOX.w, LOWER_JAW_BOX.h);
  jctx.globalCompositeOperation = 'source-over';

  // 3. Head cutout (clean forehead behind animated eyebrows, feathered smoothly at neck base)
  const headTemp = document.createElement('canvas');
  headTemp.width = SRC_W;
  headTemp.height = SRC_H;
  const htCtx = headTemp.getContext('2d', { willReadFrequently: true })!;
  htCtx.drawImage(srcCanvas, 0, 0);
  inpaintBrowRegionOnCanvas(htCtx, SRC_W, SRC_H, BROW_LEFT);
  inpaintBrowRegionOnCanvas(htCtx, SRC_W, SRC_H, BROW_RIGHT);

  const headCanvas = document.createElement('canvas');
  headCanvas.width = HEAD_BOX.w;
  headCanvas.height = HEAD_BOX.h;
  const hctx = headCanvas.getContext('2d')!;
  hctx.drawImage(
    headTemp,
    HEAD_BOX.x,
    HEAD_BOX.y,
    HEAD_BOX.w,
    HEAD_BOX.h,
    0,
    0,
    HEAD_BOX.w,
    HEAD_BOX.h
  );
  hctx.globalCompositeOperation = 'destination-in';
  const hMask = hctx.createRadialGradient(
    HEAD_BOX.w * 0.52,
    HEAD_BOX.h * 0.48,
    HEAD_BOX.w * 0.25,
    HEAD_BOX.w * 0.52,
    HEAD_BOX.h * 0.48,
    HEAD_BOX.w * 0.54
  );
  hMask.addColorStop(0, 'rgba(0,0,0,1)');
  hMask.addColorStop(0.75, 'rgba(0,0,0,0.97)');
  hMask.addColorStop(1, 'rgba(0,0,0,0)');
  hctx.fillStyle = hMask;
  hctx.fillRect(0, 0, HEAD_BOX.w, HEAD_BOX.h);
  hctx.globalCompositeOperation = 'source-over';

  // 4. Torso cutout (without moving forearms so forearms don't double-render)
  const torsoCanvas = document.createElement('canvas');
  torsoCanvas.width = TORSO_BOX.w;
  torsoCanvas.height = TORSO_BOX.h;
  const tctx = torsoCanvas.getContext('2d')!;
  tctx.drawImage(
    srcCanvas,
    TORSO_BOX.x,
    TORSO_BOX.y,
    TORSO_BOX.w,
    TORSO_BOX.h,
    0,
    0,
    TORSO_BOX.w,
    TORSO_BOX.h
  );
  tctx.globalCompositeOperation = 'destination-in';
  const tMask = tctx.createRadialGradient(
    TORSO_BOX.w * 0.48,
    TORSO_BOX.h * 0.55,
    TORSO_BOX.h * 0.28,
    TORSO_BOX.w * 0.48,
    TORSO_BOX.h * 0.55,
    TORSO_BOX.w * 0.56
  );
  tMask.addColorStop(0, 'rgba(0,0,0,1)');
  tMask.addColorStop(0.82, 'rgba(0,0,0,0.95)');
  tMask.addColorStop(1, 'rgba(0,0,0,0)');
  tctx.fillStyle = tMask;
  tctx.fillRect(0, 0, TORSO_BOX.w, TORSO_BOX.h);
  tctx.globalCompositeOperation = 'source-over';

  // Carve soft holes out of torsoCanvas where the separately articulated forearms sit
  tctx.globalCompositeOperation = 'destination-out';
  const eraseZone = (cx: number, cy: number, rx: number, ry: number) => {
    const g = tctx.createRadialGradient(cx, cy, Math.min(rx, ry) * 0.45, cx, cy, Math.max(rx, ry));
    g.addColorStop(0, 'rgba(0,0,0,1)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    tctx.fillStyle = g;
    tctx.beginPath();
    tctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
    tctx.fill();
  };
  eraseZone(1010 - TORSO_BOX.x, 665 - TORSO_BOX.y, 175, 115);
  eraseZone(410 - TORSO_BOX.x, 965 - TORSO_BOX.y, 200, 115);
  tctx.globalCompositeOperation = 'source-over';

  // 5. Left & Right Articulated Arm Cutouts
  const rightArmCanvas = createFeatheredBoxCutout(srcCanvas, RIGHT_ARM_BOX, 0.09);
  const leftArmCanvas = createFeatheredBoxCutout(srcCanvas, LEFT_ARM_BOX, 0.1);

  return {
    cleanBgCanvas,
    torsoCanvas,
    headCanvas,
    rightArmCanvas,
    leftArmCanvas,
    leftIris,
    rightIris,
    leftBrow,
    rightBrow,
    lowerLipJawPatch,
    skinUpper: upperMouthSkin.base,
    skinBase: lowerMouthSkin.base,
    skinShadow: lowerMouthSkin.shadow,
    lidColor: lidTone.base,
    lipColor: lipTone.base,
    lipShadow: lipTone.shadow,
  };
}

function drawHumanMouth(
  ctx: CanvasRenderingContext2D,
  pose: RobotRigPose,
  layers: HumanLingoBotLayers
): void {
  const open = pose.mouthOpen; // Strictly 0 when audio is silent!
  ctx.save();
  ctx.translate(MOUTH_CENTER.x, MOUTH_CENTER.y);
  ctx.rotate(FACE_TILT_RAD);

  if (open < 0.04) {
    // Authentic closed gentle smile over the static parted-mouth teeth strip when silent
    const halfW = 28;
    const smileCurve = 2.6 + pose.mouthSmile * 3.2;

    // Warm lip fill bridging parted upper & lower lip smoothly so teeth never appear when silent
    const closedGrad = ctx.createLinearGradient(0, -8, 0, 12);
    closedGrad.addColorStop(0, layers.lipColor);
    closedGrad.addColorStop(0.45, layers.lipShadow);
    closedGrad.addColorStop(0.7, layers.lipColor);
    closedGrad.addColorStop(1, layers.skinBase);

    ctx.fillStyle = closedGrad;
    ctx.beginPath();
    ctx.moveTo(-halfW, -1);
    ctx.quadraticCurveTo(0, -6, halfW, -1);
    ctx.quadraticCurveTo(0, 11, -halfW, -1);
    ctx.closePath();
    ctx.fill();

    // Soft natural smile parting line
    ctx.strokeStyle = 'rgba(130, 42, 48, 0.72)';
    ctx.lineWidth = 1.9;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-halfW * 0.9, 0.5);
    ctx.quadraticCurveTo(0, smileCurve, halfW * 0.9, 0.5);
    ctx.stroke();

    ctx.restore();
    return;
  }

  // Speaking state: drop real lower lip/chin patch smoothly and articulate teeth/tongue/lips
  const jawDrop = 3 + open * 17;
  const halfW = (27 + pose.mouthWide * 6 - pose.mouthRound * 8) * (1 - open * 0.05);
  const smileLift = (pose.mouthSmile - 0.35) * 4;

  ctx.save();
  ctx.rotate(-FACE_TILT_RAD);
  ctx.drawImage(
    layers.lowerLipJawPatch,
    LOWER_JAW_BOX.x - MOUTH_CENTER.x,
    LOWER_JAW_BOX.y - MOUTH_CENTER.y + jawDrop * 0.68
  );
  ctx.restore();

  ctx.beginPath();
  ctx.moveTo(-halfW, -2 - smileLift * 0.2);
  ctx.quadraticCurveTo(0, -4.5 - pose.upperLipLift * 3, halfW, -2 - smileLift * 0.2);
  ctx.quadraticCurveTo(0, 5 + jawDrop + smileLift * 0.2, -halfW, -2 - smileLift * 0.2);
  ctx.closePath();

  ctx.save();
  ctx.clip();

  const cavGrad = ctx.createLinearGradient(0, -5, 0, jawDrop + 8);
  cavGrad.addColorStop(0, '#44131c');
  cavGrad.addColorStop(0.55, '#681c28');
  cavGrad.addColorStop(1, '#8c2a38');
  ctx.fillStyle = cavGrad;
  ctx.fillRect(-halfW - 4, -8, halfW * 2 + 8, jawDrop + 22);

  // Soft upper teeth row
  ctx.fillStyle = 'rgba(248, 246, 248, 0.95)';
  ctx.beginPath();
  ctx.roundRect(-halfW * 0.72, -4, halfW * 1.44, Math.min(8, 3.2 + open * 4.8), 3);
  ctx.fill();

  if (open > 0.34) {
    ctx.fillStyle = '#c85c68';
    ctx.beginPath();
    ctx.ellipse(0, jawDrop * 0.74 + 2, halfW * 0.48, Math.max(3, jawDrop * 0.32), 0, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();

  // Natural upper & lower lip contours
  ctx.strokeStyle = layers.lipShadow;
  ctx.lineWidth = 2.4;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(-halfW, -2 - smileLift * 0.2);
  ctx.quadraticCurveTo(0, -5 - pose.upperLipLift * 3, halfW, -2 - smileLift * 0.2);
  ctx.stroke();

  ctx.strokeStyle = layers.lipColor;
  ctx.lineWidth = 3.2;
  ctx.beginPath();
  ctx.moveTo(-halfW * 0.92, 0.5);
  ctx.quadraticCurveTo(0, 6 + jawDrop, halfW * 0.92, 0.5);
  ctx.stroke();

  ctx.restore();
}

export const LingoBotHumanCanvas = memo(function LingoBotHumanCanvas({
  tutorState,
  visemesRef,
  isAudioSpeaking,
  micEnergyRef,
  pointerRef,
  interactive = true,
  isQuestion = false,
  onModelReady,
  onModelError,
  onPoseSample,
}: LingoBotHumanCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const layersRef = useRef<HumanLingoBotLayers | null>(null);
  const stateChangeMsRef = useRef<number>(performance.now());
  const prevStateRef = useRef<RobotTutorState>(tutorState);
  if (prevStateRef.current !== tutorState) {
    prevStateRef.current = tutorState;
    stateChangeMsRef.current = performance.now();
  }

  const liveRef = useRef({
    tutorState,
    visemesRef,
    isAudioSpeaking,
    micEnergyRef,
    pointerRef,
    interactive,
    isQuestion,
    onPoseSample,
  });
  liveRef.current = {
    tutorState,
    visemesRef,
    isAudioSpeaking,
    micEnergyRef,
    pointerRef,
    interactive,
    isQuestion,
    onPoseSample,
  };

  const [ready, setReady] = useState(false);

  useEffect(() => {
    let cancelled = false;
    const img = new Image();
    img.onload = () => {
      if (cancelled) return;
      try {
        layersRef.current = buildHumanLingoBotLayers(img);
        setReady(true);
        onModelReady?.();
      } catch {
        onModelError?.();
      }
    };
    img.onerror = () => {
      if (!cancelled) onModelError?.();
    };
    img.src = LINGOBOT_TUTOR_IMAGE_URL;
    return () => {
      cancelled = true;
    };
  }, [onModelError, onModelReady]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !ready) return;

    const reducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

    let rafId = 0;
    const startMs = performance.now();

    const renderFrame = (nowMs: number) => {
      const layers = layersRef.current;
      if (!layers) {
        rafId = window.requestAnimationFrame(renderFrame);
        return;
      }

      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const rect = canvas.getBoundingClientRect();
      const targetW = Math.max(320, Math.round((rect.width || 640) * dpr));
      const targetH = Math.max(256, Math.round(targetW * (SRC_H / SRC_W)));
      if (canvas.width !== targetW || canvas.height !== targetH) {
        canvas.width = targetW;
        canvas.height = targetH;
      }

      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      const {
        tutorState: curState,
        visemesRef: vRef,
        isAudioSpeaking: speakingNow,
        micEnergyRef: mRef,
        pointerRef: pRef,
        interactive: isInteractive,
        isQuestion: questionNow,
        onPoseSample: reportMouth,
      } = liveRef.current;

      const elapsedSec = (nowMs - startMs) / 1000;
      const stateElapsedSec = Math.max(0, (nowMs - stateChangeMsRef.current) / 1000);

      const pose = computeRobotRigPose({
        state: curState,
        elapsedSec,
        stateElapsedSec,
        visemes: vRef?.current ?? null,
        isAudioSpeaking: speakingNow,
        micEnergy: mRef?.current ?? 0,
        pointerX: isInteractive ? pRef.current.x : 0,
        pointerY: isInteractive ? pRef.current.y : 0,
        isQuestion: questionNow,
        reducedMotion,
      });

      reportMouth?.(pose.mouthOpen);

      const sx = targetW / SRC_W;
      const sy = targetH / SRC_H;

      ctx.clearRect(0, 0, targetW, targetH);
      ctx.save();
      ctx.scale(sx, sy);

      // Layer 0: Clean stationary LingoVerse studio background ("LingoVerse - Made by Sajid Khan" crisp)
      ctx.drawImage(layers.cleanBgCanvas, 0, 0);

      // Layer 1: Upper torso breathing + chest badge LED pulse
      const breathAnchorX = 512;
      const breathAnchorY = 1122;
      ctx.save();
      ctx.translate(breathAnchorX + pose.torsoLeanX * 0.7, breathAnchorY + pose.torsoBreathY * 0.8);
      ctx.scale(1, pose.torsoScaleY);
      ctx.translate(-breathAnchorX, -breathAnchorY);
      ctx.drawImage(layers.torsoCanvas, TORSO_BOX.x, TORSO_BOX.y);

      // Subtle glowing collar emblem pulse synced with tutor state
      const glowRgb = GLOW_PALETTE[pose.glowTone] || GLOW_PALETTE.cyan;
      const collarGlow = ctx.createRadialGradient(544, 477, 4, 544, 477, 42);
      collarGlow.addColorStop(0, `rgba(${glowRgb}, ${(0.22 * pose.chestGlowIntensity).toFixed(3)})`);
      collarGlow.addColorStop(1, `rgba(${glowRgb}, 0)`);
      ctx.fillStyle = collarGlow;
      ctx.beginPath();
      ctx.arc(544, 477, 42, 0, Math.PI * 2);
      ctx.fill();

      // Layer 2: Viewer-right gesturing forearm & open palm (wave / explain / reassure / celebrate)
      let rAngle = 0;
      let rRaiseY = 0;
      if (pose.rightArmMode === 'wave') {
        rAngle = -0.16 + pose.rightArmWaveAngle * 0.72;
        rRaiseY = -22;
      } else if (pose.rightArmMode === 'thumbsUp') {
        rAngle = -0.22 + Math.sin(elapsedSec * 4.2) * 0.04;
        rRaiseY = -24;
      } else if (pose.rightArmMode === 'explain') {
        rAngle = -0.07 * pose.rightArmRaise + pose.rightArmWaveAngle * 0.52;
        rRaiseY = -14 * pose.rightArmRaise;
      } else if (pose.rightArmMode === 'reassure') {
        rAngle = 0.05 + pose.rightArmWaveAngle * 0.42;
        rRaiseY = -8;
      } else if (pose.rightArmMode === 'chinThink') {
        rAngle = 0.11;
        rRaiseY = 5;
      } else {
        rAngle = Math.sin(elapsedSec * 1.4) * 0.03;
      }

      ctx.save();
      ctx.translate(RIGHT_ARM_PIVOT.x, RIGHT_ARM_PIVOT.y + rRaiseY);
      ctx.rotate(rAngle);
      ctx.translate(-RIGHT_ARM_PIVOT.x, -RIGHT_ARM_PIVOT.y);
      ctx.drawImage(layers.rightArmCanvas, RIGHT_ARM_BOX.x, RIGHT_ARM_BOX.y);

      const rightCuffGlow = ctx.createRadialGradient(955, 640, 4, 955, 640, 44);
      rightCuffGlow.addColorStop(0, `rgba(${glowRgb}, ${(0.2 * pose.headphoneGlowIntensity).toFixed(3)})`);
      rightCuffGlow.addColorStop(1, `rgba(${glowRgb}, 0)`);
      ctx.fillStyle = rightCuffGlow;
      ctx.beginPath();
      ctx.arc(955, 640, 44, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      // Layer 3: Viewer-left forearm / belt hand gentle cadence
      const lAngle =
        pose.leftArmMode === 'explain'
          ? pose.leftArmWaveAngle * 0.48 - 0.05
          : Math.sin(elapsedSec * 1.2 + 0.5) * 0.025;
      ctx.save();
      ctx.translate(LEFT_ARM_PIVOT.x, LEFT_ARM_PIVOT.y - pose.leftArmRaise * 10);
      ctx.rotate(lAngle);
      ctx.translate(-LEFT_ARM_PIVOT.x, -LEFT_ARM_PIVOT.y);
      ctx.drawImage(layers.leftArmCanvas, LEFT_ARM_BOX.x, LEFT_ARM_BOX.y);
      ctx.restore();

      ctx.restore(); // end torso breath transform

      // Layer 4: Articulated Head + Hair + Facial Rig (pivoted at neck base)
      const headOffsetX = pose.torsoLeanX * 0.65 + pose.headYaw * 20;
      const headOffsetY = pose.torsoBreathY * 0.7 + pose.headBobY + pose.headPitch * 22;

      ctx.save();
      ctx.translate(NECK_PIVOT.x + headOffsetX, NECK_PIVOT.y + headOffsetY);
      ctx.rotate(pose.headRoll * 0.85);
      ctx.translate(-NECK_PIVOT.x, -NECK_PIVOT.y);

      ctx.drawImage(layers.headCanvas, HEAD_BOX.x, HEAD_BOX.y);

      // Animated left & right eyebrows
      ctx.save();
      ctx.translate(BROW_LEFT.x + BROW_LEFT.w / 2, BROW_LEFT.y + BROW_LEFT.h / 2 + pose.browOffsetY);
      ctx.rotate(FACE_TILT_RAD + pose.browTilt * 0.35);
      ctx.drawImage(layers.leftBrow, -BROW_LEFT.w / 2, -BROW_LEFT.h / 2);
      ctx.restore();

      ctx.save();
      ctx.translate(
        BROW_RIGHT.x + BROW_RIGHT.w / 2,
        BROW_RIGHT.y + BROW_RIGHT.h / 2 + pose.browOffsetY
      );
      ctx.rotate(FACE_TILT_RAD - pose.browTilt * 0.25);
      ctx.drawImage(layers.rightBrow, -BROW_RIGHT.w / 2, -BROW_RIGHT.h / 2);
      ctx.restore();

      // Natural blinking, iris gaze shift & Duchenne smile crinkles
      drawNaturalAnimatedEye({
        ctx,
        localX: EYE_LEFT.x,
        localY: EYE_LEFT.y,
        rx: EYE_LEFT.rx,
        ry: EYE_LEFT.ry,
        tiltRad: FACE_TILT_RAD,
        irisPatch: layers.leftIris,
        eyeGazeX: pose.eyeGazeX,
        eyeGazeY: pose.eyeGazeY,
        blinkAmount: pose.blinkAmount,
        happyEyeCrinkle: pose.happyEyeCrinkle,
        skinUpper: layers.skinUpper,
        skinBase: layers.skinBase,
        skinShadow: layers.skinShadow,
        lidColor: layers.lidColor,
        maxGazeShiftX: 4.5,
        maxGazeShiftY: 2.6,
      });

      drawNaturalAnimatedEye({
        ctx,
        localX: EYE_RIGHT.x,
        localY: EYE_RIGHT.y,
        rx: EYE_RIGHT.rx,
        ry: EYE_RIGHT.ry,
        tiltRad: FACE_TILT_RAD,
        irisPatch: layers.rightIris,
        eyeGazeX: pose.eyeGazeX,
        eyeGazeY: pose.eyeGazeY,
        blinkAmount: pose.blinkAmount,
        happyEyeCrinkle: pose.happyEyeCrinkle,
        skinUpper: layers.skinUpper,
        skinBase: layers.skinBase,
        skinShadow: layers.skinShadow,
        lidColor: layers.lidColor,
        maxGazeShiftX: 4.5,
        maxGazeShiftY: 2.6,
      });

      // Audio-synced mouth (strictly closed smiling lips when silent, open articulated when speaking)
      drawHumanMouth(ctx, pose, layers);

      ctx.restore(); // end head transform
      ctx.restore(); // end scale

      rafId = window.requestAnimationFrame(renderFrame);
    };

    rafId = window.requestAnimationFrame(renderFrame);
    return () => {
      window.cancelAnimationFrame(rafId);
    };
  }, [ready]);

  return (
    <div className="relative aspect-[1402/1122] w-full overflow-hidden bg-[#071022]">
      <canvas
        ref={canvasRef}
        data-testid="lingobot-human-canvas"
        aria-label="Animated human LingoBot AI tutor"
        className="block h-full w-full"
      />
      {!ready && (
        <img
          src={LINGOBOT_TUTOR_IMAGE_URL}
          alt="LingoBot AI Tutor"
          className="absolute inset-0 h-full w-full object-cover"
        />
      )}
    </div>
  );
});

export default LingoBotHumanCanvas;
