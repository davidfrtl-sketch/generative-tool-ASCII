import { describe, it, expect } from 'vitest';
import { renderShapes } from '../shapes.js';
import type { ShapeParams } from '../types.js';

function makeImageData(w: number, h: number, lum: number): ImageData {
  const data = new Uint8ClampedArray(w * h * 4);
  for (let i = 0; i < data.length; i += 4) {
    data[i] = lum; data[i+1] = lum; data[i+2] = lum; data[i+3] = 255;
  }
  return { data, width: w, height: h } as unknown as ImageData;
}

const baseParams: ShapeParams = {
  cellSize: 10, toneCount: 7, shapeMode: 'per-tone', singleShapeIndex: 0,
  scaleMin: 0.3, scaleMax: 1.0, rotation: 0, randomRotation: false, invert: false,
};

describe('renderShapes', () => {
  it('computes cols/rows from cellSize', () => {
    const pixels = makeImageData(100, 80, 128);
    const frame = renderShapes(pixels, baseParams);
    expect(frame.cols).toBe(10); // floor(100/10)
    expect(frame.rows).toBe(8);  // floor(80/10)
    expect(frame.cells.length).toBe(frame.cols * frame.rows);
  });

  it('darker cells get a lower toneIndex than brighter cells', () => {
    const w = 20, h = 10;
    const data = new Uint8ClampedArray(w * h * 4);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const lum = x < w / 2 ? 0 : 255;
        const i = (y * w + x) * 4;
        data[i] = lum; data[i+1] = lum; data[i+2] = lum; data[i+3] = 255;
      }
    }
    const pixels = { data, width: w, height: h } as unknown as ImageData;
    const frame = renderShapes(pixels, { ...baseParams, cellSize: 5 });
    const darkCell   = frame.cells[0];
    const brightCell = frame.cells[frame.cols - 1];
    expect(darkCell.toneIndex).toBeLessThan(brightCell.toneIndex);
  });

  it('invert flips the tone bucket direction', () => {
    const pixels = makeImageData(10, 10, 255); // all bright
    const normal   = renderShapes(pixels, { ...baseParams, cellSize: 10 });
    const inverted = renderShapes(pixels, { ...baseParams, cellSize: 10, invert: true });
    expect(normal.cells[0].toneIndex).toBeGreaterThan(inverted.cells[0].toneIndex);
  });

  it('scale values fall within [scaleMin, scaleMax]', () => {
    const pixels = makeImageData(30, 30, 128);
    const frame = renderShapes(pixels, { ...baseParams, cellSize: 10, scaleMin: 0.2, scaleMax: 0.9 });
    for (const cell of frame.cells) {
      expect(cell.scale).toBeGreaterThanOrEqual(0.2);
      expect(cell.scale).toBeLessThanOrEqual(0.9);
    }
  });

  it('shapeMode "single" uses singleShapeIndex for every cell', () => {
    const w = 20, h = 10;
    const data = new Uint8ClampedArray(w * h * 4);
    for (let i = 0; i < data.length; i += 4) {
      const v = (i / 4) % 256;
      data[i] = v; data[i+1] = v; data[i+2] = v; data[i+3] = 255;
    }
    const pixels = { data, width: w, height: h } as unknown as ImageData;
    const frame = renderShapes(pixels, { ...baseParams, cellSize: 5, shapeMode: 'single', singleShapeIndex: 3 });
    expect(frame.cells.every(c => c.toneIndex === 3)).toBe(true);
  });

  it('randomRotation=false keeps rotationDeg equal to params.rotation for every cell', () => {
    const pixels = makeImageData(20, 20, 128);
    const frame = renderShapes(pixels, { ...baseParams, cellSize: 10, rotation: 90 });
    expect(frame.cells.every(c => c.rotationDeg === 90)).toBe(true);
  });
});
