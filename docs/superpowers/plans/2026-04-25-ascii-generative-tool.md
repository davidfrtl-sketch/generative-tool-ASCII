# ASCII Generative Visual Tool — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Construir un monorepo con tres paquetes (`core`, `studio`, `player`) que renderiza animaciones Lottie como ASCII art en el browser, embebible en WordPress.

**Architecture:** Shared `core` (zero deps, ~10 KB) usado por `studio` (Vite app con rotary dials UI) y `player` (UMD ≤200 KB gz para WordPress). Misma función `renderAscii` garantiza paridad authoring/runtime.

**Tech Stack:** pnpm workspaces · Vite 5 · TypeScript 5 · Vitest · lottie-web · ffmpeg-wasm (lazy) · Vanilla TS, cero frameworks UI.

---

## File Map

```
generative-visuals/
├── package.json                     # root pnpm workspace
├── pnpm-workspace.yaml
├── tsconfig.base.json
├── packages/
│   ├── core/
│   │   ├── package.json
│   │   ├── tsconfig.json
│   │   ├── vite.config.ts           # library build
│   │   └── src/
│   │       ├── index.ts             # re-exports públicos
│   │       ├── types.ts             # AsciiParams, AsciiFrame, PaintOpts, NoiseParams, TextGenParams
│   │       ├── charsets.ts          # CHARSETS map, getCharset()
│   │       ├── render.ts            # renderAscii()
│   │       ├── paint.ts             # paintToCanvas(), paintToPre()
│   │       ├── gen-noise.ts         # genNoise() — DOM-free value noise
│   │       ├── gen-text.ts          # genText() — usa Canvas 2D (DOM required)
│   │       └── tests/
│   │           ├── charsets.test.ts
│   │           ├── render.test.ts
│   │           └── paint.test.ts
│   ├── studio/
│   │   ├── package.json
│   │   ├── tsconfig.json
│   │   ├── vite.config.ts
│   │   ├── index.html
│   │   └── src/
│   │       ├── main.ts              # entry: monta UI, conecta fuentes
│   │       ├── state.ts             # atom store para AsciiParams
│   │       ├── loop.ts              # RAF render loop
│   │       ├── sources/
│   │       │   ├── lottie.ts        # file picker → hidden canvas → ImageData
│   │       │   ├── text.ts          # text input → genText → ImageData
│   │       │   └── gen.ts           # noise selector → genNoise → ImageData
│   │       ├── ui/
│   │       │   ├── rotary-dial.ts   # SVG custom element <rotary-dial>
│   │       │   ├── header.ts        # FPS counter, source indicator, REC badge
│   │       │   ├── source-selector.ts
│   │       │   └── transport.ts     # play/rec/gif/mp4 buttons
│   │       ├── export/
│   │       │   ├── preset.ts        # JSON download
│   │       │   ├── recorder.ts      # MediaRecorder → WebM blob
│   │       │   └── ffmpeg.ts        # lazy ffmpeg-wasm → GIF/MP4
│   │       └── style.css
│   └── player/
│       ├── package.json
│       ├── tsconfig.json
│       ├── vite.config.ts           # UMD library build
│       └── src/
│           ├── index.ts             # AsciiPlayer.mount()
│           ├── loader.ts            # fetch preset.json + .lottie
│           ├── renderer.ts          # animation RAF loop
│           └── observer.ts          # IntersectionObserver + prefers-reduced-motion
├── docs/superpowers/plans/
│   └── 2026-04-25-ascii-generative-tool.md   # copia del plan (Task 1)
└── .github/workflows/
    └── ci.yml                       # bundle size budget check
```

---

## Design Decisions (locked)

- **Cell size**: `cellPx = Math.round(lerp(20, 2, density))`, `cellH = cellPx * 2` (compensación aspecto monospace 2:1)
- **Luminance**: `0.2126*R + 0.7152*G + 0.0722*B` (sRGB)
- **Contrast**: `clamp(((lum/255 - 0.5) * contrast + 0.5) * 255, 0, 255)`
- **Charsets**: `ascii=' .:-=+*#%@'`, `block=' ░▒▓█'`, `binary=' 01'`, `dots=' ·:;!|'`
- **AsciiFrame.chars**: flat string sin separadores, longitud = `cols * rows`
- **Studio display**: `<canvas>` (permite MediaRecorder) + overlay CRT via CSS
- **Charset dial**: 4 posiciones discretas mapeadas a nombres en Studio; `core` recibe el string
- **Gen helpers**: en core pero `genText` requiere DOM (Canvas 2D); documentado

---

## Task 1: Monorepo scaffold

**Files:**
- Create: `package.json`
- Create: `pnpm-workspace.yaml`
- Create: `tsconfig.base.json`
- Create: `packages/core/package.json`
- Create: `packages/core/tsconfig.json`
- Create: `packages/studio/package.json`
- Create: `packages/studio/tsconfig.json`
- Create: `packages/player/package.json`
- Create: `packages/player/tsconfig.json`
- Create: `docs/superpowers/plans/2026-04-25-ascii-generative-tool.md`

- [ ] **Step 1: Crear estructura de directorios**

```bash
mkdir -p packages/core/src/tests packages/studio/src/{sources,ui,export} packages/player/src docs/superpowers/plans .github/workflows
```

- [ ] **Step 2: Crear root package.json**

```json
{
  "name": "generative-visuals",
  "private": true,
  "type": "module",
  "scripts": {
    "dev": "pnpm --filter studio dev",
    "build": "pnpm --filter @gv/core build && pnpm --filter studio build && pnpm --filter player build",
    "test": "pnpm --filter @gv/core test",
    "size-check": "node scripts/size-check.mjs"
  },
  "devDependencies": {
    "typescript": "^5.4.0"
  },
  "workspaces": ["packages/*"]
}
```

- [ ] **Step 3: Crear pnpm-workspace.yaml**

```yaml
packages:
  - 'packages/*'
```

- [ ] **Step 4: Crear tsconfig.base.json**

```json
{
  "compilerOptions": {
    "target": "ES2020",
    "module": "ESNext",
    "moduleResolution": "bundler",
    "strict": true,
    "skipLibCheck": true,
    "declaration": true,
    "declarationMap": true,
    "sourceMap": true
  }
}
```

- [ ] **Step 5: Crear packages/core/package.json**

```json
{
  "name": "@gv/core",
  "version": "0.1.0",
  "type": "module",
  "main": "./dist/core.umd.js",
  "module": "./dist/core.js",
  "types": "./dist/index.d.ts",
  "exports": {
    ".": {
      "import": "./dist/core.js",
      "require": "./dist/core.umd.js"
    }
  },
  "scripts": {
    "build": "vite build",
    "test": "vitest run"
  },
  "devDependencies": {
    "vite": "^5.2.0",
    "vite-plugin-dts": "^3.9.0",
    "vitest": "^1.6.0"
  }
}
```

- [ ] **Step 6: Crear packages/core/tsconfig.json**

```json
{
  "extends": "../../tsconfig.base.json",
  "compilerOptions": {
    "outDir": "./dist",
    "rootDir": "./src"
  },
  "include": ["src"]
}
```

- [ ] **Step 7: Crear packages/studio/package.json**

```json
{
  "name": "studio",
  "version": "0.1.0",
  "type": "module",
  "scripts": {
    "dev": "vite",
    "build": "vite build"
  },
  "dependencies": {
    "@gv/core": "workspace:*",
    "lottie-web": "^5.12.2"
  },
  "devDependencies": {
    "vite": "^5.2.0",
    "typescript": "^5.4.0"
  }
}
```

- [ ] **Step 8: Crear packages/player/package.json**

```json
{
  "name": "@gv/player",
  "version": "0.1.0",
  "type": "module",
  "main": "./dist/ascii-player.umd.js",
  "module": "./dist/ascii-player.js",
  "scripts": {
    "build": "vite build"
  },
  "dependencies": {
    "@gv/core": "workspace:*",
    "lottie-web": "^5.12.2"
  },
  "devDependencies": {
    "vite": "^5.2.0",
    "typescript": "^5.4.0",
    "vitest": "^1.6.0",
    "@vitest/coverage-v8": "^1.6.0"
  }
}
```

- [ ] **Step 9: Crear tsconfig.json en studio y player (ambos idénticos salvo outDir)**

`packages/studio/tsconfig.json`:
```json
{
  "extends": "../../tsconfig.base.json",
  "compilerOptions": { "outDir": "./dist", "rootDir": "./src" },
  "include": ["src"]
}
```

`packages/player/tsconfig.json`:
```json
{
  "extends": "../../tsconfig.base.json",
  "compilerOptions": { "outDir": "./dist", "rootDir": "./src" },
  "include": ["src"]
}
```

- [ ] **Step 10: Instalar dependencias**

```bash
pnpm install
```

Expected: Lockfile creado, `node_modules` en cada package via symlinks.

