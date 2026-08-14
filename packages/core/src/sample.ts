function clamp(v: number, min: number, max: number): number {
  return v < min ? min : v > max ? max : v;
}

export interface LuminanceGrid {
  cols: number;
  rows: number;
  luminances: Float32Array; // row-major, length cols*rows, each 0..255
}

export function sampleLuminanceGrid(
  pixels: ImageData,
  cellPx: number,
  cellH: number,
  contrast: number,
  invert: boolean,
  jitter: number,
): LuminanceGrid {
  const cols = Math.max(1, Math.floor(pixels.width  / cellPx));
  const rows = Math.max(1, Math.floor(pixels.height / cellH));
  const luminances = new Float32Array(cols * rows);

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

      luminances[row * cols + col] = lum;
    }
  }

  return { cols, rows, luminances };
}
