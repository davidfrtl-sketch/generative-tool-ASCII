import { getCharset } from './charsets.js';
import { sampleLuminanceGrid } from './sample.js';
import type { AsciiParams, AsciiFrame } from './types.js';

// Approximate advance-width-to-fontSize ratio of a monospace glyph. Sampling
// columns at this fraction of the row cell size (see cellW below) means the
// natural, undistorted character grid already reconstructs the source's
// aspect ratio — no horizontal stretching of the drawn glyphs is needed.
const GLYPH_ASPECT = 0.6;

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

export function renderAscii(pixels: ImageData, params: AsciiParams): AsciiFrame {
  const { density, contrast, charset, customChars, jitter, invert } = params;

  const cellPx = Math.max(1, Math.round(lerp(20, 2, density)));
  const cellH  = Math.max(1, Math.round(cellPx * (params.lineHeight ?? 2)));
  const cellW  = Math.max(1, Math.round(cellPx * GLYPH_ASPECT));

  const { cols, rows, luminances } = sampleLuminanceGrid(pixels, cellW, cellH, contrast, invert, jitter);

  const chars   = getCharset(charset, customChars);
  const lastIdx = chars.length - 1;

  let result = '';
  for (let i = 0; i < luminances.length; i++) {
    const idx = Math.round((luminances[i] / 255) * lastIdx);
    result += chars[idx];
  }

  return { cols, rows, chars: result };
}