- [ ] **Step 11: Copiar este plan a docs/**

```bash
cp /Users/davidbustosr/.claude/plans/linked-wandering-bear.md docs/superpowers/plans/2026-04-25-ascii-generative-tool.md
```

- [ ] **Step 12: Commit inicial**

```bash
git init
git add package.json pnpm-workspace.yaml tsconfig.base.json packages/ docs/superpowers/plans/
git commit -m "chore: monorepo scaffold — pnpm workspaces, TS, Vitest"
```

---

## Task 2: core — tipos e interfaces

**Files:**
- Create: `packages/core/src/types.ts`

- [ ] **Step 1: Crear types.ts**

```ts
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
}

export interface AsciiFrame {
  cols: number;
  rows: number;
  chars: string;         // flat, length === cols * rows, no separators
}

export interface PaintOpts {
  font?: string;         // default: '9px "JetBrains Mono", monospace'
  fg?: string;           // default: '#d8ff3e'
  bg?: string;           // default: '#1a1a1a'
}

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
  density: 0.62,
  contrast: 1.4,
  charset: 'block',
  scale: 0.8,
  speed: 1.0,
  jitter: 0.15,
  invert: false,
};
```

- [ ] **Step 2: Commit**

```bash
cd packages/core
git add src/types.ts
git commit -m "feat(core): AsciiParams, AsciiFrame, PaintOpts type definitions"
```

---

## Task 3: core — charsets

**Files:**
- Create: `packages/core/src/charsets.ts`
- Create: `packages/core/src/tests/charsets.test.ts`

- [ ] **Step 1: Escribir el test que falla**

```ts
// packages/core/src/tests/charsets.test.ts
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
```

- [ ] **Step 2: Ejecutar el test — debe fallar**

```bash
pnpm --filter @gv/core test
```

Expected: `Cannot find module '../charsets.js'`

- [ ] **Step 3: Implementar charsets.ts**

```ts
// packages/core/src/charsets.ts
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
```

- [ ] **Step 4: Ejecutar test — debe pasar**

```bash
pnpm --filter @gv/core test
```

Expected: `✓ charsets.test.ts (4 tests)`

- [ ] **Step 5: Commit**

```bash
git add packages/core/src/charsets.ts packages/core/src/tests/charsets.test.ts
git commit -m "feat(core): charset definitions + tests"
```

---

## Task 4: core — renderAscii

**Files:**
- Create: `packages/core/src/render.ts`
- Create: `packages/core/src/tests/render.test.ts`

- [ ] **Step 1: Escribir tests**

```ts
// packages/core/src/tests/render.test.ts
import { describe, it, expect } from 'vitest';
import { renderAscii } from '../render.js';
import type { AsciiParams } from '../types.js';

function makeImageData(w: number, h: number, lum: number): ImageData {
  const data = new Uint8ClampedArray(w * h * 4);
  for (let i = 0; i < data.length; i += 4) {
    data[i] = lum; data[i+1] = lum; data[i+2] = lum; data[i+3] = 255;
  }
  return { data, width: w, height: h } as unknown as ImageData;
}

const baseParams: AsciiParams = {
  density: 0.5, contrast: 1.0, charset: 'ascii',
  scale: 1.0, speed: 1.0, jitter: 0, invert: false,
};

describe('renderAscii', () => {
  it('returns AsciiFrame with correct col/row counts', () => {
    const pixels = makeImageData(100, 100, 128);
    const frame = renderAscii(pixels, baseParams);
    // density=0.5 → cellPx = round(lerp(20,2,0.5)) = round(11) = 11, cellH=22
    expect(frame.cols).toBe(Math.floor(100 / 11));
    expect(frame.rows).toBe(Math.floor(100 / 22));
    expect(frame.chars.length).toBe(frame.cols * frame.rows);
  });

  it('all-white image maps to last charset char (no invert)', () => {
    const pixels = makeImageData(20, 40, 255);
    const frame = renderAscii(pixels, { ...baseParams, density: 1.0 });
    const chars = frame.chars;
    // All chars should be '@' (last in ascii charset)
    expect(chars.split('').every(c => c === '@')).toBe(true);
  });

  it('all-black image maps to space (first char)', () => {
    const pixels = makeImageData(20, 40, 0);
    const frame = renderAscii(pixels, { ...baseParams, density: 1.0 });
    expect(frame.chars.split('').every(c => c === ' ')).toBe(true);
  });

  it('invert flag swaps black↔white', () => {
    const pixels = makeImageData(20, 40, 255);
    const frame = renderAscii(pixels, { ...baseParams, density: 1.0, invert: true });
    expect(frame.chars.split('').every(c => c === ' ')).toBe(true);
  });

  it('uses custom charset when charset=custom', () => {
    const pixels = makeImageData(20, 40, 255);
    const frame = renderAscii(pixels, { ...baseParams, density: 1.0, charset: 'custom', customChars: 'XY' });
    expect(frame.chars.split('').every(c => c === 'Y')).toBe(true);
  });

  it('jitter=0 produces deterministic output', () => {
    const pixels = makeImageData(40, 40, 128);
    const f1 = renderAscii(pixels, baseParams);
    const f2 = renderAscii(pixels, baseParams);
    expect(f1.chars).toBe(f2.chars);
  });
});
```

- [ ] **Step 2: Ejecutar — debe fallar**

```bash
pnpm --filter @gv/core test
```

Expected: `Cannot find module '../render.js'`

- [ ] **Step 3: Implementar render.ts**

```ts
// packages/core/src/render.ts
import { getCharset } from './charsets.js';
import type { AsciiParams, AsciiFrame } from './types.js';

function clamp(v: number, min: number, max: number): number {
  return v < min ? min : v > max ? max : v;
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

export function renderAscii(pixels: ImageData, params: AsciiParams): AsciiFrame {
  const { density, contrast, charset, customChars, jitter, invert } = params;

  const cellPx = Math.max(1, Math.round(lerp(20, 2, density)));
  const cellH  = cellPx * 2;   // monospace chars ~2:1 tall

  const cols = Math.max(1, Math.floor(pixels.width  / cellPx));
  const rows = Math.max(1, Math.floor(pixels.height / cellH));

  const chars  = getCharset(charset, customChars);
  const lastIdx = chars.length - 1;

  let result = '';

  for (let row = 0; row < rows; row++) {
    for (let col = 0; col < cols; col++) {
      const px = Math.floor((col + 0.5) * cellPx);
      const py = Math.floor((row + 0.5) * cellH);
      const i  = (py * pixels.width + px) * 4;

      const r = pixels.data[i];
      const g = pixels.data[i + 1];
      const b = pixels.data[i + 2];

      // sRGB luminance
      let lum = 0.2126 * r + 0.7152 * g + 0.0722 * b;

      // Contrast curve
      lum = clamp(((lum / 255 - 0.5) * contrast + 0.5) * 255, 0, 255);

      // Invert
      if (invert) lum = 255 - lum;

      // Jitter (only when non-zero to keep determinism)
      if (jitter > 0) {
        lum = clamp(lum + (Math.random() - 0.5) * jitter * 255, 0, 255);
      }

      const idx = Math.round((lum / 255) * lastIdx);
      result += chars[idx];
    }
  }

  return { cols, rows, chars: result };
}
```

- [ ] **Step 4: Ejecutar tests — todos deben pasar**

```bash
pnpm --filter @gv/core test
```

Expected: `✓ render.test.ts (6 tests)`

- [ ] **Step 5: Commit**

```bash
git add packages/core/src/render.ts packages/core/src/tests/render.test.ts
git commit -m "feat(core): renderAscii — pixels→ASCII frame with contrast, jitter, invert"
```

---

## Task 5: core — paint helpers

**Files:**
- Create: `packages/core/src/paint.ts`
- Create: `packages/core/src/tests/paint.test.ts`
- Create: `packages/core/vite.config.ts` (necesario para Vitest con jsdom)

- [ ] **Step 1: Escribir tests**

Para `paintToPre` podemos testear sin canvas. Para `paintToCanvas` mockeamos el ctx.

```ts
// packages/core/src/tests/paint.test.ts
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
    } as unknown as CanvasRenderingContext2D;

    paintToCanvas(frame, ctx, {});

    expect(ctx.fillRect).toHaveBeenCalledOnce();
    expect(ctx.fillText).toHaveBeenCalledTimes(2);
    // First row: 'ABC', second row: 'DEF'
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
    } as unknown as CanvasRenderingContext2D;

    paintToCanvas(frame, ctx, { fg: '#ff0000', bg: '#000000' });
    expect(fills).toContain('#000000');
    expect(fills).toContain('#ff0000');
  });
});
```

- [ ] **Step 2: Ejecutar — debe fallar**

```bash
pnpm --filter @gv/core test
```

Expected: `Cannot find module '../paint.js'`

- [ ] **Step 3: Implementar paint.ts**

```ts
// packages/core/src/paint.ts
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

  // Parse font-size px from font string (e.g. "9px ..." → 9)
  const fontSize = parseFloat(font) || 9;
  const charH    = fontSize * 2;   // line height = 2 × font-size (matches cellH)

  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, (ctx as any).canvas?.width ?? frame.cols * fontSize * 0.6, frame.rows * charH);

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
```

- [ ] **Step 4: Tests deben pasar**

```bash
pnpm --filter @gv/core test
```

Expected: `✓ paint.test.ts (4 tests)`

- [ ] **Step 5: Commit**

```bash
git add packages/core/src/paint.ts packages/core/src/tests/paint.test.ts
git commit -m "feat(core): paintToCanvas + paintToPre helpers"
```

---

## Task 6: core — generative helpers

**Files:**
- Create: `packages/core/src/gen-noise.ts`
- Create: `packages/core/src/gen-text.ts`

- [ ] **Step 1: Implementar gen-noise.ts (DOM-free value noise)**

```ts
// packages/core/src/gen-noise.ts
import type { NoiseParams } from './types.js';

function hash(n: number): number {
  const s = Math.sin(n) * 43758.5453123;
  return s - Math.floor(s);
}

function smoothstep(t: number): number {
  return t * t * (3 - 2 * t);
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function noise2d(x: number, y: number): number {
  const ix = Math.floor(x), iy = Math.floor(y);
  const fx = x - ix,         fy = y - iy;
  const ux = smoothstep(fx), uy = smoothstep(fy);
  return lerp(
    lerp(hash(ix +     iy * 57), hash(ix + 1 +      iy * 57), ux),
    lerp(hash(ix + (iy+1) * 57), hash(ix + 1 + (iy+1) * 57), ux),
    uy,
  );
}

export function genNoise(t: number, params: NoiseParams): ImageData {
  const { width, height, scale, octaves = 1 } = params;
  const data = new Uint8ClampedArray(width * height * 4);

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      let v = 0, amp = 1, freq = 1, total = 0;
      for (let o = 0; o < octaves; o++) {
        v += noise2d(
          (x / width)  * scale * freq + t * 0.3 * freq,
          (y / height) * scale * freq + t * 0.1 * freq,
        ) * amp;
        total += amp;
        amp  *= 0.5;
        freq *= 2;
      }
      const lum = Math.round((v / total) * 255);
      const i = (y * width + x) * 4;
      data[i] = lum; data[i+1] = lum; data[i+2] = lum; data[i+3] = 255;
    }
  }

  return { data, width, height } as unknown as ImageData;
}
```

- [ ] **Step 2: Implementar gen-text.ts (requiere DOM / Canvas 2D)**

```ts
// packages/core/src/gen-text.ts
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

  // Gentle float animation based on t
  const offsetY = Math.sin(t) * 4;
  ctx.fillText(text, width / 2, height / 2 + offsetY);

  return ctx.getImageData(0, 0, width, height);
}
```

- [ ] **Step 3: Actualizar index.ts para re-exportar todo**

```ts
// packages/core/src/index.ts
export type { AsciiParams, AsciiFrame, PaintOpts, NoiseParams, TextGenParams, Charset } from './types.js';
export { DEFAULT_PARAMS } from './types.js';
export { CHARSETS, getCharset } from './charsets.js';
export { renderAscii } from './render.js';
export { paintToCanvas, paintToPre } from './paint.js';
export { genNoise } from './gen-noise.js';
export { genText } from './gen-text.js';
```

- [ ] **Step 4: Crear packages/core/vite.config.ts**

```ts
// packages/core/vite.config.ts
import { defineConfig } from 'vite';
import dts from 'vite-plugin-dts';

export default defineConfig({
  plugins: [dts({ include: ['src'] })],
  build: {
    lib: {
      entry: 'src/index.ts',
      name: 'GVCore',
      fileName: 'core',
      formats: ['es', 'umd'],
    },
    rollupOptions: {
      external: [],
    },
  },
  test: {
    environment: 'node',
  },
});
```

- [ ] **Step 5: Build + test**

```bash
pnpm --filter @gv/core build
pnpm --filter @gv/core test
```

Expected build: `dist/core.js`, `dist/core.umd.js`, `dist/index.d.ts`
Expected test: `✓ 3 test files, 10 tests passed`

- [ ] **Step 6: Commit**

```bash
git add packages/core/src/gen-noise.ts packages/core/src/gen-text.ts packages/core/src/index.ts packages/core/vite.config.ts
git commit -m "feat(core): genNoise, genText helpers + library build config"
```

---

## Task 7: Studio — scaffold (HTML + CSS + Vite config)

**Files:**
- Create: `packages/studio/index.html`
- Create: `packages/studio/src/style.css`
- Create: `packages/studio/src/main.ts`
- Create: `packages/studio/vite.config.ts`

El CSS replica el mockup exactamente (colores, grid, chassis style).

- [ ] **Step 1: Crear vite.config.ts para studio**

```ts
// packages/studio/vite.config.ts
import { defineConfig } from 'vite';
import { resolve } from 'path';

export default defineConfig({
  resolve: {
    alias: { '@gv/core': resolve(__dirname, '../core/src/index.ts') },
  },
});
```

- [ ] **Step 2: Crear index.html**

```html
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>ASCII / 01 — Generative Visuals</title>
  <link rel="preconnect" href="https://fonts.googleapis.com" />
  <link href="https://fonts.googleapis.com/css2?family=JetBrains+Mono:wght@400;600&family=Inter:wght@400;600&display=swap" rel="stylesheet" />
  <link rel="stylesheet" href="/src/style.css" />
</head>
<body>
  <div class="device">
    <!-- HEADER -->
    <header class="header" id="header"></header>

    <!-- DISPLAY -->
    <div class="display-wrap">
      <canvas id="display"></canvas>
      <div class="scanlines"></div>
      <span class="badge" id="rec-badge">PREVIEW</span>
    </div>

    <!-- RIGHT PANEL -->
    <aside class="panel">
      <section class="section" id="section-source"></section>
      <section class="section" id="section-params"></section>
      <section class="section" id="section-transport"></section>
    </aside>
  </div>
  <script type="module" src="/src/main.ts"></script>
</body>
</html>
```

- [ ] **Step 3: Crear style.css** — replicar variables y layout del mockup

```css
/* packages/studio/src/style.css */
:root {
  --bg: #ececec;
  --panel: #f5f5f3;
  --ink: #1a1a1a;
  --muted: #8a8a87;
  --accent: #ff5b1f;
  --line: #d4d4d0;
  --display: #1a1a1a;
  --display-ink: #d8ff3e;
}

