import { getCharset } from './charsets.js';
import type { AsciiParams, AsciiFrame } from './types.js';

function clamp(v: number, min: number, max: number): number {
  return v < min ? min : v > max ? max : v;
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

export function renderAscii(pixels: ImageData, params: AsciiParams): AsciiFrame {
  const { density, contrast, charset, customChars, jitter, invert } = params;

  const cellPx = Math.max(1, Math.round(lerp(20, 2, density)));
  const cellH  = Math.max(1, Math.round(cellPx * (params.lineHeight ?? 2)));

  const cols = Math.max(1, Math.floor(pixels.width  / cellPx));
  const rows = Math.max(1, Math.floor(pixels.height / cellH));

  const chars   = getCharset(charset, customChars);
  const lastIdx = chars.length - 1;

  let result = '';

  for (let row = 0; row < rows; row++) {
    for (let col = 0; col < cols; col++) {
      const px = Math.floor((col + 0.5) * cellPx);
      const py = Math.floor((row + 0.5) * cellH);
      const i  = (py * pixels.width + px) * 4;

      const r = pixels.data[i];
      const g = pixels.data[i + 1];
      const b = pixels.data[i + 2];

      // sRGB luminance
      let lum = 0.2126 * r + 0.7152 * g + 0.0722 * b;

      // Contrast curve
      lum = clamp(((lum / 255 - 0.5) * contrast + 0.5) * 255, 0, 255);

      // Invert
      if (invert) lum = 255 - lum;

      // Jitter (only when non-zero to keep determinism)
      if (jitter > 0) {
        lum = clamp(lum + (Math.random() - 0.5) * jitter * 255, 0, 255);
      }

      const idx = Math.round((lum / 255) * lastIdx);
      result += chars[idx];
    }
  }

  return { cols, rows, chars: result };
}
