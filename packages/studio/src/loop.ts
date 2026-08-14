import { renderAscii, paintToCanvas, FONT_FAMILIES } from '@gv/core';
import { paramsAtom, playingAtom } from './state.js';
import { updateFPS } from './ui/header.js';
import type { LottieSource } from './sources/lottie.js';

interface LoopState {
  source:        LottieSource | null;
  canvas:        HTMLCanvasElement;
  startTime:     number;
  rafId:         number;
  lastFrameTime: number;
  smoothFps:     number;
}

const state: LoopState = {
  source:        null,
  canvas:        null!,
  startTime:     0,
  rafId:         0,
  lastFrameTime: performance.now(),
  smoothFps:     0,
};

export function initLoop(canvas: HTMLCanvasElement): void {
  state.canvas = canvas;
}

export function setSource(src: LottieSource): void {
  state.source    = src;
  state.startTime = performance.now() / 1000;
  playingAtom.set(true);
}

export function startLoop(): void {
  cancelAnimationFrame(state.rafId);
  state.rafId = requestAnimationFrame(tick);
}

export function stopLoop(): void {
  cancelAnimationFrame(state.rafId);
  state.rafId = 0;
}

function tick(now: number): void {
  state.rafId = requestAnimationFrame(tick);

  if (!playingAtom.get() || !state.source) return;

  const t      = now / 1000 - state.startTime;
  const params = paramsAtom.get();
  const pixels = state.source.getFrame(t, params.speed);

  if (pixels) {
    const frame      = renderAscii(pixels, params);
    const ctx        = state.canvas.getContext('2d')!;
    const fontSize   = 9 * params.scale;
    const lh         = params.lineHeight ?? 2;
    const charH      = fontSize * lh;
    const fontFamily = FONT_FAMILIES[Math.min(3, Math.round((params.fontIndex ?? 0) * 3))];
    const newW       = Math.max(1, Math.round(frame.cols * fontSize * 0.6));
    const newH       = Math.max(1, Math.round(frame.rows * charH));

    if (state.canvas.width !== newW || state.canvas.height !== newH) {
      state.canvas.width  = newW;
      state.canvas.height = newH;
    }

    paintToCanvas(frame, ctx, {
      font:       `${fontSize}px ${fontFamily}`,
      lineHeight: lh,
    });
  }

  // EMA FPS
  const elapsed = now - state.lastFrameTime;
  state.lastFrameTime = now;
  if (elapsed > 0) {
    state.smoothFps = state.smoothFps * 0.9 + (1000 / elapsed) * 0.1;
    updateFPS(state.smoothFps);
  }
}
