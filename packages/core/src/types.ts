// packages/core/src/types.ts

export type Charset = 'block' | 'ascii' | 'binary' | 'dots' | 'custom';

export interface AsciiParams {
  density: number;       // 0..1   — density of sampling (more = smaller cells)
  contrast: number;      // 0.5..2.0
  charset: Charset;
  customChars?: string;  // used when charset === 'custom'
  scale: number;         // 0.25..2.0 — output zoom (applied by consumer)
  speed: number;         // 0.25..4.0 — animation playback rate multiplier
  jitter: number;        // 0..1   — per-cell luminance randomness
  invert: boolean;
  lineHeight: number;    // 1.0..3.0 — vertical cell multiplier (default 2.0)
  fontIndex: number;     // 0..0.99  — maps to FONT_FAMILIES[0..3]
}

export interface AsciiFrame {
  cols: number;
  rows: number;
  chars: string;         // flat, length === cols * rows, no separators
}

export interface PaintOpts {
  font?:       string;   // default: '9px "JetBrains Mono", monospace'
  fg?:         string;   // default: '#d8ff3e'
  bg?:         string;   // default: '#1a1a1a'
  lineHeight?: number;   // default: 2.0
}

export const FONT_FAMILIES = [
  '"JetBrains Mono", monospace',
  '"Courier New", Courier, monospace',
  '"SF Mono", "Fira Mono", monospace',
  'monospace',
] as const;

export interface NoiseParams {
  width: number;
  height: number;
  scale: number;         // 1..10 — spatial frequency
  octaves?: number;      // 1..4  — fractal detail layers (default 1)
}

export interface TextGenParams {
  width: number;
  height: number;
  font?: string;         // CSS font string, default '120px monospace'
  align?: CanvasTextAlign;
  baseline?: CanvasTextBaseline;
}

export const DEFAULT_PARAMS: AsciiParams = {
  density:    0.62,
  contrast:   1.4,
  charset:    'block',
  scale:      0.8,
  speed:      1.0,
  jitter:     0.15,
  invert:     false,
  lineHeight: 2.0,
  fontIndex:  0,
};
