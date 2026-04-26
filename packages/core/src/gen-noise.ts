import type { NoiseParams } from './types.js';

function hash(n: number): number {
  const s = Math.sin(n) * 43758.5453123;
  return s - Math.floor(s);
}

function smoothstep(t: number): number {
  return t * t * (3 - 2 * t);
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function noise2d(x: number, y: number): number {
  const ix = Math.floor(x), iy = Math.floor(y);
  const fx = x - ix,         fy = y - iy;
  const ux = smoothstep(fx), uy = smoothstep(fy);
  return lerp(
    lerp(hash(ix +      iy * 57), hash(ix + 1 +      iy * 57), ux),
    lerp(hash(ix + (iy+1) * 57), hash(ix + 1 + (iy+1) * 57), ux),
    uy,
  );
}

export function genNoise(t: number, params: NoiseParams): ImageData {
  const { width, height, scale, octaves = 1 } = params;
  const data = new Uint8ClampedArray(width * height * 4);

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      let v = 0, amp = 1, freq = 1, total = 0;
      for (let o = 0; o < octaves; o++) {
        v += noise2d(
          (x / width)  * scale * freq + t * 0.3 * freq,
          (y / height) * scale * freq + t * 0.1 * freq,
        ) * amp;
        total += amp;
        amp  *= 0.5;
        freq *= 2;
      }
      const lum = Math.round((v / total) * 255);
      const i = (y * width + x) * 4;
      data[i] = lum; data[i+1] = lum; data[i+2] = lum; data[i+3] = 255;
    }
  }

  return { data, width, height } as unknown as ImageData;
}
