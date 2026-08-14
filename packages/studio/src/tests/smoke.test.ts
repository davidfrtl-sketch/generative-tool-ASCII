import { describe, it, expect } from 'vitest';
import { renderAscii } from '@gv/core';
import type { AsciiParams } from '@gv/core';

describe('studio smoke', () => {
  it('renderAscii with default params returns non-empty frame', () => {
    const w = 100, h = 100;
    const raw = new Uint8ClampedArray(w * h * 4);
    for (let i = 0; i < raw.length; i += 4) {
      raw[i] = 128; raw[i+1] = 128; raw[i+2] = 128; raw[i+3] = 255;
    }
    const pixels = { data: raw, width: w, height: h } as unknown as ImageData;

    const params: AsciiParams = {
      density: 0.62, contrast: 1.4, charset: 'block',
      scale: 0.8, speed: 1.0, jitter: 0, invert: false,
      lineHeight: 2.0, fontIndex: 0,
    };
    const frame = renderAscii(pixels, params);

    expect(frame.chars.length).toBeGreaterThan(0);
    expect(frame.cols).toBeGreaterThan(0);
    expect(frame.rows).toBeGreaterThan(0);
    expect(frame.chars.length).toBe(frame.cols * frame.rows);
  });
});
