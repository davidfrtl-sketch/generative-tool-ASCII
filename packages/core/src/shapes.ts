import { sampleLuminanceGrid } from './sample.js';
import type { ShapeParams, ShapeFrame, ShapeCell } from './types.js';

function clamp(v: number, min: number, max: number): number {
  return v < min ? min : v > max ? max : v;
}

export function renderShapes(pixels: ImageData, params: ShapeParams): ShapeFrame {
  const {
    cellSize, toneCount, shapeMode, singleShapeIndex,
    scaleMin, scaleMax, rotation, randomRotation, invert,
  } = params;

  const { cols, rows, luminances } = sampleLuminanceGrid(
    pixels, cellSize, cellSize, /* contrast */ 1.0, invert, /* jitter */ 0,
  );

  const lastToneIdx = Math.max(0, toneCount - 1);
  const cells: ShapeCell[] = new Array(luminances.length);

  for (let i = 0; i < luminances.length; i++) {
    const norm = luminances[i] / 255; // 0..1
    const toneIndex = shapeMode === 'single'
      ? clamp(singleShapeIndex, 0, lastToneIdx)
      : clamp(Math.round(norm * lastToneIdx), 0, lastToneIdx);
    const scale = scaleMin + (scaleMax - scaleMin) * norm;
    const rotationDeg = randomRotation
      ? rotation + Math.floor(Math.random() * 4) * 90
      : rotation;
    cells[i] = { toneIndex, scale, rotationDeg };
  }

  return { cols, rows, cells };
}
