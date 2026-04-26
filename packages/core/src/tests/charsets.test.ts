import { describe, it, expect } from 'vitest';
import { getCharset, CHARSETS } from '../charsets.js';

describe('CHARSETS', () => {
  it('block charset has 5 chars from space to full block', () => {
    expect(CHARSETS.block).toBe(' ░▒▓█');
    expect(CHARSETS.block.length).toBe(5);
  });

  it('ascii charset has 10 chars', () => {
    expect(CHARSETS.ascii.length).toBe(10);
    expect(CHARSETS.ascii[0]).toBe(' ');
    expect(CHARSETS.ascii[9]).toBe('@');
  });

  it('binary charset has 3 chars', () => {
    expect(CHARSETS.binary).toBe(' 01');
  });

  it('dots charset has 6 chars', () => {
    expect(CHARSETS.dots.length).toBe(6);
  });
});

describe('getCharset', () => {
  it('returns predefined charset string for known names', () => {
    expect(getCharset('block')).toBe(CHARSETS.block);
    expect(getCharset('ascii')).toBe(CHARSETS.ascii);
  });

  it('returns customChars when charset is custom', () => {
    expect(getCharset('custom', 'ABC')).toBe('ABC');
  });

  it('falls back to ascii when custom but no customChars provided', () => {
    expect(getCharset('custom')).toBe(CHARSETS.ascii);
  });
});
