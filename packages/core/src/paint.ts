import type { AsciiFrame, PaintOpts } from './types.js';

const DEFAULT_FONT = '9px "JetBrains Mono", monospace';
const DEFAULT_FG   = '#d8ff3e';
const DEFAULT_BG   = '#1a1a1a';

export function paintToCanvas(
  frame: AsciiFrame,
  ctx: CanvasRenderingContext2D,
  opts: PaintOpts,
): void {
  const font = opts.font ?? DEFAULT_FONT;
  const fg   = opts.fg   ?? DEFAULT_FG;
  const bg   = opts.bg   ?? DEFAULT_BG;

  ctx.font = font;

  const fontSize = parseFloat(font) || 9;
  const charH    = fontSize * (opts.lineHeight ?? 2);

  const canvasW = (ctx as any).canvas?.width  ?? frame.cols * fontSize * 0.6;
  const canvasH = (ctx as any).canvas?.height ?? frame.rows * charH;

  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, canvasW, canvasH);

  ctx.fillStyle = fg;
  for (let row = 0; row < frame.rows; row++) {
    const line = frame.chars.slice(row * frame.cols, (row + 1) * frame.cols);
    ctx.fillText(line, 0, (row + 1) * charH - fontSize * 0.3);
  }
}

export function paintToPre(frame: AsciiFrame, el: HTMLPreElement): void {
  const lines: string[] = [];
  for (let row = 0; row < frame.rows; row++) {
    lines.push(frame.chars.slice(row * frame.cols, (row + 1) * frame.cols));
  }
  el.textContent = lines.join('\n');
}
