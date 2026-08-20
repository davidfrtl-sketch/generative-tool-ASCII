import { renderAscii, paintToCanvas, FONT_FAMILIES, renderShapes, paintShapesToCanvas } from '@gv/core';
import { paramsAtom, playingAtom, renderModeAtom, shapeParamsAtom, shapeSlotsAtom, bgColorAtom, fgColorAtom } from './state.js';
import { updateFPS } from './ui/header.js';
import type { LottieSource } from './sources/lottie.js';

interface LoopState {
  source:        LottieSource | null;
  canvas:        HTMLCanvasElement;
  startTime:     number;
  rafId:         number;
  lastFrameTime: number;
  smoothFps:     number;
  shapeImages:   (HTMLImageElement | null)[];
}

const state: LoopState = {
  source:        null,
  canvas:        null!,
  startTime:     0,
  rafId:         0,
  lastFrameTime: performance.now(),
  smoothFps:     0,
  shapeImages:   new Array(7).fill(null),
};

export function initLoop(canvas: HTMLCanvasElement): void {
  state.canvas = canvas;
}

// Resize the canvas buffer and let the display box hug the same aspect
// ratio, instead of staying locked to the CSS default (4:3) and
// letterboxing any source whose content isn't 4:3.
function resizeCanvas(newW: number, newH: number): void {
  if (state.canvas.width !== newW || state.canvas.height !== newH) {
    state.canvas.width  = newW;
    state.canvas.height = newH;
    const wrap = state.canvas.parentElement;
    if (wrap) {
      wrap.style.aspectRatio = `${newW} / ${newH}`;
      wrap.style.setProperty('--content-aspect', String(newW / newH));
    }
  }
}

export function setSource(src: LottieSource): void {
  state.source    = src;
  state.startTime = performance.now() / 1000;
  playingAtom.set(true);
}

export function setShapeImages(images: (HTMLImageElement | null)[]): void {
  state.shapeImages = images;
}

export function renderCurrentFrame(): void {
  if (!state.source) return;
  const pixels = state.source.getFrame(0, 1);
  if (!pixels) return;
  if (renderModeAtom.get() === 'shapes') {
    tickShapes(pixels);
  } else {
    tickAscii(pixels);
  }
}

export function startLoop(): void {
  cancelAnimationFrame(state.rafId);
  state.rafId = requestAnimationFrame(tick);
}

export function stopLoop(): void {
  cancelAnimationFrame(state.rafId);
  state.rafId = 0;
}

function tickAscii(pixels: ImageData): void {
  const params      = paramsAtom.get();
  const frame        = renderAscii(pixels, params);
  const ctx           = state.canvas.getContext('2d')!;
  const fontSize      = 9 * params.scale;
  const lh            = params.lineHeight ?? 2;
  const charH          = fontSize * lh;
  const fontFamily     = FONT_FAMILIES[Math.min(3, Math.round((params.fontIndex ?? 0) * 3))];

  // Size the canvas from the source image's own aspect ratio (not from
  // cols/fontSize) — paintToCanvas stretches the text horizontally to
  // exactly fill whatever width we give it, so this is what actually
  // determines the final on-screen proportions.
  const newH = Math.max(1, Math.round(frame.rows * charH));
  const newW = Math.max(1, Math.round(newH * (pixels.width / pixels.height)));

  resizeCanvas(newW, newH);

  paintToCanvas(frame, ctx, {
    font:       `${fontSize}px ${fontFamily}`,
    lineHeight: lh,
    bg:         bgColorAtom.get(),
    fg:         fgColorAtom.get(),
  });
}

function tickShapes(pixels: ImageData): void {
  const shapeParams = shapeParamsAtom.get();
  const slots        = shapeSlotsAtom.get();
  const frame          = renderShapes(pixels, shapeParams);
  const ctx             = state.canvas.getContext('2d')!;
  const newW            = Math.max(1, frame.cols * shapeParams.cellSize);
  const newH            = Math.max(1, frame.rows * shapeParams.cellSize);

  resizeCanvas(newW, newH);

  paintShapesToCanvas(frame, ctx, slots, state.shapeImages, {
    cellPx: shapeParams.cellSize,
    cellH:  shapeParams.cellSize,
    bg:     bgColorAtom.get(),
  });
}

function tick(now: number): void {
  state.rafId = requestAnimationFrame(tick);

  if (!playingAtom.get() || !state.source) return;

  const t      = now / 1000 - state.startTime;
  const speed  = renderModeAtom.get() === 'ascii' ? paramsAtom.get().speed : 1.0;
  const pixels = state.source.getFrame(t, speed);

  if (pixels) {
    if (renderModeAtom.get() === 'shapes') {
      tickShapes(pixels);
    } else {
      tickAscii(pixels);
    }
  }

  // EMA FPS
  const elapsed = now - state.lastFrameTime;
  state.lastFrameTime = now;
  if (elapsed > 0) {
    state.smoothFps = state.smoothFps * 0.9 + (1000 / elapsed) * 0.1;
    updateFPS(state.smoothFps);
  }
}