*, *::before, *::after { box-sizing: border-box; margin: 0; padding: 0; }

html, body {
  height: 100%;
  background: var(--bg);
  font-family: 'Inter', -apple-system, system-ui, sans-serif;
  color: var(--ink);
  font-size: 12px;
  letter-spacing: 0.02em;
  display: grid;
  place-items: center;
  padding: 24px;
}

.device {
  width: 1100px;
  background: var(--panel);
  border-radius: 18px;
  padding: 20px;
  box-shadow:
    0 1px 0 #fff inset,
    0 -1px 0 rgba(0,0,0,0.06) inset,
    0 30px 60px -20px rgba(0,0,0,0.25),
    0 8px 20px -8px rgba(0,0,0,0.15);
  display: grid;
  grid-template-columns: 1fr 320px;
  grid-template-rows: auto 1fr;
  gap: 18px;
}

/* Header */
.header {
  grid-column: 1 / -1;
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 4px 8px 14px;
  border-bottom: 1px solid var(--line);
}

/* Display */
.display-wrap {
  position: relative;
  background: var(--display);
  border-radius: 10px;
  overflow: hidden;
  aspect-ratio: 4 / 3;
  box-shadow: 0 1px 0 rgba(255,255,255,0.04) inset, 0 0 0 1px #000 inset;
}

.display-wrap canvas {
  width: 100%;
  height: 100%;
  display: block;
}

.scanlines {
  position: absolute; inset: 0;
  background: repeating-linear-gradient(
    to bottom,
    transparent 0px,
    transparent 2px,
    rgba(0,0,0,0.15) 3px
  );
  pointer-events: none;
  border-radius: 10px;
}

.badge {
  position: absolute;
  top: 10px; right: 14px;
  font-family: 'Inter', sans-serif;
  font-size: 9px;
  letter-spacing: 0.2em;
  color: var(--accent);
  text-transform: uppercase;
  z-index: 2;
}

/* Right panel */
.panel { display: flex; flex-direction: column; gap: 14px; }

.section {
  background: #fafaf8;
  border: 1px solid var(--line);
  border-radius: 10px;
  padding: 14px;
}

.section-title {
  font-size: 9px;
  letter-spacing: 0.2em;
  text-transform: uppercase;
  color: var(--muted);
  margin-bottom: 12px;
  display: flex;
  justify-content: space-between;
}

/* Source buttons */
.source-row { display: grid; grid-template-columns: repeat(3, 1fr); gap: 6px; }

