import { getCharset } from './charsets.js';
import { sampleLuminanceGrid } from './sample.js';
import type { AsciiParams, AsciiFrame } from './types.js';

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

export function renderAscii(pixels: ImageData, params: AsciiParams): AsciiFrame {
  const { density, contrast, charset, customChars, jitter, invert } = params;

  const cellPx = Math.max(1, Math.round(lerp(20, 2, density)));
  const cellH  = Math.max(1, Math.round(cellPx * (params.lineHeight ?? 2)));

  const { cols, rows, luminances } = sampleLuminanceGrid(pixels, cellPx, cellH, contrast, invert, jitter);

  const chars   = getCharset(charset, customChars);
  const lastIdx = chars.length - 1;

  let result = '';
  for (let i = 0; i < luminances.length; i++) {
    const idx = Math.round((luminances[i] / 255) * lastIdx);
    result += chars[idx];
  }

  return { cols, rows, chars: result };
}
