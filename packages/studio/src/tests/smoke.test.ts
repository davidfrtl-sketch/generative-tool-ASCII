import { describe, it, expect, vi } from 'vitest';
import { renderAscii, renderShapes, paintShapesToCanvas } from '@gv/core';
import type { AsciiParams, ShapeParams } from '@gv/core';

describe('studio smoke', () => {
  it('renderAscii with default params returns non-empty frame', () => {
    const w = 100, h = 100;
    const raw = new Uint8ClampedArray(w * h * 4);
    for (let i = 0; i < raw.length; i += 4) {
      raw[i] = 128; raw[i+1] = 128; raw[i+2] = 128; raw[i+3] = 255;
    }
    const pixels = { data: raw, width: w, height: h } as unknown as ImageData;

    const params: AsciiParams = {
      density: 0.62, contrast: 1.4, charset: 'block',
      scale: 0.8, speed: 1.0, jitter: 0, invert: false,
      lineHeight: 2.0, fontIndex: 0,
    };
    const frame = renderAscii(pixels, params);

    expect(frame.chars.length).toBeGreaterThan(0);
    expect(frame.cols).toBeGreaterThan(0);
    expect(frame.rows).toBeGreaterThan(0);
    expect(frame.chars.length).toBe(frame.cols * frame.rows);
  });

  it('renderShapes + paintShapesToCanvas with default params paints without throwing', () => {
    const w = 40, h = 40;
    const raw = new Uint8ClampedArray(w * h * 4);
    for (let i = 0; i < raw.length; i += 4) {
      raw[i] = 90; raw[i+1] = 90; raw[i+2] = 90; raw[i+3] = 255;
    }
    const pixels = { data: raw, width: w, height: h } as unknown as ImageData;

    const shapeParams: ShapeParams = {
      cellSize: 8, toneCount: 7, shapeMode: 'per-tone', singleShapeIndex: 0,
      scaleMin: 0.3, scaleMax: 1.0, rotation: 0, randomRotation: false, invert: false,
    };
    const frame = renderShapes(pixels, shapeParams);
    expect(frame.cells.length).toBe(frame.cols * frame.rows);

    const ctx = {
      fillStyle: '',
      fillRect:  vi.fn(),
      save:      vi.fn(),
      restore:   vi.fn(),
      translate: vi.fn(),
      rotate:    vi.fn(),
      beginPath: vi.fn(),
      arc:       vi.fn(),
      fill:      vi.fn(),
      drawImage: vi.fn(),
      canvas: { width: w, height: h },
    } as unknown as CanvasRenderingContext2D;

    const slots = Array.from({ length: 7 }, () => ({ svg: '', color: '#d8ff3e' }));
    expect(() => paintShapesToCanvas(frame, ctx, slots, new Array(7).fill(null), {
      cellPx: shapeParams.cellSize, cellH: shapeParams.cellSize, bg: '#1a1a1a',
    })).not.toThrow();
  });
});