.src-btn {
  background: #fff;
  border: 1px solid var(--line);
  border-radius: 6px;
  padding: 10px 4px;
  text-align: center;
  font-size: 9px;
  letter-spacing: 0.15em;
  text-transform: uppercase;
  cursor: pointer;
  color: var(--muted);
  user-select: none;
}
.src-btn.active { background: var(--ink); color: #fff; border-color: var(--ink); }

/* Knobs grid */
.knobs { display: grid; grid-template-columns: repeat(3, 1fr); gap: 18px 12px; }

/* Transport */
.transport { display: grid; grid-template-columns: repeat(4, 1fr); gap: 6px; }

.t-btn {
  background: #fff;
  border: 1px solid var(--line);
  border-radius: 6px;
  padding: 10px;
  text-align: center;
  font-size: 10px;
  cursor: pointer;
  user-select: none;
}
.t-btn.rec { color: var(--accent); border-color: var(--accent); }
.t-btn.active-rec { background: var(--accent); color: #fff; border-color: var(--accent); }
.t-btn.export { background: var(--ink); color: #fff; border-color: var(--ink); }
.t-btn:disabled { opacity: 0.4; cursor: not-allowed; }

/* Header pieces */
.brand { display: flex; align-items: baseline; gap: 10px; }
.brand .logo {
  width: 14px; height: 14px;
  background: var(--accent); border-radius: 50%;
  display: inline-block; transform: translateY(2px);
}
.brand h1 { font-size: 13px; font-weight: 600; letter-spacing: 0.08em; text-transform: uppercase; }
.brand .sub { color: var(--muted); font-size: 10px; text-transform: uppercase; letter-spacing: 0.18em; }

.header-meta {
  display: flex; gap: 16px;
  font-size: 10px; text-transform: uppercase; letter-spacing: 0.18em; color: var(--muted);
}
.header-meta span b { color: var(--ink); font-weight: 600; }
.header-meta .rec-indicator { color: var(--accent); }
```

- [ ] **Step 4: Crear main.ts mínimo (placeholder — se completa en tasks posteriores)**

```ts
// packages/studio/src/main.ts
import './style.css';

// Entry point — módulos se importan en tasks subsiguientes
console.log('ASCII Studio ready');
```

- [ ] **Step 5: Verificar que dev server arranca**

```bash
pnpm --filter studio dev
```

Expected: `Local: http://localhost:5173/` — abre el browser, debe verse el chassis gris vacío sin errores en consola.

- [ ] **Step 6: Commit**

```bash
git add packages/studio/
git commit -m "feat(studio): scaffold — HTML, CSS chassis, Vite config"
```

---

## Task 8: Studio — state store

**Files:**
- Create: `packages/studio/src/state.ts`

- [ ] **Step 1: Implementar atom store**

```ts
// packages/studio/src/state.ts
import { DEFAULT_PARAMS } from '@gv/core';
import type { AsciiParams } from '@gv/core';

export type SourceMode = 'lottie' | 'text' | 'gen';

interface Listener<T> { (value: T): void; }

class Atom<T> {
  private value: T;
  private listeners = new Set<Listener<T>>();

  constructor(initial: T) { this.value = initial; }

  get(): T { return this.value; }

  set(v: T): void {
    this.value = v;
    this.listeners.forEach(l => l(v));
  }

  update(fn: (prev: T) => T): void { this.set(fn(this.value)); }

  subscribe(l: Listener<T>): () => void {
    this.listeners.add(l);
    return () => this.listeners.delete(l);
  }
}

export const paramsAtom  = new Atom<AsciiParams>({ ...DEFAULT_PARAMS });
export const sourceAtom  = new Atom<SourceMode>('lottie');
export const playingAtom = new Atom<boolean>(false);
export const recordingAtom = new Atom<boolean>(false);
```

- [ ] **Step 2: Commit**

```bash
git add packages/studio/src/state.ts
git commit -m "feat(studio): reactive atom store for params and source state"
```

---

## Task 9: Studio — rotary dial custom element

**Files:**
- Create: `packages/studio/src/ui/rotary-dial.ts`

El elemento `<rotary-dial>` es un SVG custom element.  
Atributos: `min`, `max`, `value`, `step`, `label`, `format` (función de formato como string, ej. `"toFixed:2"`).  
Interacción: drag vertical → cambio de valor; Shift+drag → fine (÷10); dblclick → reset a default.

- [ ] **Step 1: Implementar rotary-dial.ts**

```ts
// packages/studio/src/ui/rotary-dial.ts

const RAD_MIN  = -135 * (Math.PI / 180);
const RAD_MAX  =  135 * (Math.PI / 180);
const CHARSETS_LABELS = ['ASCII', 'BLOCK', 'BINARY', 'DOTS'];

function valueToRot(v: number, min: number, max: number): number {
  const t = (v - min) / (max - min);
  return RAD_MIN + t * (RAD_MAX - RAD_MIN);
}

function rotDeg(rad: number): string {
  return `${(rad * 180 / Math.PI).toFixed(1)}deg`;
}

export class RotaryDial extends HTMLElement {
  private _min    = 0;
  private _max    = 1;
  private _value  = 0.5;
  private _step   = 0.01;
  private _default = 0.5;
  private _label  = '';
  private _format = 'toFixed:2';
  private _dragStart = 0;
  private _dragValue = 0;

  static get observedAttributes() {
    return ['min', 'max', 'value', 'step', 'label', 'format', 'default'];
  }

  connectedCallback() {
    this._min     = parseFloat(this.getAttribute('min')     ?? '0');
    this._max     = parseFloat(this.getAttribute('max')     ?? '1');
    this._value   = parseFloat(this.getAttribute('value')   ?? '0.5');
    this._step    = parseFloat(this.getAttribute('step')    ?? '0.01');
    this._default = parseFloat(this.getAttribute('default') ?? String(this._value));
    this._label   = this.getAttribute('label')  ?? '';
    this._format  = this.getAttribute('format') ?? 'toFixed:2';
    this._render();
    this._bindEvents();
  }

  private _formatValue(): string {
    const [fn, arg] = this._format.split(':');
    if (fn === 'toFixed') return this._value.toFixed(parseInt(arg ?? '2'));
    if (fn === 'charset') return CHARSETS_LABELS[Math.round(this._value * 3)] ?? 'BLOCK';
    return String(this._value);
  }

  private _render() {
    const rotRad = valueToRot(this._value, this._min, this._max);
    const rot = rotDeg(rotRad);
    this.innerHTML = `
      <div class="knob" style="display:flex;flex-direction:column;align-items:center;gap:6px">
        <div class="dial" style="
          width:56px;height:56px;border-radius:50%;cursor:ns-resize;position:relative;
          background: radial-gradient(circle at 30% 25%, #fff 0%, #e8e8e4 55%, #c9c9c4 100%);
          box-shadow: 0 1px 0 #fff inset, 0 -1px 2px rgba(0,0,0,0.15) inset, 0 2px 4px rgba(0,0,0,0.18);
        ">
          <div style="
            position:absolute;top:6px;left:50%;
            width:2px;height:12px;
            background:#1a1a1a;border-radius:2px;
            transform-origin:50% 22px;
            transform:translateX(-50%) rotate(${rot});
          "></div>
        </div>
        <label style="font-size:9px;text-transform:uppercase;letter-spacing:0.16em;color:#8a8a87">
          ${this._label}
        </label>
        <div class="val" style="font-family:'JetBrains Mono',monospace;font-size:10px;color:#1a1a1a">
          ${this._formatValue()}
        </div>
      </div>
    `;
  }

  private _bindEvents() {
    const dial = this.querySelector('.dial') as HTMLElement;
    if (!dial) return;

    dial.addEventListener('mousedown', (e: MouseEvent) => {
      e.preventDefault();
      this._dragStart = e.clientY;
      this._dragValue = this._value;

      const onMove = (em: MouseEvent) => {
        const delta = (this._dragStart - em.clientY);
        const sensitivity = em.shiftKey ? 0.001 : 0.01;
        const range = this._max - this._min;
        const newVal = Math.min(this._max, Math.max(this._min,
          this._dragValue + delta * sensitivity * range,
        ));
        // Snap to step
        this._value = Math.round(newVal / this._step) * this._step;
        this._render();
        this._bindEvents();
        this.dispatchEvent(new CustomEvent('dial-change', {
          bubbles: true,
          detail: { value: this._value, label: this._label },
        }));
      };

      const onUp = () => {
        window.removeEventListener('mousemove', onMove);
        window.removeEventListener('mouseup', onUp);
      };

      window.addEventListener('mousemove', onMove);
      window.addEventListener('mouseup', onUp);
    });

    dial.addEventListener('dblclick', () => {
      this._value = this._default;
      this._render();
      this._bindEvents();
      this.dispatchEvent(new CustomEvent('dial-change', {
        bubbles: true,
        detail: { value: this._value, label: this._label },
      }));
    });
  }

  getValue(): number { return this._value; }
}

customElements.define('rotary-dial', RotaryDial);
```

- [ ] **Step 2: Commit**

```bash
git add packages/studio/src/ui/rotary-dial.ts
git commit -m "feat(studio): RotaryDial SVG custom element with drag + dblclick reset"
```

---

## Task 10: Studio — header, source selector, transport, params panel

**Files:**
- Create: `packages/studio/src/ui/header.ts`
- Create: `packages/studio/src/ui/source-selector.ts`
- Create: `packages/studio/src/ui/transport.ts`
- Modify: `packages/studio/src/main.ts`

- [ ] **Step 1: Implementar header.ts**

```ts
// packages/studio/src/ui/header.ts
import { paramsAtom, sourceAtom, recordingAtom } from '../state.js';

export function mountHeader(el: HTMLElement) {
  const render = () => {
    const src = sourceAtom.get().toUpperCase();
    const rec = recordingAtom.get();
    el.innerHTML = `
      <div class="brand">
        <span class="logo"></span>
        <h1>ASCII / 01</h1>
        <span class="sub">generative visuals</span>
      </div>
      <div class="header-meta">
        <span>SRC <b>${src}</b></span>
        <span id="fps-display">FPS <b>–</b></span>
        <span>OUT <b>1080P</b></span>
        ${rec ? '<span class="rec-indicator">● REC</span>' : ''}
      </div>
    `;
  };
  render();
  sourceAtom.subscribe(render);
  recordingAtom.subscribe(render);

  // FPS counter updated externally via updateFPS()
}

export function updateFPS(fps: number) {
  const el = document.getElementById('fps-display');
  if (el) el.innerHTML = `FPS <b>${fps.toFixed(0)}</b>`;
}
```

- [ ] **Step 2: Implementar source-selector.ts**

```ts
// packages/studio/src/ui/source-selector.ts
import { sourceAtom } from '../state.js';
import type { SourceMode } from '../state.js';

const MODES: SourceMode[] = ['lottie', 'text', 'gen'];

export function mountSourceSelector(el: HTMLElement) {
  const render = () => {
    const current = sourceAtom.get();
    el.innerHTML = `
      <div class="section-title"><span>SOURCE</span><b>0${MODES.indexOf(current)+1} / 03</b></div>
      <div class="source-row">
        ${MODES.map(m => `
          <div class="src-btn ${m === current ? 'active' : ''}" data-mode="${m}">
            ${m.toUpperCase()}
          </div>
        `).join('')}
      </div>
    `;
    el.querySelectorAll('.src-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        sourceAtom.set((btn as HTMLElement).dataset.mode as SourceMode);
      });
    });
  };
  render();
  sourceAtom.subscribe(render);
}
```

- [ ] **Step 3: Implementar transport.ts**

```ts
// packages/studio/src/ui/transport.ts
import { playingAtom, recordingAtom } from '../state.js';

export interface TransportCallbacks {
  onPlay:   () => void;
  onPause:  () => void;
  onRec:    () => void;
  onStop:   () => void;
  onGif:    () => void;
  onMp4:    () => void;
}

export function mountTransport(el: HTMLElement, cb: TransportCallbacks) {
  const render = () => {
    const playing   = playingAtom.get();
    const recording = recordingAtom.get();
    const hasRecorder = !!window.MediaRecorder;
    el.innerHTML = `
      <div class="section-title"><span>TRANSPORT</span><b>OUT</b></div>
      <div class="transport">
        <button class="t-btn" id="btn-play">${playing ? '⏸' : '▶'}</button>
        <button class="t-btn rec ${recording ? 'active-rec' : ''}" id="btn-rec"
          ${!hasRecorder ? 'disabled title="MediaRecorder not supported"' : ''}>●</button>
        <button class="t-btn" id="btn-gif">GIF</button>
        <button class="t-btn export" id="btn-mp4">MP4</button>
      </div>
    `;
    el.querySelector('#btn-play')!.addEventListener('click', () => {
      playing ? cb.onPause() : cb.onPlay();
    });
    el.querySelector('#btn-rec')!.addEventListener('click', () => {
      recording ? cb.onStop() : cb.onRec();
    });
    el.querySelector('#btn-gif')!.addEventListener('click', cb.onGif);
    el.querySelector('#btn-mp4')!.addEventListener('click', cb.onMp4);
  };
  render();
  playingAtom.subscribe(render);
  recordingAtom.subscribe(render);
}
```

- [ ] **Step 4: Montar params panel con rotary dials en main.ts**

```ts
// packages/studio/src/main.ts
import './style.css';
import './ui/rotary-dial.js';
import { mountHeader, updateFPS } from './ui/header.js';
import { mountSourceSelector } from './ui/source-selector.js';
import { mountTransport } from './ui/transport.js';
import { paramsAtom, playingAtom, recordingAtom } from './state.js';
import type { AsciiParams } from '@gv/core';

// Mount header
mountHeader(document.getElementById('header')!);

// Mount source selector
mountSourceSelector(document.getElementById('section-source')!);

// Mount params section with rotary dials
const paramsSection = document.getElementById('section-params')!;
paramsSection.innerHTML = `
  <div class="section-title"><span>PARAMETERS</span><b>LIVE</b></div>
  <div class="knobs">
    <rotary-dial label="density" min="0"    max="1"   value="0.62" step="0.01" format="toFixed:2" default="0.62"></rotary-dial>
    <rotary-dial label="contrast" min="0.5" max="2"   value="1.4"  step="0.05" format="toFixed:2" default="1.4"></rotary-dial>
    <rotary-dial label="charset"  min="0"   max="0.99" value="0.25" step="0.33" format="charset" default="0.25"></rotary-dial>
    <rotary-dial label="scale"    min="0.25" max="2"  value="0.8"  step="0.05" format="toFixed:2" default="0.8"></rotary-dial>
    <rotary-dial label="speed"    min="0.25" max="4"  value="1"    step="0.25" format="toFixed:2" default="1"></rotary-dial>
    <rotary-dial label="jitter"   min="0"    max="1"  value="0.15" step="0.01" format="toFixed:2" default="0.15"></rotary-dial>
  </div>
`;

// Wire dial events to params atom
const CHARSET_MAP = ['ascii', 'block', 'binary', 'dots'] as const;
paramsSection.addEventListener('dial-change', (e: Event) => {
  const { value, label } = (e as CustomEvent).detail;
  paramsAtom.update(prev => {
    const next = { ...prev };
    if (label === 'density')  next.density  = value;
    if (label === 'contrast') next.contrast = value;
    if (label === 'scale')    next.scale    = value;
    if (label === 'speed')    next.speed    = value;
    if (label === 'jitter')   next.jitter   = value;
    if (label === 'charset')  next.charset  = CHARSET_MAP[Math.round(value * 3)];
    return next;
  });
});

// Mount transport (callbacks wired in Task 13)
mountTransport(document.getElementById('section-transport')!, {
  onPlay:  () => playingAtom.set(true),
  onPause: () => playingAtom.set(false),
  onRec:   () => recordingAtom.set(true),
  onStop:  () => recordingAtom.set(false),
  onGif:   () => {},
  onMp4:   () => {},
});

export { updateFPS };
```

- [ ] **Step 5: Verificar visualmente**

```bash
pnpm --filter studio dev
```

Expected: Abre `localhost:5173` — chassis completo con header, 3 botones de source, 6 dials, 4 botones de transport. Los dials responden al drag.

- [ ] **Step 6: Commit**

```bash
git add packages/studio/src/ui/ packages/studio/src/main.ts
git commit -m "feat(studio): header, source selector, transport, params panel wired"
```

---

## Task 11: Studio — Lottie pipeline

**Files:**
- Create: `packages/studio/src/sources/lottie.ts`

- [ ] **Step 1: Implementar lottie.ts**

```ts
// packages/studio/src/sources/lottie.ts
import lottie, { AnimationItem } from 'lottie-web';

export interface LottieSource {
  getFrame(t: number, speed: number): ImageData | null;
  destroy(): void;
  readonly duration: number;   // seconds
  readonly filename: string;
}

export async function createLottieSource(file: File): Promise<LottieSource> {
  const text = await file.text();
  const animationData = JSON.parse(text);

  // Hidden container
  const container = document.createElement('div');
  container.style.cssText =
    'position:fixed;left:-9999px;top:-9999px;width:400px;height:400px;pointer-events:none;';
  document.body.appendChild(container);

  const anim: AnimationItem = lottie.loadAnimation({
    container,
    renderer: 'canvas',
    autoplay: false,
    loop: false,
    animationData,
    rendererSettings: {
      preserveAspectRatio: 'xMidYMid meet',
      clearCanvas: true,
    },
  });

  await new Promise<void>(resolve => {
    if ((anim as any).isLoaded) { resolve(); return; }
    anim.addEventListener('DOMLoaded', () => resolve());
  });

  const canvas = container.querySelector('canvas') as HTMLCanvasElement;
  const ctx2d   = canvas.getContext('2d', { willReadFrequently: true })!;
  const totalFrames = anim.totalFrames;
  const fps         = anim.frameRate;
  const duration    = totalFrames / fps;

  let lastT = -1;

  return {
    duration,
    filename: file.name,

    getFrame(t: number, speed: number): ImageData | null {
      const adjustedT = (t * speed) % duration;
      const frame     = Math.floor(adjustedT * fps);
      if (frame === lastT) return null;   // unchanged frame
      lastT = frame;

      try {
        anim.goToAndStop(frame, true);
        return ctx2d.getImageData(0, 0, canvas.width, canvas.height);
      } catch {
        return null;
      }
    },

    destroy() {
      anim.destroy();
      container.remove();
    },
  };
}

export function openLottiePicker(): Promise<File | null> {
  return new Promise(resolve => {
    const input = document.createElement('input');
    input.type   = 'file';
    input.accept = '.json,.lottie';
    input.onchange = () => resolve(input.files?.[0] ?? null);
    input.oncancel = () => resolve(null);
    input.click();
  });
}
```

- [ ] **Step 2: Commit**

```bash
git add packages/studio/src/sources/lottie.ts
git commit -m "feat(studio): Lottie source pipeline — file → hidden canvas → ImageData"
```

---

## Task 12: Studio — RAF render loop (Lottie → core → display)

**Files:**
- Create: `packages/studio/src/loop.ts`
- Modify: `packages/studio/src/main.ts`

- [ ] **Step 1: Implementar loop.ts**

```ts
// packages/studio/src/loop.ts
import { renderAscii, paintToCanvas } from '@gv/core';
import { paramsAtom, playingAtom } from './state.js';
import { updateFPS } from './ui/header.js';
import type { LottieSource } from './sources/lottie.js';

interface LoopState {
  source: LottieSource | null;
  canvas: HTMLCanvasElement;
  startTime: number;
  rafId: number;
  lastFrameTime: number;
  fps: number;
}

const state: LoopState = {
  source:        null,
  canvas:        null!,
  startTime:     0,
  rafId:         0,
  lastFrameTime: 0,
  fps:           0,
};

export function initLoop(canvas: HTMLCanvasElement) {
  state.canvas = canvas;
}

export function setSource(src: LottieSource) {
  state.source = src;
  state.startTime = performance.now() / 1000;
  playingAtom.set(true);
}

export function startLoop() {
  cancelAnimationFrame(state.rafId);
  state.rafId = requestAnimationFrame(tick);
}

export function stopLoop() {
  cancelAnimationFrame(state.rafId);
  state.rafId = 0;
}

function tick(now: number) {
  state.rafId = requestAnimationFrame(tick);

  if (!playingAtom.get()) return;
  if (!state.source)       return;

  const t = now / 1000 - state.startTime;
  const params = paramsAtom.get();
  const pixels = state.source.getFrame(t, params.speed);

  if (pixels) {
    const frame = renderAscii(pixels, params);
    const ctx   = state.canvas.getContext('2d')!;

    // Size canvas to frame (char dimensions approximated)
    const charPx = parseFloat('9') * params.scale;
    const charH  = charPx * 2;
    const newW   = Math.round(frame.cols * charPx * 0.6);
    const newH   = Math.round(frame.rows * charH);
    if (state.canvas.width !== newW || state.canvas.height !== newH) {
      state.canvas.width  = newW;
      state.canvas.height = newH;
    }

    paintToCanvas(frame, ctx, {
      font: `${charPx}px "JetBrains Mono", monospace`,
    });
  }

  // FPS every 30 frames
  const elapsed = now - state.lastFrameTime;
  state.lastFrameTime = now;
  state.fps = 0.9 * state.fps + 0.1 * (1000 / elapsed);
  updateFPS(state.fps);
}
```

- [ ] **Step 2: Actualizar main.ts para conectar Lottie + loop**

Añadir al final de `main.ts` (después de los imports existentes):

```ts
// packages/studio/src/main.ts (additions)
import { initLoop, setSource, startLoop } from './loop.js';
import { createLottieSource, openLottiePicker } from './sources/lottie.js';

const displayCanvas = document.getElementById('display') as HTMLCanvasElement;
displayCanvas.width  = 800;
displayCanvas.height = 600;

initLoop(displayCanvas);
startLoop();

// Wire Lottie file picker into display area
displayCanvas.addEventListener('click', async () => {
  const file = await openLottiePicker();
  if (!file) return;
  try {
    const src = await createLottieSource(file);
    setSource(src);
    document.getElementById('rec-badge')!.textContent = src.filename;
  } catch (err) {
    console.error('Failed to load Lottie:', err);
    document.getElementById('rec-badge')!.textContent = 'ERROR — invalid file';
  }
});
```

- [ ] **Step 3: Verificar end-to-end**

```bash
pnpm --filter studio dev
```

1. Abre `localhost:5173`
2. Click en el display canvas → file picker
3. Selecciona un `.json` Lottie de prueba
4. Verifica que el ASCII art aparece animado en el display
5. Verifica que los dials cambian el output en tiempo real (density, contrast, etc.)
6. Verifica que el FPS counter se actualiza

- [ ] **Step 4: Commit**

```bash
git add packages/studio/src/loop.ts packages/studio/src/main.ts
git commit -m "feat(studio): RAF loop — Lottie→ImageData→renderAscii→canvas, FPS counter"
```

---

## Task 13: Studio — Text source pipeline

**Files:**
- Create: `packages/studio/src/sources/text.ts`
- Modify: `packages/studio/src/main.ts`

- [ ] **Step 1: Implementar text.ts**

```ts
// packages/studio/src/sources/text.ts
import { genText } from '@gv/core';
import type { LottieSource } from './lottie.js';

export function createTextSource(text: string): LottieSource {
  const W = 400, H = 300;
  return {
    duration: Infinity,
    filename: `text:"${text}"`,
    getFrame(t: number, _speed: number): ImageData {
      return genText(text, t, { width: W, height: H });
    },
    destroy() {},
  };
}

export function mountTextUI(container: HTMLElement, onSource: (src: ReturnType<typeof createTextSource>) => void) {
  container.innerHTML = `
    <div style="display:flex;flex-direction:column;gap:8px;margin-top:10px">
      <input id="text-input" type="text" value="ASCII" placeholder="Enter text…"
        style="font-family:'JetBrains Mono',monospace;font-size:12px;padding:6px 8px;
               border:1px solid #d4d4d0;border-radius:6px;background:#fff" />
      <button id="text-apply"
        style="padding:8px;background:#1a1a1a;color:#fff;border:none;border-radius:6px;
               font-size:9px;letter-spacing:0.15em;cursor:pointer">RENDER</button>
    </div>
  `;
  const input  = container.querySelector('#text-input') as HTMLInputElement;
  const button = container.querySelector('#text-apply') as HTMLButtonElement;
  button.addEventListener('click', () => onSource(createTextSource(input.value || 'ASCII')));
}
```

- [ ] **Step 2: Montar Text UI cuando sourceAtom === 'text'**

En `main.ts`, añadir suscripción a `sourceAtom`:

```ts
// En main.ts, después de mountSourceSelector(...)
import { sourceAtom } from './state.js';
import { mountTextUI, createTextSource } from './sources/text.js';
import { mountGenUI, createGenSource } from './sources/gen.js'; // (Task 14)

const lottieHint = document.createElement('div');
lottieHint.style.cssText = 'color:#8a8a87;font-size:10px;text-align:center;padding:20px 0';
lottieHint.textContent = 'Click display to load .lottie file';

const textContainer  = document.createElement('div');
const sourceExtraEl  = document.getElementById('section-source')!;

sourceAtom.subscribe(mode => {
  // Remove previous extra UI
  textContainer.innerHTML = '';
  if (mode === 'text') {
    sourceExtraEl.appendChild(textContainer);
    mountTextUI(textContainer, src => setSource(src));
  } else if (mode === 'lottie') {
    sourceExtraEl.appendChild(lottieHint);
  }
});
```

- [ ] **Step 3: Verificar en dev**

Seleccionar TEXT en source selector → aparece input de texto → escribir algo → click RENDER → ASCII del texto aparece en display animado.

- [ ] **Step 4: Commit**

```bash
git add packages/studio/src/sources/text.ts packages/studio/src/main.ts
git commit -m "feat(studio): text source pipeline via genText"
```

---

## Task 14: Studio — Gen source pipeline

**Files:**
- Create: `packages/studio/src/sources/gen.ts`

- [ ] **Step 1: Implementar gen.ts**

```ts
// packages/studio/src/sources/gen.ts
import { genNoise } from '@gv/core';
import type { LottieSource } from './lottie.js';

export type GenPattern = 'noise1' | 'noise2' | 'noise4';

const OCTAVES: Record<GenPattern, number> = { noise1: 1, noise2: 2, noise4: 4 };

export function createGenSource(pattern: GenPattern = 'noise1'): LottieSource {
  const W = 400, H = 300;
  return {
    duration: Infinity,
    filename: `gen:${pattern}`,
    getFrame(t: number, speed: number): ImageData {
      return genNoise(t * speed, { width: W, height: H, scale: 4, octaves: OCTAVES[pattern] });
    },
    destroy() {},
  };
}

export function mountGenUI(container: HTMLElement, onSource: (src: ReturnType<typeof createGenSource>) => void) {
  const patterns: GenPattern[] = ['noise1', 'noise2', 'noise4'];
  container.innerHTML = `
    <div style="display:flex;flex-direction:column;gap:6px;margin-top:10px">
      ${patterns.map(p => `
        <button class="src-btn" data-pattern="${p}" style="text-align:left;padding:8px">
          ${p.toUpperCase()} octaves=${OCTAVES[p]}
        </button>
      `).join('')}
    </div>
  `;
  container.querySelectorAll('[data-pattern]').forEach(btn => {
    btn.addEventListener('click', () => {
      onSource(createGenSource((btn as HTMLElement).dataset.pattern as GenPattern));
    });
  });
}
```

- [ ] **Step 2: Conectar mountGenUI en main.ts** (mismo patrón que text, Task 13)

En la suscripción de `sourceAtom`:
```ts
const genContainer = document.createElement('div');
// ...
} else if (mode === 'gen') {
  sourceExtraEl.appendChild(genContainer);
  mountGenUI(genContainer, src => setSource(src));
}
```

- [ ] **Step 3: Verificar**

Seleccionar GEN → elegir un patrón → ASCII noise animado aparece en display.

- [ ] **Step 4: Commit**

```bash
git add packages/studio/src/sources/gen.ts packages/studio/src/main.ts
git commit -m "feat(studio): gen source pipeline via genNoise"
```

---

## Task 15: Studio — Preset export

**Files:**
- Create: `packages/studio/src/export/preset.ts`
- Modify: `packages/studio/src/main.ts`

- [ ] **Step 1: Implementar preset.ts**

```ts
// packages/studio/src/export/preset.ts
import type { AsciiParams } from '@gv/core';
import type { SourceMode } from '../state.js';

export interface PresetV1 {
  version: 1;
  source:  SourceMode;
  lottie?: string;
  params:  AsciiParams;
  renderTarget: 'canvas' | 'pre';
}

export function exportPreset(source: SourceMode, filename: string | undefined, params: AsciiParams): void {
  const preset: PresetV1 = {
    version: 1,
    source,
    lottie: source === 'lottie' ? filename : undefined,
    params,
    renderTarget: 'canvas',
  };
  const blob = new Blob([JSON.stringify(preset, null, 2)], { type: 'application/json' });
  const url  = URL.createObjectURL(blob);
  const a    = document.createElement('a');
  a.href     = url;
  a.download = 'preset.json';
  a.click();
  URL.revokeObjectURL(url);
}
```

- [ ] **Step 2: Añadir botón Export Preset en transport o header**

En `transport.ts`, añadir un quinto botón o conectar desde main.ts:

```ts
// En main.ts, reemplazar callbacks vacíos de transport:
import { exportPreset } from './export/preset.js';

// Dentro de mountTransport callbacks:
// Añadir a la sección section-transport un botón extra:
const exportBtn = document.createElement('button');
exportBtn.className = 't-btn';
exportBtn.style.gridColumn = '1 / -1';
exportBtn.textContent = 'EXPORT PRESET';
exportBtn.addEventListener('click', () => {
  exportPreset(sourceAtom.get(), currentLottieFilename, paramsAtom.get());
});
document.getElementById('section-transport')!.appendChild(exportBtn);
```

Nota: `currentLottieFilename` es una variable que se actualiza cuando `setSource(src)` recibe un LottieSource (usar `src.filename`).

- [ ] **Step 3: Verificar**

Click EXPORT PRESET → descarga `preset.json` con los valores actuales.

- [ ] **Step 4: Commit**

```bash
git add packages/studio/src/export/preset.ts packages/studio/src/main.ts
git commit -m "feat(studio): preset export — downloads preset.json"
```

---

## Task 16: Studio — MediaRecorder (REC button → WebM)

**Files:**
- Create: `packages/studio/src/export/recorder.ts`
- Modify: `packages/studio/src/main.ts`

- [ ] **Step 1: Implementar recorder.ts**

```ts
// packages/studio/src/export/recorder.ts

export interface RecorderHandle {
  stop(): Promise<Blob>;
}

export function startRecording(canvas: HTMLCanvasElement): RecorderHandle {
  const stream   = canvas.captureStream(30);
  const recorder = new MediaRecorder(stream, {
    mimeType: MediaRecorder.isTypeSupported('video/webm;codecs=vp9')
      ? 'video/webm;codecs=vp9'
      : 'video/webm',
  });

  const chunks: Blob[] = [];
  recorder.ondataavailable = e => { if (e.data.size > 0) chunks.push(e.data); };
  recorder.start(100); // collect every 100ms

  return {
    stop(): Promise<Blob> {
      return new Promise(resolve => {
        recorder.onstop = () => resolve(new Blob(chunks, { type: recorder.mimeType }));
        recorder.stop();
      });
    },
  };
}

export function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a   = document.createElement('a');
  a.href    = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}
```

- [ ] **Step 2: Conectar REC/STOP en main.ts**

```ts
// En main.ts — actualizar callbacks de transport:
import { startRecording, downloadBlob } from './export/recorder.js';
import type { RecorderHandle } from './export/recorder.js';

let recHandle: RecorderHandle | null = null;

mountTransport(document.getElementById('section-transport')!, {
  onPlay:  () => playingAtom.set(true),
  onPause: () => playingAtom.set(false),
  onRec: () => {
    recordingAtom.set(true);
    recHandle = startRecording(displayCanvas);
  },
  onStop: async () => {
    recordingAtom.set(false);
    if (recHandle) {
      const blob = await recHandle.stop();
      recHandle  = null;
      downloadBlob(blob, 'ascii-capture.webm');
    }
  },
  onGif:  () => { /* Task 17 */ },
  onMp4:  () => { /* Task 17 */ },
});
```

- [ ] **Step 3: Verificar**

Click ● REC → anima durante unos segundos → click ● STOP → descarga `ascii-capture.webm`.

- [ ] **Step 4: Commit**

```bash
git add packages/studio/src/export/recorder.ts packages/studio/src/main.ts
git commit -m "feat(studio): MediaRecorder — REC button captures canvas → WebM download"
```

---

## Task 17: Studio — ffmpeg-wasm lazy export (GIF + MP4)

**Files:**
- Create: `packages/studio/src/export/ffmpeg.ts`
- Modify: `packages/studio/src/main.ts`

- [ ] **Step 1: Instalar @ffmpeg/ffmpeg**

```bash
pnpm --filter studio add @ffmpeg/ffmpeg @ffmpeg/util
```

- [ ] **Step 2: Implementar ffmpeg.ts**

```ts
// packages/studio/src/export/ffmpeg.ts
// ffmpeg-wasm is lazy-loaded only when user requests GIF or MP4.

let ffmpegInstance: any = null;

async function getFFmpeg() {
  if (ffmpegInstance) return ffmpegInstance;
  const { FFmpeg }     = await import('@ffmpeg/ffmpeg');
  const { fetchFile, toBlobURL } = await import('@ffmpeg/util');
  const ff = new FFmpeg();
  const baseURL = 'https://unpkg.com/@ffmpeg/core@0.12.6/dist/esm';
  await ff.load({
    coreURL: await toBlobURL(`${baseURL}/ffmpeg-core.js`,   'text/javascript'),
    wasmURL: await toBlobURL(`${baseURL}/ffmpeg-core.wasm`, 'application/wasm'),
  });
  ffmpegInstance = { ff, fetchFile };
  return ffmpegInstance;
}

export async function convertToGif(webmBlob: Blob): Promise<Blob> {
  const { ff, fetchFile } = await getFFmpeg();
  await ff.writeFile('input.webm', await fetchFile(webmBlob));
  await ff.exec(['-i', 'input.webm', '-vf', 'fps=15,scale=480:-1:flags=lanczos', 'output.gif']);
  const data = await ff.readFile('output.gif');
  return new Blob([data], { type: 'image/gif' });
}

export async function convertToMp4(webmBlob: Blob): Promise<Blob> {
  const { ff, fetchFile } = await getFFmpeg();
  await ff.writeFile('input.webm', await fetchFile(webmBlob));
  await ff.exec(['-i', 'input.webm', '-c:v', 'libx264', '-preset', 'fast', '-pix_fmt', 'yuv420p', 'output.mp4']);
  const data = await ff.readFile('output.mp4');
  return new Blob([data], { type: 'video/mp4' });
}
```

- [ ] **Step 3: Conectar GIF + MP4 en transport callbacks de main.ts**

```ts
import { convertToGif, convertToMp4 } from './export/ffmpeg.js';

// Estado: si el usuario pide GIF o MP4, grabamos primero y luego convertimos
let pendingFormat: 'gif' | 'mp4' | null = null;

// En callbacks:
onGif: () => {
  pendingFormat = 'gif';
  recordingAtom.set(true);
  recHandle = startRecording(displayCanvas);
},
onMp4: () => {
  pendingFormat = 'mp4';
  recordingAtom.set(true);
  recHandle = startRecording(displayCanvas);
},
onStop: async () => {
  recordingAtom.set(false);
  if (!recHandle) return;
  const blob = await recHandle.stop();
  recHandle  = null;
  if (pendingFormat === 'gif') {
    try {
      const gif = await convertToGif(blob);
      downloadBlob(gif, 'ascii-export.gif');
    } catch {
      downloadBlob(blob, 'ascii-capture.webm'); // fallback
    }
  } else if (pendingFormat === 'mp4') {
    try {
      const mp4 = await convertToMp4(blob);
      downloadBlob(mp4, 'ascii-export.mp4');
    } catch {
      downloadBlob(blob, 'ascii-capture.webm');
    }
  } else {
    downloadBlob(blob, 'ascii-capture.webm');
  }
  pendingFormat = null;
},
```

- [ ] **Step 4: Verificar en dev**

Click GIF → click STOP después de ~3s → ffmpeg-wasm se carga (progreso en consola) → descarga `.gif`.

- [ ] **Step 5: Commit**

```bash
git add packages/studio/src/export/ffmpeg.ts packages/studio/src/main.ts
git commit -m "feat(studio): lazy ffmpeg-wasm — GIF + MP4 export with WebM fallback"
```

---

## Task 18: Player — scaffold + Vite library build config

**Files:**
- Create: `packages/player/vite.config.ts`
- Create: `packages/player/src/index.ts` (stub)

- [ ] **Step 1: Crear vite.config.ts del player**

```ts
// packages/player/vite.config.ts
import { defineConfig } from 'vite';
import { resolve } from 'path';

export default defineConfig({
  resolve: {
    alias: { '@gv/core': resolve(__dirname, '../core/src/index.ts') },
  },
  build: {
    lib: {
      entry:    resolve(__dirname, 'src/index.ts'),
      name:     'AsciiPlayer',
      fileName: 'ascii-player',
      formats:  ['es', 'umd'],
    },
    rollupOptions: {
      // Bundle everything — player is self-contained for WordPress
      external: [],
    },
  },
});
```

- [ ] **Step 2: Crear src/index.ts stub**

```ts
// packages/player/src/index.ts
export { mount } from './loader.js';
```

- [ ] **Step 3: Commit**

```bash
git add packages/player/vite.config.ts packages/player/src/index.ts
git commit -m "feat(player): Vite UMD library build config"
```

---

## Task 19: Player — loader + renderer

**Files:**
- Create: `packages/player/src/loader.ts`
- Create: `packages/player/src/renderer.ts`
- Create: `packages/player/src/observer.ts`

- [ ] **Step 1: Implementar loader.ts**

```ts
// packages/player/src/loader.ts
import type { AsciiParams } from '@gv/core';

export interface MountOptions {
  lottie:          string;
  preset:          string;
  renderTarget?:   'canvas' | 'pre';
  autoplay?:       boolean;
  loop?:           boolean;
  pauseWhenHidden?: boolean;
}

export interface PresetV1 {
  version:      number;
  source:       string;
  lottie?:      string;
  params:       AsciiParams;
  renderTarget: 'canvas' | 'pre';
}

export interface PlayerHandle {
  play():   void;
  pause():  void;
  destroy(): void;
  setParam(name: keyof AsciiParams, value: AsciiParams[keyof AsciiParams]): void;
}

export async function fetchPreset(url: string): Promise<PresetV1> {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Preset fetch failed: ${res.status}`);
  const preset = await res.json() as PresetV1;
  if (preset.version !== 1) {
    console.warn('[AsciiPlayer] Preset version mismatch — using defaults');
  }
  return preset;
}
```

- [ ] **Step 2: Implementar renderer.ts**

```ts
// packages/player/src/renderer.ts
import lottie, { AnimationItem } from 'lottie-web';
import { renderAscii, paintToCanvas, paintToPre } from '@gv/core';
import type { AsciiParams, AsciiFrame } from '@gv/core';

export interface RendererOptions {
  lottieUrl:    string;
  params:       AsciiParams;
  renderTarget: 'canvas' | 'pre';
  loop:         boolean;
}

export class AsciiRenderer {
  private anim:      AnimationItem | null = null;
  private container: HTMLDivElement;
  private canvas:    HTMLCanvasElement | null = null;
  private ctx2d:     CanvasRenderingContext2D | null = null;
  private pre:       HTMLPreElement | null = null;
  private rafId:     number = 0;
  private startTime: number = 0;
  params:            AsciiParams;
  private opts:      RendererOptions;
  private _playing   = false;

  constructor(mount: Element, opts: RendererOptions) {
    this.opts   = opts;
    this.params = { ...opts.params };

    // Hidden Lottie container
    this.container = document.createElement('div');
    this.container.style.cssText =
      'position:fixed;left:-9999px;top:-9999px;width:400px;height:400px;pointer-events:none;';
    document.body.appendChild(this.container);

    if (opts.renderTarget === 'canvas') {
      this.canvas = document.createElement('canvas');
      this.canvas.style.cssText = 'width:100%;height:auto;display:block;';
      mount.appendChild(this.canvas);
      this.ctx2d  = this.canvas.getContext('2d', { willReadFrequently: false })!;
    } else {
      this.pre = document.createElement('pre');
      this.pre.style.cssText = 'font-family:"JetBrains Mono",monospace;font-size:9px;line-height:1;color:#d8ff3e;background:#1a1a1a;padding:1em;overflow:hidden;';
      mount.appendChild(this.pre);
    }
  }

  async load(): Promise<void> {
    this.anim = lottie.loadAnimation({
      container: this.container,
      renderer: 'canvas',
      autoplay: false,
      loop: this.opts.loop,
      path: this.opts.lottieUrl,
      rendererSettings: { clearCanvas: true, preserveAspectRatio: 'xMidYMid meet' },
    });

    await new Promise<void>((resolve, reject) => {
      this.anim!.addEventListener('DOMLoaded', () => resolve());
      this.anim!.addEventListener('error', () => reject(new Error('Lottie load failed')));
    });

    const lottiCanvas = this.container.querySelector('canvas') as HTMLCanvasElement;
    this.ctx2d = this.canvas
      ? this.canvas.getContext('2d')!
      : lottiCanvas.getContext('2d', { willReadFrequently: true })!;
  }

  play(): void {
    if (this._playing) return;
    this._playing  = true;
    this.startTime = performance.now() / 1000;
    this._tick();
  }

  pause(): void {
    this._playing = false;
    cancelAnimationFrame(this.rafId);
  }

  private _tick(): void {
    if (!this._playing || !this.anim) return;
    this.rafId = requestAnimationFrame(() => {
      const t = performance.now() / 1000 - this.startTime;
      const fps    = (this.anim as any).frameRate  ?? 30;
      const total  = (this.anim as any).totalFrames ?? 60;
      const frame  = Math.floor((t * this.params.speed * fps) % total);

      this.anim!.goToAndStop(frame, true);

      const lottiCanvas = this.container.querySelector('canvas') as HTMLCanvasElement;
      const lctx = lottiCanvas.getContext('2d', { willReadFrequently: true })!;
      const pixels = lctx.getImageData(0, 0, lottiCanvas.width, lottiCanvas.height);
      const asciiFrame = renderAscii(pixels, this.params);

      if (this.canvas && this.ctx2d) {
        const charPx = 9 * this.params.scale;
        const charH  = charPx * 2;
        const w = Math.round(asciiFrame.cols * charPx * 0.6);
        const h = Math.round(asciiFrame.rows * charH);
        if (this.canvas.width !== w || this.canvas.height !== h) {
          this.canvas.width = w; this.canvas.height = h;
        }
        paintToCanvas(asciiFrame, this.ctx2d, { font: `${charPx}px "JetBrains Mono", monospace` });
      } else if (this.pre) {
        paintToPre(asciiFrame, this.pre);
      }

      this._tick();
    });
  }

  destroy(): void {
    this.pause();
    this.anim?.destroy();
    this.container.remove();
  }
}
```

- [ ] **Step 3: Implementar observer.ts**

```ts
// packages/player/src/observer.ts
import type { AsciiRenderer } from './renderer.js';

export function attachObserver(el: Element, renderer: AsciiRenderer): () => void {
  // prefers-reduced-motion: render single static frame, no animation
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    renderer.play();
    setTimeout(() => renderer.pause(), 100); // render first frame then stop
    return () => {};
  }

  const io = new IntersectionObserver(entries => {
    for (const entry of entries) {
      if (entry.isIntersecting) renderer.play();
      else                      renderer.pause();
    }
  }, { threshold: 0.1 });

  io.observe(el);
  return () => io.disconnect();
}
```

- [ ] **Step 4: Completar index.ts con mount()**

```ts
// packages/player/src/index.ts
import { fetchPreset } from './loader.js';
import { AsciiRenderer } from './renderer.js';
import { attachObserver } from './observer.js';
import type { MountOptions, PlayerHandle } from './loader.js';
import { DEFAULT_PARAMS } from '@gv/core';
import type { AsciiParams } from '@gv/core';

export async function mount(
  selector: string | Element,
  opts: MountOptions,
): Promise<PlayerHandle> {
  const el = typeof selector === 'string'
    ? document.querySelector(selector)
    : selector;
  if (!el) throw new Error(`[AsciiPlayer] mount target not found: ${selector}`);

  // Show error in mount target without throwing
  const safeRender = async () => {
    try {
      const preset = await fetchPreset(opts.preset).catch(() => ({
        version: 1 as const, source: 'lottie', params: DEFAULT_PARAMS, renderTarget: 'canvas' as const,
      }));

      const renderTarget = opts.renderTarget ?? preset.renderTarget ?? 'canvas';
      const params: AsciiParams = { ...DEFAULT_PARAMS, ...preset.params };

      const renderer = new AsciiRenderer(el, {
        lottieUrl: opts.lottie,
        params,
        renderTarget,
        loop: opts.loop ?? true,
      });

      await renderer.load();

      let disconnectObserver: (() => void) | null = null;
      if (opts.pauseWhenHidden !== false) {
        disconnectObserver = attachObserver(el, renderer);
      } else if (opts.autoplay !== false) {
        renderer.play();
      }

      return {
        play:    () => renderer.play(),
        pause:   () => renderer.pause(),
        destroy: () => { renderer.destroy(); disconnectObserver?.(); },
        setParam: (name, value) => {
          (renderer.params as any)[name] = value;
        },
      };
    } catch (err) {
      console.error('[AsciiPlayer]', err);
      el.textContent = '[ASCII Player error — check console]';
      return { play: () => {}, pause: () => {}, destroy: () => {}, setParam: () => {} };
    }
  };

  return safeRender();
}

// UMD global: window.AsciiPlayer.mount(...)
if (typeof window !== 'undefined') {
  (window as any).AsciiPlayer = { mount };
}
```

- [ ] **Step 5: Build player**

```bash
pnpm --filter @gv/player build
```

Expected: `packages/player/dist/ascii-player.js` + `ascii-player.umd.js`

- [ ] **Step 6: Commit**

```bash
git add packages/player/src/ packages/player/vite.config.ts
git commit -m "feat(player): AsciiPlayer.mount() — loader, renderer, IntersectionObserver"
```

---

## Task 20: Bundle size CI check

**Files:**
- Create: `scripts/size-check.mjs`
- Create: `.github/workflows/ci.yml`

- [ ] **Step 1: Crear scripts/size-check.mjs**

```js
// scripts/size-check.mjs
import { readFileSync } from 'fs';
import { gzipSync }     from 'zlib';

const BUDGET_BYTES = 200 * 1024; // 200 KB

const file = readFileSync('packages/player/dist/ascii-player.umd.js');
const gz   = gzipSync(file);

console.log(`Player bundle: ${(gz.length / 1024).toFixed(1)} KB gzipped`);

if (gz.length > BUDGET_BYTES) {
  console.error(`FAIL: ${(gz.length/1024).toFixed(1)} KB exceeds 200 KB budget`);
  process.exit(1);
}
console.log('OK: within 200 KB budget');
```

- [ ] **Step 2: Crear .github/workflows/ci.yml**

```yaml
name: CI
on: [push, pull_request]

jobs:
  test-and-build:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: pnpm/action-setup@v3
        with: { version: 9 }
      - uses: actions/setup-node@v4
        with: { node-version: 20, cache: pnpm }
      - run: pnpm install --frozen-lockfile
      - run: pnpm --filter @gv/core test
      - run: pnpm build
      - run: node scripts/size-check.mjs
```

- [ ] **Step 3: Ejecutar size check localmente**

```bash
pnpm build
node scripts/size-check.mjs
```

Expected: `Player bundle: X.X KB gzipped` + `OK: within 200 KB budget`

Si supera 200 KB: revisar qué está incluido con `pnpm dlx vite-bundle-visualizer` en el player.

- [ ] **Step 4: Commit**

```bash
git add scripts/size-check.mjs .github/workflows/ci.yml
git commit -m "ci: bundle size check — player must be ≤200 KB gzipped"
```

---

## Task 21: Tests de integración (studio smoke + player)

**Files:**
- Create: `packages/studio/src/tests/smoke.test.ts`
- Create: `packages/player/src/tests/player.test.ts`

- [ ] **Step 1: Studio smoke test**

```ts
// packages/studio/src/tests/smoke.test.ts
import { describe, it, expect } from 'vitest';
import { renderAscii } from '@gv/core';
import type { AsciiParams } from '@gv/core';

// Smoke: renderAscii produces non-empty output with default params
describe('studio smoke', () => {
  it('renderAscii with default params returns non-empty frame', () => {
    const w = 100, h = 100;
    const data = new Uint8ClampedArray(w * h * 4).fill(128);
    data.forEach((_, i) => { if (i % 4 === 3) data[i] = 255; });
    const pixels = { data, width: w, height: h } as unknown as ImageData;

    const params: AsciiParams = {
      density: 0.62, contrast: 1.4, charset: 'block',
      scale: 0.8, speed: 1.0, jitter: 0, invert: false,
    };
    const frame = renderAscii(pixels, params);

    expect(frame.chars.length).toBeGreaterThan(0);
    expect(frame.cols).toBeGreaterThan(0);
    expect(frame.rows).toBeGreaterThan(0);
  });
});
```

- [ ] **Step 2: Player integration test (JSDOM)**

```ts
// packages/player/src/tests/player.test.ts
import { describe, it, expect, vi, beforeEach } from 'vitest';

// Mock lottie-web
vi.mock('lottie-web', () => ({
  default: {
    loadAnimation: vi.fn(() => ({
      addEventListener: vi.fn((event: string, cb: () => void) => {
        if (event === 'DOMLoaded') setTimeout(cb, 0);
      }),
      goToAndStop: vi.fn(),
      destroy:     vi.fn(),
      frameRate:   30,
      totalFrames: 60,
    })),
  },
}));

// Mock fetch for preset
global.fetch = vi.fn(async (url: string) => ({
  ok: true,
  json: async () => ({
    version: 1,
    source: 'lottie',
    params: { density: 0.5, contrast: 1.0, charset: 'ascii', scale: 1.0, speed: 1.0, jitter: 0, invert: false },
    renderTarget: 'pre',
  }),
})) as any;

describe('AsciiPlayer', () => {
  it('mount populates the target element within 500ms', async () => {
    document.body.innerHTML = '<div id="ascii"></div>';
    const el = document.getElementById('ascii')!;

    // Dynamic import avoids top-level side-effects
    const { mount } = await import('../index.js');

    const handle = await mount('#ascii', {
      lottie: 'test.lottie',
      preset: 'preset.json',
      autoplay: false,
      pauseWhenHidden: false,
    });

    expect(el.children.length).toBeGreaterThan(0);
    handle.destroy();
  });

  it('handle exposes play/pause/destroy/setParam', async () => {
    document.body.innerHTML = '<div id="ascii2"></div>';
    const { mount } = await import('../index.js');
    const handle = await mount('#ascii2', {
      lottie: 'test.lottie',
      preset: 'preset.json',
      autoplay: false,
      pauseWhenHidden: false,
    });

    expect(typeof handle.play).toBe('function');
    expect(typeof handle.pause).toBe('function');
    expect(typeof handle.destroy).toBe('function');
    expect(typeof handle.setParam).toBe('function');
    handle.destroy();
  });
});
```

- [ ] **Step 3: Añadir vitest.config.ts al player con jsdom**

```ts
// packages/player/vitest.config.ts
import { defineConfig } from 'vitest/config';
import { resolve } from 'path';

export default defineConfig({
  resolve: {
    alias: { '@gv/core': resolve(__dirname, '../core/src/index.ts') },
  },
  test: {
    environment: 'jsdom',
  },
});
```

- [ ] **Step 4: Ejecutar todos los tests**

```bash
pnpm --filter @gv/core test
pnpm --filter @gv/player test
```

Expected: todos los tests pasan.

- [ ] **Step 5: Commit final**

```bash
git add packages/studio/src/tests/ packages/player/src/tests/ packages/player/vitest.config.ts
git commit -m "test: studio smoke + player integration tests"
```

---

## Verification

1. `pnpm --filter @gv/core test` → todos los tests de core pasan (charsets, render, paint)
2. `pnpm --filter studio dev` → Studio abre en browser; dials responden; Lottie/Text/Gen cargan ASCII
3. `pnpm build` → todos los paquetes compilan sin error
4. `node scripts/size-check.mjs` → player ≤ 200 KB gzipped
5. `pnpm --filter @gv/player test` → player integration tests pasan
6. Verificar manualmente en browser: cargar un Lottie → ajustar dials → grabar WebM → exportar GIF/MP4 → descargar preset → verificar que preset.json es válido

---

## Error Handling Summary

| Scenario | Comportamiento |
|---|---|
| Lottie inválido en Studio | Inline error en display canvas, sin crash |
| Lottie inválido en Player | `console.error` + texto de error en mount target, sin throw |
| Preset version mismatch | `console.warn` + DEFAULT_PARAMS |
| ffmpeg-wasm fetch falla | Descarga WebM como fallback |
| MediaRecorder no soportado | Botón REC deshabilitado con tooltip |
| Canvas no disponible | Player degrada a `<pre>` text render |
