import type { Charset } from './types.js';

export const CHARSETS: Record<Exclude<Charset, 'custom'>, string> = {
  ascii:  ' .:-=+*#%@',
  block:  ' ░▒▓█',
  binary: ' 01',
  dots:   ' ·:;!|',
};

export function getCharset(charset: Charset, customChars?: string): string {
  if (charset === 'custom') return customChars ?? CHARSETS.ascii;
  return CHARSETS[charset];
}
