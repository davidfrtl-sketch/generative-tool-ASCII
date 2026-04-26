// NOTE: This helper uses Canvas 2D API and requires a browser environment.
import type { TextGenParams } from './types.js';

export function genText(text: string, t: number, params: TextGenParams): ImageData {
  const { width, height, font = '120px monospace', align = 'center', baseline = 'middle' } = params;

  const canvas = document.createElement('canvas');
  canvas.width  = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#000000';
  ctx.fillRect(0, 0, width, height);

  ctx.font         = font;
  ctx.fillStyle    = '#ffffff';
  ctx.textAlign    = align;
  ctx.textBaseline = baseline;

  const offsetY = Math.sin(t) * 4;
  ctx.fillText(text, width / 2, height / 2 + offsetY);

  return ctx.getImageData(0, 0, width, height);
}
