import { describe, it, expect, vi } from 'vitest';
import { paintToPre, paintToCanvas, paintShapesToCanvas } from '../paint.js';
import type { AsciiFrame, ShapeFrame, ShapeSlot } from '../types.js';

const frame: AsciiFrame = { cols: 3, rows: 2, chars: 'ABCDEF' };

describe('paintToPre', () => {
  it('sets el.textContent to rows joined by newline', () => {
    const el = { textContent: '' } as HTMLPreElement;
    paintToPre(frame, el);
    expect(el.textContent).toBe('ABC\nDEF');
  });
});

describe('paintToCanvas', () => {
  it('calls fillRect and fillText for each row', () => {
    const ctx = {
      font: '',
      fillStyle: '',
      fillRect: vi.fn(),
      fillText: vi.fn(),
      measureText: vi.fn(() => ({ width: 6 })),
      save: vi.fn(),
      restore: vi.fn(),
      scale: vi.fn(),
      canvas: { width: 100, height: 100 },
    } as unknown as CanvasRenderingContext2D;

    paintToCanvas(frame, ctx, {});

    expect(ctx.fillRect).toHaveBeenCalledOnce();
    expect(ctx.fillText).toHaveBeenCalledTimes(2);
    expect(ctx.fillText).toHaveBeenNthCalledWith(1, 'ABC', 0, expect.any(Number));
    expect(ctx.fillText).toHaveBeenNthCalledWith(2, 'DEF', 0, expect.any(Number));
  });

  it('applies custom fg and bg colours', () => {
    const fills: string[] = [];
    const ctx = {
      font: '',
      get fillStyle() { return ''; },
      set fillStyle(v: string) { fills.push(v); },
      fillRect: vi.fn(),
      fillText: vi.fn(),
      measureText: vi.fn(() => ({ width: 6 })),
      save: vi.fn(),
      restore: vi.fn(),
      scale: vi.fn(),
      canvas: { width: 100, height: 100 },
    } as unknown as CanvasRenderingContext2D;

    paintToCanvas(frame, ctx, { fg: '#ff0000', bg: '#000000' });
    expect(fills).toContain('#000000');
    expect(fills).toContain('#ff0000');
  });

  it('scales horizontally so the row of glyphs spans the full canvas width, regardless of the font\'s natural advance width', () => {
    // frame has 3 cols; natural measured width of a 3-char row is 6px, but
    // the canvas is 100px wide — the row must be stretched 100/6x to
    // reconstruct the source image's aspect ratio instead of leaving it
    // squished to whatever width the font naturally renders at.
    const ctx = {
      font: '',
      fillStyle: '',
      fillRect: vi.fn(),
      fillText: vi.fn(),
      measureText: vi.fn(() => ({ width: 6 })),
      save: vi.fn(),
      restore: vi.fn(),
      scale: vi.fn(),
      canvas: { width: 100, height: 100 },
    } as unknown as CanvasRenderingContext2D;

    paintToCanvas(frame, ctx, {});

    expect(ctx.scale).toHaveBeenCalledWith(100 / 6, 1);
  });

  it('falls back to scale(1, 1) when the measured width is zero (e.g. an empty frame)', () => {
    const emptyFrame: AsciiFrame = { cols: 0, rows: 0, chars: '' };
    const ctx = {
      font: '',
      fillStyle: '',
      fillRect: vi.fn(),
      fillText: vi.fn(),
      measureText: vi.fn(() => ({ width: 0 })),
      save: vi.fn(),
      restore: vi.fn(),
      scale: vi.fn(),
      canvas: { width: 100, height: 100 },
    } as unknown as CanvasRenderingContext2D;

    paintToCanvas(emptyFrame, ctx, {});

    expect(ctx.scale).toHaveBeenCalledWith(1, 1);
  });
});

describe('paintShapesToCanvas', () => {
  const frame: ShapeFrame = {
    cols: 2, rows: 1,
    cells: [
      { toneIndex: 0, scale: 0.5, rotationDeg: 0 },
      { toneIndex: 1, scale: 0.8, rotationDeg: 90 },
    ],
  };
  const slots: ShapeSlot[] = [
    { svg: '', color: '#ff0000' },
    { svg: '', color: '#00ff00' },
  ];

  function makeCtx() {
    return {
      fillStyle: '',
      fillRect: vi.fn(),
      save: vi.fn(),
      restore: vi.fn(),
      translate: vi.fn(),
      rotate: vi.fn(),
      beginPath: vi.fn(),
      arc: vi.fn(),
      fill: vi.fn(),
      drawImage: vi.fn(),
      canvas: { width: 20, height: 10 },
    } as unknown as CanvasRenderingContext2D;
  }

  it('fills the background once', () => {
    const ctx = makeCtx();
    paintShapesToCanvas(frame, ctx, slots, [null, null], { cellPx: 10, cellH: 10, bg: '#1a1a1a' });
    expect(ctx.fillRect).toHaveBeenCalledOnce();
  });

  it('draws a built-in circle for a slot with no rasterized image', () => {
    const ctx = makeCtx();
    paintShapesToCanvas(frame, ctx, slots, [null, null], { cellPx: 10, cellH: 10, bg: '#1a1a1a' });
    expect(ctx.arc).toHaveBeenCalledTimes(2);
    expect(ctx.drawImage).not.toHaveBeenCalled();
  });

  it('draws the rasterized image when one is provided for the slot', () => {
    const ctx = makeCtx();
    const img = {} as HTMLImageElement;
    paintShapesToCanvas(frame, ctx, slots, [img, null], { cellPx: 10, cellH: 10, bg: '#1a1a1a' });
    expect(ctx.drawImage).toHaveBeenCalledOnce();
    expect(ctx.arc).toHaveBeenCalledTimes(1); // only the second (null-image) cell falls back
  });

  it('rotates and translates per cell', () => {
    const ctx = makeCtx();
    paintShapesToCanvas(frame, ctx, slots, [null, null], { cellPx: 10, cellH: 10, bg: '#1a1a1a' });
    expect(ctx.translate).toHaveBeenCalledTimes(2);
    expect(ctx.rotate).toHaveBeenCalledTimes(2);
    expect(ctx.rotate).toHaveBeenNthCalledWith(2, (90 * Math.PI) / 180);
  });
});
