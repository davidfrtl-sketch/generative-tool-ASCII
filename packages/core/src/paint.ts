import type { AsciiFrame, PaintOpts, ShapeFrame, ShapeSlot } from './types.js';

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

  // A monospace font's natural glyph-advance width isn't a fixed fraction
  // of fontSize (it varies per font family), so measure a real row and
  // stretch horizontally to exactly fill canvasW. Without this, the row
  // renders at its natural (narrower) width and the reconstructed image's
  // aspect ratio no longer matches the source — it looks squished.
  const sampleLine   = frame.chars.slice(0, frame.cols);
  const naturalWidth = ctx.measureText(sampleLine).width;
  const scaleX       = naturalWidth > 0 ? canvasW / naturalWidth : 1;

  ctx.save();
  ctx.scale(scaleX, 1);
  for (let row = 0; row < frame.rows; row++) {
    const line = frame.chars.slice(row * frame.cols, (row + 1) * frame.cols);
    ctx.fillText(line, 0, (row + 1) * charH - fontSize * 0.3);
  }
  ctx.restore();
}

export function paintToPre(frame: AsciiFrame, el: HTMLPreElement): void {
  const lines: string[] = [];
  for (let row = 0; row < frame.rows; row++) {
    lines.push(frame.chars.slice(row * frame.cols, (row + 1) * frame.cols));
  }
  el.textContent = lines.join('\n');
}

function drawBuiltinCircle(ctx: CanvasRenderingContext2D, radius: number): void {
  ctx.beginPath();
  ctx.arc(0, 0, radius, 0, Math.PI * 2);
  ctx.fill();
}

export function paintShapesToCanvas(
  frame: ShapeFrame,
  ctx: CanvasRenderingContext2D,
  slots: ShapeSlot[],
  images: (HTMLImageElement | null)[],
  opts: { cellPx: number; cellH: number; bg: string },
): void {
  const { cellPx, cellH, bg } = opts;
  const canvasW = (ctx as any).canvas?.width  ?? frame.cols * cellPx;
  const canvasH = (ctx as any).canvas?.height ?? frame.rows * cellH;

  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, canvasW, canvasH);

  for (let row = 0; row < frame.rows; row++) {
    for (let col = 0; col < frame.cols; col++) {
      const i    = row * frame.cols + col;
      const cell = frame.cells[i];
      const cx   = (col + 0.5) * cellPx;
      const cy   = (row + 0.5) * cellH;
      const size = Math.min(cellPx, cellH) * cell.scale;

      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate((cell.rotationDeg * Math.PI) / 180);

      const img = images[cell.toneIndex] ?? null;
      if (img) {
        ctx.drawImage(img, -size / 2, -size / 2, size, size);
      } else {
        ctx.fillStyle = slots[cell.toneIndex]?.color ?? '#d8ff3e';
        drawBuiltinCircle(ctx, size / 2);
      }

      ctx.restore();
    }
  }
}
