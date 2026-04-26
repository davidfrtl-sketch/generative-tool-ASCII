import { describe, it, expect, vi } from 'vitest';
import { paintToPre, paintToCanvas } from '../paint.js';
import type { AsciiFrame } from '../types.js';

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
      canvas: { width: 100, height: 100 },
    } as unknown as CanvasRenderingContext2D;

    paintToCanvas(frame, ctx, { fg: '#ff0000', bg: '#000000' });
    expect(fills).toContain('#000000');
    expect(fills).toContain('#ff0000');
  });
});
