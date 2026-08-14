import { describe, it, expect } from 'vitest';
import { renderAscii } from '../render.js';
import type { AsciiParams } from '../types.js';

function makeImageData(w: number, h: number, lum: number): ImageData {
  const data = new Uint8ClampedArray(w * h * 4);
  for (let i = 0; i < data.length; i += 4) {
    data[i] = lum; data[i+1] = lum; data[i+2] = lum; data[i+3] = 255;
  }
  return { data, width: w, height: h } as unknown as ImageData;
}

const baseParams: AsciiParams = {
  density: 0.5, contrast: 1.0, charset: 'ascii',
  scale: 1.0, speed: 1.0, jitter: 0, invert: false,
  lineHeight: 2.0, fontIndex: 0,
};

describe('renderAscii', () => {
  it('returns AsciiFrame with correct col/row counts', () => {
    const pixels = makeImageData(100, 100, 128);
    const frame = renderAscii(pixels, baseParams);
    // density=0.5 → cellPx = round(lerp(20,2,0.5)) = round(11) = 11, cellH=22.
    // Columns sample a narrower cell (cellPx * GLYPH_ASPECT = 11*0.6 = 6.6 -> 7)
    // than rows, so the natural (undistorted) glyph grid reconstructs the
    // source's aspect ratio without stretching any character.
    expect(frame.cols).toBe(Math.floor(100 / 7));
    expect(frame.rows).toBe(Math.floor(100 / 22));
    expect(frame.chars.length).toBe(frame.cols * frame.rows);
  });

  it('cols scale with 1/GLYPH_ASPECT relative to a naive cellPx-based column count', () => {
    // A 400x100 image at density=1.0 (cellPx=2, cellH=4): naive cols would be
    // floor(400/2)=200, but the aspect-correct column cell is 2*0.6=1.2 -> 1,
    // giving many more (narrower) columns so undistorted glyphs still span
    // the full width proportionally.
    const pixels = makeImageData(400, 100, 128);
    const frame = renderAscii(pixels, { ...baseParams, density: 1.0 });
    expect(frame.cols).toBeGreaterThan(200);
  });

  it('all-white image maps to last charset char (no invert)', () => {
    const pixels = makeImageData(20, 40, 255);
    const frame = renderAscii(pixels, { ...baseParams, density: 1.0 });
    expect(frame.chars.split('').every(c => c === '@')).toBe(true);
  });

  it('all-black image maps to space (first char)', () => {
    const pixels = makeImageData(20, 40, 0);
    const frame = renderAscii(pixels, { ...baseParams, density: 1.0 });
    expect(frame.chars.split('').every(c => c === ' ')).toBe(true);
  });

  it('invert flag swaps black↔white', () => {
    const pixels = makeImageData(20, 40, 255);
    const frame = renderAscii(pixels, { ...baseParams, density: 1.0, invert: true });
    expect(frame.chars.split('').every(c => c === ' ')).toBe(true);
  });

  it('uses custom charset when charset=custom', () => {
    const pixels = makeImageData(20, 40, 255);
    const frame = renderAscii(pixels, { ...baseParams, density: 1.0, charset: 'custom', customChars: 'XY' });
    expect(frame.chars.split('').every(c => c === 'Y')).toBe(true);
  });

  it('jitter=0 produces deterministic output', () => {
    const pixels = makeImageData(40, 40, 128);
    const f1 = renderAscii(pixels, baseParams);
    const f2 = renderAscii(pixels, baseParams);
    expect(f1.chars).toBe(f2.chars);
  });
});
