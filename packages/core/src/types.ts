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

export interface ShapeParams {
  cellSize: number;          // 4–64px, default 16 — grid resolution (square cell side)
  toneCount: number;         // 3–7, default 7 — number of brightness buckets
  shapeMode: 'per-tone' | 'single';
  singleShapeIndex: number;  // slot used when shapeMode === 'single' (0..toneCount-1)
  scaleMin: number;          // 0–1 — shape size at minimum cell brightness
  scaleMax: number;          // 0–1 — shape size at maximum cell brightness
  rotation: 0 | 90 | 180 | 270; // global rotation applied to every shape
  randomRotation: boolean;   // add a random +90° multiple per cell on top of `rotation`
  invert: boolean;           // flip tone→shape/color mapping
}

export interface ShapeSlot {
  svg: string;    // raw SVG markup, fill color applied by recolorSvg()
  color: string;  // hex/CSS color for this tone zone
}

export interface ShapeCell {
  toneIndex: number;    // 0..toneCount-1, index into the ShapeSlot array
  scale: number;         // 0–1, interpolated from scaleMin/scaleMax by cell brightness
  rotationDeg: number;   // resolved rotation for this cell (rotation + random offset)
}

export interface ShapeFrame {
  cols: number;
  rows: number;
  cells: ShapeCell[];  // length === cols * rows, row-major
}

export const DEFAULT_SHAPE_PARAMS: ShapeParams = {
  cellSize:         16,
  toneCount:        7,
  shapeMode:        'per-tone',
  singleShapeIndex: 0,
  scaleMin:         0.3,
  scaleMax:         1.0,
  rotation:         0,
  randomRotation:   false,
  invert:           false,
};
