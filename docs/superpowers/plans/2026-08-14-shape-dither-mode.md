# Shape Dither Render Mode Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add a SHAPES render mode to Studio — an alternative to the existing ASCII-character render mode that maps per-cell brightness to a colored SVG shape from a 7-slot tone palette, matching the control set of the reference project (mgmaik/svg-dither-filter).

**Architecture:** `packages/core` gains a shared cell-luminance sampler (extracted from the existing `renderAscii`), a new `renderShapes`/`paintShapesToCanvas` pipeline parallel to `renderAscii`/`paintToCanvas`, and SVG recolor/rasterize utilities. `packages/studio` gains a `renderModeAtom` that is orthogonal to the existing `sourceAtom`, a mode-aware PARAMETERS panel, a new SHAPES slot-upload panel, and a `loop.ts` branch that calls the shapes pipeline instead of the ASCII one when active. The Player package is untouched — this mode is Studio-only.

**Tech Stack:** TypeScript, Vite, vitest, Canvas 2D. No new dependencies (SVG recoloring is done with string replacement, not an SVG library, to keep `@gv/core` zero-dependency).

## Global Constraints

- `@gv/core` stays zero-dependency, pure TS (per `CLAUDE.md`).
- Core's vitest environment is `node` (no DOM) — `recolorSvg` must not use `DOMParser`; `rasterizeSvg` uses browser APIs (`Blob`, `URL.createObjectURL`, `Image`) and is exercised manually in the browser, not unit-tested.
- ASCII render mode stays monochrome (no change to `renderAscii`/`paintToCanvas` behavior — the extraction of shared sampling logic must be a pure refactor verified by the existing `render.test.ts` suite passing unchanged).
- SHAPES render mode is Studio-only in this plan — no Player changes.
- `ShapeParams` defaults: `{ cellSize: 16, toneCount: 7, shapeMode: 'per-tone', singleShapeIndex: 0, scaleMin: 0.3, scaleMax: 1.0, rotation: 0, randomRotation: false, invert: false }`.
- Empty shape slots fall back to a built-in circle at paint time.

---

### Task 1: Extract shared cell-luminance sampling in core (pure refactor)

**Files:**
- Create: `packages/core/src/sample.ts`
- Modify: `packages/core/src/render.ts`
- Test: `packages/core/src/tests/render.test.ts` (existing — must stay green, unmodified assertions)

**Interfaces:**
- Consumes: nothing from other tasks.
- Produces: `sampleLuminanceGrid(pixels: ImageData, cellPx: number, cellH: number, contrast: number, invert: boolean, jitter: number): { cols: number; rows: number; luminances: Float32Array }`, used by Task 2's `renderShapes` and internally by `renderAscii`. `luminances` is row-major, length `cols * rows`, each value in `0..255`.

- [ ] **Step 1: Run the existing render tests to confirm a green baseline**

Run: `pnpm --filter core test`
Expected: PASS (6 tests in `render.test.ts`, plus the other core test files).

- [ ] **Step 2: Create `packages/core/src/sample.ts`**

```ts
function clamp(v: number, min: number, max: number): number {
  return v < min ? min : v > max ? max : v;
}

export interface LuminanceGrid {
  cols: number;
  rows: number;
  luminances: Float32Array; // row-major, length cols*rows, each 0..255
}

export function sampleLuminanceGrid(
  pixels: ImageData,
  cellPx: number,
  cellH: number,
  contrast: number,
  invert: boolean,
  jitter: number,
): LuminanceGrid {
  const cols = Math.max(1, Math.floor(pixels.width  / cellPx));
  const rows = Math.max(1, Math.floor(pixels.height / cellH));
  const luminances = new Float32Array(cols * rows);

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

      luminances[row * cols + col] = lum;
    }
  }

  return { cols, rows, luminances };
}
```

- [ ] **Step 3: Refactor `packages/core/src/render.ts` to use the extracted helper**

Replace the full file contents with:

```ts
import { getCharset } from './charsets.js';
import { sampleLuminanceGrid } from './sample.js';
import type { AsciiParams, AsciiFrame } from './types.js';

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

export function renderAscii(pixels: ImageData, params: AsciiParams): AsciiFrame {
  const { density, contrast, charset, customChars, jitter, invert } = params;

  const cellPx = Math.max(1, Math.round(lerp(20, 2, density)));
  const cellH  = Math.max(1, Math.round(cellPx * (params.lineHeight ?? 2)));

  const { cols, rows, luminances } = sampleLuminanceGrid(pixels, cellPx, cellH, contrast, invert, jitter);

  const chars   = getCharset(charset, customChars);
  const lastIdx = chars.length - 1;

  let result = '';
  for (let i = 0; i < luminances.length; i++) {
    const idx = Math.round((luminances[i] / 255) * lastIdx);
    result += chars[idx];
  }

  return { cols, rows, chars: result };
}
```

- [ ] **Step 4: Run the render tests again to confirm the refactor is behavior-preserving**

Run: `pnpm --filter core test`
Expected: PASS, same 6 `render.test.ts` assertions as Step 1, unchanged.

- [ ] **Step 5: Commit**

```bash
git add packages/core/src/sample.ts packages/core/src/render.ts
git commit -m "refactor(core): extract sampleLuminanceGrid from renderAscii"
```

---

### Task 2: `ShapeParams`/`ShapeFrame` types and `renderShapes`

**Files:**
- Modify: `packages/core/src/types.ts`
- Create: `packages/core/src/shapes.ts`
- Test: `packages/core/src/tests/shapes.test.ts`

**Interfaces:**
- Consumes: `sampleLuminanceGrid` from Task 1 (`packages/core/src/sample.ts`).
- Produces: `ShapeParams`, `ShapeSlot`, `ShapeCell`, `ShapeFrame` types and `DEFAULT_SHAPE_PARAMS` constant (in `types.ts`); `renderShapes(pixels: ImageData, params: ShapeParams): ShapeFrame` (in `shapes.ts`). Task 4 (`paintShapesToCanvas`) consumes `ShapeFrame`/`ShapeSlot`; Task 5+ (Studio) consumes all of these plus `DEFAULT_SHAPE_PARAMS`.

- [ ] **Step 1: Write the failing tests**

Create `packages/core/src/tests/shapes.test.ts`:

```ts
import { describe, it, expect } from 'vitest';
import { renderShapes } from '../shapes.js';
import type { ShapeParams } from '../types.js';

function makeImageData(w: number, h: number, lum: number): ImageData {
  const data = new Uint8ClampedArray(w * h * 4);
  for (let i = 0; i < data.length; i += 4) {
    data[i] = lum; data[i+1] = lum; data[i+2] = lum; data[i+3] = 255;
  }
  return { data, width: w, height: h } as unknown as ImageData;
}

const baseParams: ShapeParams = {
  cellSize: 10, toneCount: 7, shapeMode: 'per-tone', singleShapeIndex: 0,
  scaleMin: 0.3, scaleMax: 1.0, rotation: 0, randomRotation: false, invert: false,
};

describe('renderShapes', () => {
  it('computes cols/rows from cellSize', () => {
    const pixels = makeImageData(100, 80, 128);
    const frame = renderShapes(pixels, baseParams);
    expect(frame.cols).toBe(10); // floor(100/10)
    expect(frame.rows).toBe(8);  // floor(80/10)
    expect(frame.cells.length).toBe(frame.cols * frame.rows);
  });

  it('darker cells get a lower toneIndex than brighter cells', () => {
    const w = 20, h = 10;
    const data = new Uint8ClampedArray(w * h * 4);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const lum = x < w / 2 ? 0 : 255;
        const i = (y * w + x) * 4;
        data[i] = lum; data[i+1] = lum; data[i+2] = lum; data[i+3] = 255;
      }
    }
    const pixels = { data, width: w, height: h } as unknown as ImageData;
    const frame = renderShapes(pixels, { ...baseParams, cellSize: 5 });
    const darkCell   = frame.cells[0];
    const brightCell = frame.cells[frame.cols - 1];
    expect(darkCell.toneIndex).toBeLessThan(brightCell.toneIndex);
  });

  it('invert flips the tone bucket direction', () => {
    const pixels = makeImageData(10, 10, 255); // all bright
    const normal   = renderShapes(pixels, { ...baseParams, cellSize: 10 });
    const inverted = renderShapes(pixels, { ...baseParams, cellSize: 10, invert: true });
    expect(normal.cells[0].toneIndex).toBeGreaterThan(inverted.cells[0].toneIndex);
  });

  it('scale values fall within [scaleMin, scaleMax]', () => {
    const pixels = makeImageData(30, 30, 128);
    const frame = renderShapes(pixels, { ...baseParams, cellSize: 10, scaleMin: 0.2, scaleMax: 0.9 });
    for (const cell of frame.cells) {
      expect(cell.scale).toBeGreaterThanOrEqual(0.2);
      expect(cell.scale).toBeLessThanOrEqual(0.9);
    }
  });

  it('shapeMode "single" uses singleShapeIndex for every cell', () => {
    const w = 20, h = 10;
    const data = new Uint8ClampedArray(w * h * 4);
    for (let i = 0; i < data.length; i += 4) {
      const v = (i / 4) % 256;
      data[i] = v; data[i+1] = v; data[i+2] = v; data[i+3] = 255;
    }
    const pixels = { data, width: w, height: h } as unknown as ImageData;
    const frame = renderShapes(pixels, { ...baseParams, cellSize: 5, shapeMode: 'single', singleShapeIndex: 3 });
    expect(frame.cells.every(c => c.toneIndex === 3)).toBe(true);
  });

  it('randomRotation=false keeps rotationDeg equal to params.rotation for every cell', () => {
    const pixels = makeImageData(20, 20, 128);
    const frame = renderShapes(pixels, { ...baseParams, cellSize: 10, rotation: 90 });
    expect(frame.cells.every(c => c.rotationDeg === 90)).toBe(true);
  });
});
```

- [ ] **Step 2: Run the tests to verify they fail**

Run: `pnpm --filter core test`
Expected: FAIL — `Cannot find module '../shapes.js'` (and `ShapeParams` not exported from `types.js`).

- [ ] **Step 3: Add the shape types to `packages/core/src/types.ts`**

Append to the end of the file (after `DEFAULT_PARAMS`):

```ts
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
```

- [ ] **Step 4: Create `packages/core/src/shapes.ts`**

```ts
import { sampleLuminanceGrid } from './sample.js';
import type { ShapeParams, ShapeFrame, ShapeCell } from './types.js';

function clamp(v: number, min: number, max: number): number {
  return v < min ? min : v > max ? max : v;
}

export function renderShapes(pixels: ImageData, params: ShapeParams): ShapeFrame {
  const {
    cellSize, toneCount, shapeMode, singleShapeIndex,
    scaleMin, scaleMax, rotation, randomRotation, invert,
  } = params;

  const { cols, rows, luminances } = sampleLuminanceGrid(
    pixels, cellSize, cellSize, /* contrast */ 1.0, invert, /* jitter */ 0,
  );

  const lastToneIdx = Math.max(0, toneCount - 1);
  const cells: ShapeCell[] = new Array(luminances.length);

  for (let i = 0; i < luminances.length; i++) {
    const norm = luminances[i] / 255; // 0..1
    const toneIndex = shapeMode === 'single'
      ? clamp(singleShapeIndex, 0, lastToneIdx)
      : clamp(Math.round(norm * lastToneIdx), 0, lastToneIdx);
    const scale = scaleMin + (scaleMax - scaleMin) * norm;
    const rotationDeg = randomRotation
      ? rotation + Math.floor(Math.random() * 4) * 90
      : rotation;
    cells[i] = { toneIndex, scale, rotationDeg };
  }

  return { cols, rows, cells };
}
```

- [ ] **Step 5: Run the tests to verify they pass**

Run: `pnpm --filter core test`
Expected: PASS — all 6 new `shapes.test.ts` tests, plus every pre-existing core test still green.

- [ ] **Step 6: Commit**

```bash
git add packages/core/src/types.ts packages/core/src/shapes.ts packages/core/src/tests/shapes.test.ts
git commit -m "feat(core): add ShapeParams types and renderShapes"
```

---

### Task 3: SVG recolor utility

**Files:**
- Create: `packages/core/src/svg-raster.ts`
- Test: `packages/core/src/tests/svg-raster.test.ts`

**Interfaces:**
- Consumes: nothing from other tasks.
- Produces: `recolorSvg(svgMarkup: string, color: string): string` and `rasterizeSvg(svgMarkup: string): Promise<HTMLImageElement>`. Studio's shape-slots panel (Task 7) consumes both; `recolorSvg` is unit-tested here, `rasterizeSvg` is not (needs a real browser — no DOM in core's `node` test environment).

- [ ] **Step 1: Write the failing tests**

Create `packages/core/src/tests/svg-raster.test.ts`:

```ts
import { describe, it, expect } from 'vitest';
import { recolorSvg } from '../svg-raster.js';

describe('recolorSvg', () => {
  it('replaces an existing fill colour', () => {
    const input  = '<svg xmlns="http://www.w3.org/2000/svg"><circle fill="red" r="5"/></svg>';
    const output = recolorSvg(input, '#00ff00');
    expect(output).toContain('fill="#00ff00"');
    expect(output).not.toContain('fill="red"');
  });

  it('leaves fill="none" shapes untouched (stroke-only caveat)', () => {
    const input  = '<svg xmlns="http://www.w3.org/2000/svg"><path stroke="blue" fill="none" d="M0 0 L10 10"/></svg>';
    const output = recolorSvg(input, '#00ff00');
    expect(output).toContain('fill="none"');
    expect(output).toContain('stroke="blue"');
  });

  it('adds a fill attribute to a bare svg root with no existing fill', () => {
    const input  = '<svg xmlns="http://www.w3.org/2000/svg"><circle r="5"/></svg>';
    const output = recolorSvg(input, '#123456');
    expect(output).toMatch(/<svg[^>]*\sfill="#123456"/);
  });

  it('recolors multiple shape elements in one document', () => {
    const input  = '<svg xmlns="http://www.w3.org/2000/svg"><circle fill="red" r="5"/><rect fill="blue" width="4" height="4"/></svg>';
    const output = recolorSvg(input, '#ffffff');
    expect((output.match(/fill="#ffffff"/g) ?? []).length).toBeGreaterThanOrEqual(2);
  });
});
```

- [ ] **Step 2: Run the tests to verify they fail**

Run: `pnpm --filter core test`
Expected: FAIL — `Cannot find module '../svg-raster.js'`.

- [ ] **Step 3: Create `packages/core/src/svg-raster.ts`**

```ts
export function recolorSvg(svgMarkup: string, color: string): string {
  // Override every existing fill="..." attribute except an explicit "none"
  // (SVGs that rely on fill="none" for a stroke-only look keep that look).
  let out = svgMarkup.replace(/fill="(?!none")[^"]*"/g, `fill="${color}"`);

  // If the root <svg> tag has no fill attribute at all, add one so any
  // shape relying on fill inheritance also picks up the color.
  if (!/<svg[^>]*\sfill=/.test(out)) {
    out = out.replace(/<svg([^>]*)>/, `<svg$1 fill="${color}">`);
  }

  return out;
}

export function rasterizeSvg(svgMarkup: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const blob = new Blob([svgMarkup], { type: 'image/svg+xml' });
    const url  = URL.createObjectURL(blob);
    const img  = new Image();
    img.onload  = () => { URL.revokeObjectURL(url); resolve(img); };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('Failed to rasterize SVG')); };
    img.src = url;
  });
}
```

- [ ] **Step 4: Run the tests to verify they pass**

Run: `pnpm --filter core test`
Expected: PASS — all 4 new `svg-raster.test.ts` tests. (`rasterizeSvg` is not called by any test — `Blob`/`Image`/`URL` are browser globals unavailable in the `node` test environment; this is expected per Global Constraints, not a gap to fix here.)

- [ ] **Step 5: Commit**

```bash
git add packages/core/src/svg-raster.ts packages/core/src/tests/svg-raster.test.ts
git commit -m "feat(core): add recolorSvg and rasterizeSvg utilities"
```

---

### Task 4: `paintShapesToCanvas` and core exports

**Files:**
- Modify: `packages/core/src/paint.ts`
- Modify: `packages/core/src/index.ts`
- Test: `packages/core/src/tests/paint.test.ts` (existing — new `describe` block added)

**Interfaces:**
- Consumes: `ShapeFrame`, `ShapeSlot` from Task 2 (`types.ts`).
- Produces: `paintShapesToCanvas(frame: ShapeFrame, ctx: CanvasRenderingContext2D, slots: ShapeSlot[], images: (HTMLImageElement | null)[], opts: { cellPx: number; cellH: number; bg: string }): void`, exported from `@gv/core`. Studio's `loop.ts` (Task 6) consumes it. `index.ts` also re-exports every symbol added in Tasks 2–3 (`ShapeParams`, `ShapeSlot`, `ShapeCell`, `ShapeFrame`, `DEFAULT_SHAPE_PARAMS`, `renderShapes`, `recolorSvg`, `rasterizeSvg`) so Studio can import everything from `@gv/core`.

- [ ] **Step 1: Write the failing test**

Append to `packages/core/src/tests/paint.test.ts` (add this `describe` block after the existing `paintToCanvas` block, and add `ShapeFrame`/`ShapeSlot` to the type-only import at the top):

```ts
import type { AsciiFrame, ShapeFrame, ShapeSlot } from '../types.js';
```

(replacing the existing `import type { AsciiFrame } from '../types.js';` line)

```ts
import { paintShapesToCanvas } from '../paint.js';
```

(added to the existing `import { paintToPre, paintToCanvas } from '../paint.js';` line, making it `import { paintToPre, paintToCanvas, paintShapesToCanvas } from '../paint.js';`)

```ts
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
```

- [ ] **Step 2: Run the tests to verify they fail**

Run: `pnpm --filter core test`
Expected: FAIL — `paintShapesToCanvas` is not exported from `../paint.js`.

- [ ] **Step 3: Add `paintShapesToCanvas` to `packages/core/src/paint.ts`**

Add this import at the top (alongside the existing `AsciiFrame, PaintOpts` import, making it a combined type import):

```ts
import type { AsciiFrame, PaintOpts, ShapeFrame, ShapeSlot } from './types.js';
```

Append to the end of the file:

```ts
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
```

- [ ] **Step 4: Run the tests to verify they pass**

Run: `pnpm --filter core test`
Expected: PASS — all 4 new `paintShapesToCanvas` tests, plus every pre-existing `paint.test.ts` test still green.

- [ ] **Step 5: Update `packages/core/src/index.ts` to export everything new**

Replace the full file contents with:

```ts
export type { AsciiParams, AsciiFrame, PaintOpts, NoiseParams, TextGenParams, Charset } from './types.js';
export type { ShapeParams, ShapeSlot, ShapeCell, ShapeFrame } from './types.js';
export { DEFAULT_PARAMS, DEFAULT_SHAPE_PARAMS, FONT_FAMILIES } from './types.js';
export { CHARSETS, getCharset } from './charsets.js';
export { renderAscii } from './render.js';
export { renderShapes } from './shapes.js';
export { paintToCanvas, paintToPre, paintShapesToCanvas } from './paint.js';
export { recolorSvg, rasterizeSvg } from './svg-raster.js';
export { genNoise } from './gen-noise.js';
export { genText } from './gen-text.js';
```

- [ ] **Step 6: Build core to confirm the public API compiles and declaration files generate cleanly**

Run: `pnpm --filter core build`
Expected: succeeds; `packages/core/dist/core.js` and `packages/core/dist/core.d.ts`-equivalent declaration output include the new exports (no TypeScript errors).

- [ ] **Step 7: Commit**

```bash
git add packages/core/src/paint.ts packages/core/src/index.ts packages/core/src/tests/paint.test.ts
git commit -m "feat(core): add paintShapesToCanvas and export the shapes API"
```

---

### Task 5: Studio state, render-mode toggle, and mode-aware PARAMETERS panel

**Files:**
- Modify: `packages/studio/src/state.ts`
- Modify: `packages/studio/index.html`
- Create: `packages/studio/src/ui/render-mode-toggle.ts`
- Modify: `packages/studio/src/main.ts`

**Interfaces:**
- Consumes: `ShapeParams`, `DEFAULT_SHAPE_PARAMS`, `ShapeSlot` from `@gv/core` (Tasks 2–4).
- Produces: `renderModeAtom: Atom<RenderMode>`, `shapeParamsAtom: Atom<ShapeParams>`, `shapeSlotsAtom: Atom<ShapeSlot[]>` (in `state.ts`) — consumed by Task 6 (`loop.ts`) and Task 7 (`shape-slots.ts`). `RenderMode = 'ascii' | 'shapes'`.

- [ ] **Step 1: Add render-mode and shape state to `packages/studio/src/state.ts`**

Replace the existing two-line `@gv/core` import at the top of the file:

```ts
import { DEFAULT_PARAMS } from '@gv/core';
import type { AsciiParams } from '@gv/core';
```

with:

```ts
import { DEFAULT_PARAMS, DEFAULT_SHAPE_PARAMS } from '@gv/core';
import type { AsciiParams, ShapeParams, ShapeSlot } from '@gv/core';
```

Append near the bottom, after the existing atom declarations:

```ts
export type RenderMode = 'ascii' | 'shapes';

export const renderModeAtom  = new Atom<RenderMode>('ascii');
export const shapeParamsAtom = new Atom<ShapeParams>({ ...DEFAULT_SHAPE_PARAMS });
export const shapeSlotsAtom  = new Atom<ShapeSlot[]>(
  Array.from({ length: 7 }, () => ({ svg: '', color: '#d8ff3e' })),
);
```

- [ ] **Step 2: Add a RENDER MODE section and a SHAPES section to `packages/studio/index.html`**

Change:
```html
    <aside class="panel">
      <section class="section" id="section-source"></section>
      <section class="section" id="section-params"></section>
      <section class="section" id="section-transport"></section>
    </aside>
```
to:
```html
    <aside class="panel">
      <section class="section" id="section-source"></section>
      <section class="section" id="section-render-mode"></section>
      <section class="section" id="section-params"></section>
      <section class="section" id="section-shapes"></section>
      <section class="section" id="section-transport"></section>
    </aside>
```

- [ ] **Step 3: Create `packages/studio/src/ui/render-mode-toggle.ts`**

```ts
import { renderModeAtom } from '../state.js';
import type { RenderMode } from '../state.js';

const MODES: RenderMode[] = ['ascii', 'shapes'];
const LABELS: Record<RenderMode, string> = { ascii: 'ASCII', shapes: 'SHAPES' };

export function mountRenderModeToggle(el: HTMLElement): void {
  const render = () => {
    const current = renderModeAtom.get();
    el.innerHTML = `
      <div class="section-title">
        <span>RENDER</span><b>${LABELS[current]}</b>
      </div>
      <div class="source-row" style="grid-template-columns:repeat(2,1fr)">
        ${MODES.map(m => `
          <div class="src-btn ${m === current ? 'active' : ''}" data-mode="${m}">
            ${LABELS[m]}
          </div>
        `).join('')}
      </div>
    `;
    el.querySelectorAll('.src-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        renderModeAtom.set((btn as HTMLElement).dataset.mode as RenderMode);
      });
    });
  };
  render();
  renderModeAtom.subscribe(render);
}
```

- [ ] **Step 4: Wire the toggle and replace the static PARAMETERS block in `packages/studio/src/main.ts`**

Add these imports (alongside the existing `mountSourceSelector`/`mountTransport` imports):

```ts
import { mountRenderModeToggle } from './ui/render-mode-toggle.js';
```

Add this import to the existing `import { paramsAtom, sourceAtom, playingAtom, recordingAtom, resolutionAtom } from './state.js';` line, making it:

```ts
import { paramsAtom, sourceAtom, playingAtom, recordingAtom, resolutionAtom, renderModeAtom, shapeParamsAtom } from './state.js';
```

After the existing `mountSourceSelector(document.getElementById('section-source')!);` line, add:

```ts
mountRenderModeToggle(document.getElementById('section-render-mode')!);
```

Replace the entire existing block:

```ts
// Params section with rotary dials
const paramsSection = document.getElementById('section-params')!;
paramsSection.innerHTML = `
  <div class="section-title"><span>PARAMETERS</span><b>LIVE</b></div>
  <div class="knobs">
    <rotary-dial label="density"    min="0"    max="1"    value="0.62" step="0.01" format="toFixed:2" default="0.62"></rotary-dial>
    <rotary-dial label="contrast"   min="0.5"  max="2"    value="1.4"  step="0.05" format="toFixed:2" default="1.4"></rotary-dial>
    <rotary-dial label="charset"    min="0"    max="0.99" value="0.25" step="0.33" format="charset"   default="0.25"></rotary-dial>
    <rotary-dial label="scale"      min="0.25" max="2"    value="0.8"  step="0.05" format="toFixed:2" default="0.8"></rotary-dial>
    <rotary-dial label="speed"      min="0.25" max="4"    value="1"    step="0.25" format="toFixed:2" default="1"></rotary-dial>
    <rotary-dial label="jitter"     min="0"    max="1"    value="0.15" step="0.01" format="toFixed:2" default="0.15"></rotary-dial>
    <rotary-dial label="line-h"     min="1"    max="3"    value="2"    step="0.1"  format="toFixed:1" default="2"></rotary-dial>
    <rotary-dial label="font"       min="0"    max="0.99" value="0"    step="0.33" format="font"      default="0"></rotary-dial>
  </div>
`;

paramsSection.addEventListener('dial-change', (e: Event) => {
  const { value, label } = (e as CustomEvent).detail;
  paramsAtom.update(prev => {
    const next = { ...prev };
    if (label === 'density')  next.density    = value;
    if (label === 'contrast') next.contrast   = value;
    if (label === 'scale')    next.scale      = value;
    if (label === 'speed')    next.speed      = value;
    if (label === 'jitter')   next.jitter     = value;
    if (label === 'charset')  next.charset    = CHARSET_MAP[Math.round(value * 3)];
    if (label === 'line-h')   next.lineHeight = value;
    if (label === 'font')     next.fontIndex  = value;
    return next;
  });
});
```

with:

```ts
// Params section with rotary dials — mode-aware (ASCII vs SHAPES)
const paramsSection = document.getElementById('section-params')!;

function renderParamsSection(): void {
  if (renderModeAtom.get() === 'ascii') {
    paramsSection.innerHTML = `
      <div class="section-title"><span>PARAMETERS</span><b>LIVE</b></div>
      <div class="knobs">
        <rotary-dial label="density"    min="0"    max="1"    value="0.62" step="0.01" format="toFixed:2" default="0.62"></rotary-dial>
        <rotary-dial label="contrast"   min="0.5"  max="2"    value="1.4"  step="0.05" format="toFixed:2" default="1.4"></rotary-dial>
        <rotary-dial label="charset"    min="0"    max="0.99" value="0.25" step="0.33" format="charset"   default="0.25"></rotary-dial>
        <rotary-dial label="scale"      min="0.25" max="2"    value="0.8"  step="0.05" format="toFixed:2" default="0.8"></rotary-dial>
        <rotary-dial label="speed"      min="0.25" max="4"    value="1"    step="0.25" format="toFixed:2" default="1"></rotary-dial>
        <rotary-dial label="jitter"     min="0"    max="1"    value="0.15" step="0.01" format="toFixed:2" default="0.15"></rotary-dial>
        <rotary-dial label="line-h"     min="1"    max="3"    value="2"    step="0.1"  format="toFixed:1" default="2"></rotary-dial>
        <rotary-dial label="font"       min="0"    max="0.99" value="0"    step="0.33" format="font"      default="0"></rotary-dial>
      </div>
    `;
    return;
  }

  const sp = shapeParamsAtom.get();
  paramsSection.innerHTML = `
    <div class="section-title"><span>PARAMETERS</span><b>LIVE</b></div>
    <div class="knobs">
      <rotary-dial label="cell"      min="4" max="64"  value="${sp.cellSize}"  step="1"    format="toFixed:0" default="16"></rotary-dial>
      <rotary-dial label="tones"     min="3" max="7"   value="${sp.toneCount}" step="1"    format="toFixed:0" default="7"></rotary-dial>
      <rotary-dial label="scale-min" min="0" max="1"   value="${sp.scaleMin}"  step="0.05" format="toFixed:2" default="0.3"></rotary-dial>
      <rotary-dial label="scale-max" min="0" max="1"   value="${sp.scaleMax}"  step="0.05" format="toFixed:2" default="1"></rotary-dial>
      <rotary-dial label="rotation"  min="0" max="270" value="${sp.rotation}"  step="90"   format="toFixed:0" default="0"></rotary-dial>
    </div>
    <div style="display:flex;gap:6px;margin-top:8px;flex-wrap:wrap">
      <button class="t-btn" id="toggle-shape-mode"  style="flex:1 1 auto">MODE: ${sp.shapeMode === 'per-tone' ? 'PER-TONE' : 'SINGLE'}</button>
      <button class="t-btn" id="toggle-random-rot"  style="flex:1 1 auto">RANDOM ROT: ${sp.randomRotation ? 'ON' : 'OFF'}</button>
      <button class="t-btn" id="toggle-invert"      style="flex:1 1 auto">INVERT: ${sp.invert ? 'ON' : 'OFF'}</button>
    </div>
  `;
  paramsSection.querySelector('#toggle-shape-mode')!.addEventListener('click', () => {
    shapeParamsAtom.update(p => ({ ...p, shapeMode: p.shapeMode === 'per-tone' ? 'single' : 'per-tone' }));
    renderParamsSection();
  });
  paramsSection.querySelector('#toggle-random-rot')!.addEventListener('click', () => {
    shapeParamsAtom.update(p => ({ ...p, randomRotation: !p.randomRotation }));
    renderParamsSection();
  });
  paramsSection.querySelector('#toggle-invert')!.addEventListener('click', () => {
    shapeParamsAtom.update(p => ({ ...p, invert: !p.invert }));
    renderParamsSection();
  });
}

renderParamsSection();
renderModeAtom.subscribe(renderParamsSection);

paramsSection.addEventListener('dial-change', (e: Event) => {
  const { value, label } = (e as CustomEvent).detail;
  if (renderModeAtom.get() === 'ascii') {
    paramsAtom.update(prev => {
      const next = { ...prev };
      if (label === 'density')  next.density    = value;
      if (label === 'contrast') next.contrast   = value;
      if (label === 'scale')    next.scale      = value;
      if (label === 'speed')    next.speed      = value;
      if (label === 'jitter')   next.jitter     = value;
      if (label === 'charset')  next.charset    = CHARSET_MAP[Math.round(value * 3)];
      if (label === 'line-h')   next.lineHeight = value;
      if (label === 'font')     next.fontIndex  = value;
      return next;
    });
  } else {
    shapeParamsAtom.update(prev => {
      const next = { ...prev };
      if (label === 'cell')      next.cellSize  = Math.round(value);
      if (label === 'tones')     next.toneCount = Math.round(value);
      if (label === 'scale-min') next.scaleMin  = value;
      if (label === 'scale-max') next.scaleMax  = value;
      if (label === 'rotation')  next.rotation  = Math.round(value) as 0 | 90 | 180 | 270;
      return next;
    });
  }
});
```

- [ ] **Step 5: Verify the build succeeds**

Run: `pnpm --filter studio build`
Expected: succeeds with no TypeScript errors.

- [ ] **Step 6: Manual check in the dev server**

Run: `pnpm --filter studio dev`, open the printed local URL, click the new RENDER section's SHAPES button, and confirm the PARAMETERS panel switches to the 5-dial + 3-toggle-button layout described above. Switch back to ASCII and confirm the original 8-dial layout returns. Stop the dev server when done (`Ctrl+C`).

- [ ] **Step 7: Commit**

```bash
git add packages/studio/src/state.ts packages/studio/index.html packages/studio/src/ui/render-mode-toggle.ts packages/studio/src/main.ts
git commit -m "feat(studio): render-mode toggle and mode-aware PARAMETERS panel"
```

---

### Task 6: Wire `renderShapes`/`paintShapesToCanvas` into the render loop

**Files:**
- Modify: `packages/studio/src/loop.ts`
- Test: `packages/studio/src/tests/smoke.test.ts` (existing — new test added)

**Interfaces:**
- Consumes: `renderModeAtom`, `shapeParamsAtom`, `shapeSlotsAtom` from Task 5 (`state.ts`); `renderShapes`, `paintShapesToCanvas` from `@gv/core` (Tasks 2 and 4).
- Produces: `setShapeImages(images: (HTMLImageElement | null)[]): void`, exported from `loop.ts` — consumed by Task 7's shape-slots panel to hand the loop freshly-rasterized images.

- [ ] **Step 1: Write the failing test**

Append to `packages/studio/src/tests/smoke.test.ts` (add `renderShapes, paintShapesToCanvas` to the existing `import { renderAscii } from '@gv/core';` line, and `ShapeParams` to the existing `import type { AsciiParams } from '@gv/core';` line, making them:

```ts
import { renderAscii, renderShapes, paintShapesToCanvas } from '@gv/core';
import type { AsciiParams, ShapeParams } from '@gv/core';
```

then append this test to the `describe('studio smoke', ...)` block:

```ts
  it('renderShapes + paintShapesToCanvas with default params paints without throwing', () => {
    const w = 40, h = 40;
    const raw = new Uint8ClampedArray(w * h * 4);
    for (let i = 0; i < raw.length; i += 4) {
      raw[i] = 90; raw[i+1] = 90; raw[i+2] = 90; raw[i+3] = 255;
    }
    const pixels = { data: raw, width: w, height: h } as unknown as ImageData;

    const shapeParams: ShapeParams = {
      cellSize: 8, toneCount: 7, shapeMode: 'per-tone', singleShapeIndex: 0,
      scaleMin: 0.3, scaleMax: 1.0, rotation: 0, randomRotation: false, invert: false,
    };
    const frame = renderShapes(pixels, shapeParams);
    expect(frame.cells.length).toBe(frame.cols * frame.rows);

    const ctx = {
      fillStyle: '',
      fillRect:  vi.fn(),
      save:      vi.fn(),
      restore:   vi.fn(),
      translate: vi.fn(),
      rotate:    vi.fn(),
      beginPath: vi.fn(),
      arc:       vi.fn(),
      fill:      vi.fn(),
      drawImage: vi.fn(),
      canvas: { width: w, height: h },
    } as unknown as CanvasRenderingContext2D;

    const slots = Array.from({ length: 7 }, () => ({ svg: '', color: '#d8ff3e' }));
    expect(() => paintShapesToCanvas(frame, ctx, slots, new Array(7).fill(null), {
      cellPx: shapeParams.cellSize, cellH: shapeParams.cellSize, bg: '#1a1a1a',
    })).not.toThrow();
  });
```

Add `vi` to the existing `import { describe, it, expect } from 'vitest';` line, making it:

```ts
import { describe, it, expect, vi } from 'vitest';
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `pnpm --filter studio test`
Expected: FAIL — `renderShapes`/`paintShapesToCanvas`/`ShapeParams` not found (until Task 2/4's core build is picked up — if this fails instead with a resolution error, run `pnpm install` first so the studio→core workspace link is fresh, then re-run).

- [ ] **Step 3: Run the test to verify it passes once the core APIs are visible**

Run: `pnpm --filter studio test`
Expected: PASS — this test only exercises the already-implemented `@gv/core` functions from Tasks 2 and 4, so it should already pass without needing any new implementation code. (No `loop.ts` change is required for this test to pass — it validates the core functions directly. `loop.ts` itself is not directly testable without a live `CanvasRenderingContext2D`/RAF loop, matching the project's existing pattern where `loop.ts` has no dedicated unit test.)

- [ ] **Step 4: Modify `packages/studio/src/loop.ts` to branch on render mode**

Replace the full file contents with:

```ts
import { renderAscii, paintToCanvas, FONT_FAMILIES, renderShapes, paintShapesToCanvas } from '@gv/core';
import { paramsAtom, playingAtom, renderModeAtom, shapeParamsAtom, shapeSlotsAtom } from './state.js';
import { updateFPS } from './ui/header.js';
import type { LottieSource } from './sources/lottie.js';

interface LoopState {
  source:        LottieSource | null;
  canvas:        HTMLCanvasElement;
  startTime:     number;
  rafId:         number;
  lastFrameTime: number;
  smoothFps:     number;
  shapeImages:   (HTMLImageElement | null)[];
}

const state: LoopState = {
  source:        null,
  canvas:        null!,
  startTime:     0,
  rafId:         0,
  lastFrameTime: performance.now(),
  smoothFps:     0,
  shapeImages:   new Array(7).fill(null),
};

export function initLoop(canvas: HTMLCanvasElement): void {
  state.canvas = canvas;
}

export function setSource(src: LottieSource): void {
  state.source    = src;
  state.startTime = performance.now() / 1000;
  playingAtom.set(true);
}

export function setShapeImages(images: (HTMLImageElement | null)[]): void {
  state.shapeImages = images;
}

export function startLoop(): void {
  cancelAnimationFrame(state.rafId);
  state.rafId = requestAnimationFrame(tick);
}

export function stopLoop(): void {
  cancelAnimationFrame(state.rafId);
  state.rafId = 0;
}

function tickAscii(pixels: ImageData): void {
  const params      = paramsAtom.get();
  const frame        = renderAscii(pixels, params);
  const ctx           = state.canvas.getContext('2d')!;
  const fontSize      = 9 * params.scale;
  const lh            = params.lineHeight ?? 2;
  const charH          = fontSize * lh;
  const fontFamily     = FONT_FAMILIES[Math.min(3, Math.round((params.fontIndex ?? 0) * 3))];
  const newW           = Math.max(1, Math.round(frame.cols * fontSize * 0.6));
  const newH           = Math.max(1, Math.round(frame.rows * charH));

  if (state.canvas.width !== newW || state.canvas.height !== newH) {
    state.canvas.width  = newW;
    state.canvas.height = newH;
  }

  paintToCanvas(frame, ctx, {
    font:       `${fontSize}px ${fontFamily}`,
    lineHeight: lh,
  });
}

function tickShapes(pixels: ImageData): void {
  const shapeParams = shapeParamsAtom.get();
  const slots        = shapeSlotsAtom.get();
  const frame          = renderShapes(pixels, shapeParams);
  const ctx             = state.canvas.getContext('2d')!;
  const newW            = Math.max(1, frame.cols * shapeParams.cellSize);
  const newH            = Math.max(1, frame.rows * shapeParams.cellSize);

  if (state.canvas.width !== newW || state.canvas.height !== newH) {
    state.canvas.width  = newW;
    state.canvas.height = newH;
  }

  paintShapesToCanvas(frame, ctx, slots, state.shapeImages, {
    cellPx: shapeParams.cellSize,
    cellH:  shapeParams.cellSize,
    bg:     '#1a1a1a',
  });
}

function tick(now: number): void {
  state.rafId = requestAnimationFrame(tick);

  if (!playingAtom.get() || !state.source) return;

  const t      = now / 1000 - state.startTime;
  const speed  = renderModeAtom.get() === 'ascii' ? paramsAtom.get().speed : 1.0;
  const pixels = state.source.getFrame(t, speed);

  if (pixels) {
    if (renderModeAtom.get() === 'shapes') {
      tickShapes(pixels);
    } else {
      tickAscii(pixels);
    }
  }

  // EMA FPS
  const elapsed = now - state.lastFrameTime;
  state.lastFrameTime = now;
  if (elapsed > 0) {
    state.smoothFps = state.smoothFps * 0.9 + (1000 / elapsed) * 0.1;
    updateFPS(state.smoothFps);
  }
}
```

- [ ] **Step 5: Run the full studio test suite**

Run: `pnpm --filter studio test`
Expected: PASS — both `smoke.test.ts` tests green.

- [ ] **Step 6: Verify the build succeeds**

Run: `pnpm --filter studio build`
Expected: succeeds with no TypeScript errors.

- [ ] **Step 7: Commit**

```bash
git add packages/studio/src/loop.ts packages/studio/src/tests/smoke.test.ts
git commit -m "feat(studio): branch the render loop on ASCII vs SHAPES mode"
```

---

### Task 7: SHAPES slot panel (SVG upload, color, rasterization)

**Files:**
- Create: `packages/studio/src/ui/shape-slots.ts`
- Modify: `packages/studio/src/main.ts`

**Interfaces:**
- Consumes: `shapeSlotsAtom` from Task 5 (`state.ts`); `recolorSvg`, `rasterizeSvg` from `@gv/core` (Task 3); `setShapeImages` from Task 6 (`loop.ts`); `renderModeAtom` from Task 5 to control panel visibility.
- Produces: `mountShapeSlots(el: HTMLElement): void` — self-contained, drives `shapeSlotsAtom` updates and calls `setShapeImages` internally, so `main.ts` only needs to mount it and toggle its section's visibility.

- [ ] **Step 1: Create `packages/studio/src/ui/shape-slots.ts`**

```ts
import { recolorSvg, rasterizeSvg } from '@gv/core';
import type { ShapeSlot } from '@gv/core';
import { shapeSlotsAtom } from '../state.js';
import { setShapeImages } from '../loop.js';

async function rasterizeAll(slots: ShapeSlot[]): Promise<void> {
  const images = await Promise.all(slots.map(async slot => {
    if (!slot.svg) return null;
    try {
      return await rasterizeSvg(recolorSvg(slot.svg, slot.color));
    } catch {
      return null;
    }
  }));
  setShapeImages(images);
}

export function mountShapeSlots(el: HTMLElement): void {
  function render(): void {
    const slots = shapeSlotsAtom.get();
    const filled = slots.filter(s => s.svg).length;
    el.innerHTML = `
      <div class="section-title"><span>SHAPES</span><b>0${filled} / 07</b></div>
      <div style="display:grid;grid-template-columns:repeat(4,1fr);gap:8px">
        ${slots.map((slot, i) => `
          <div style="display:flex;flex-direction:column;align-items:center;gap:4px">
            <label style="font-size:9px;color:#8a8a87">TONE ${i + 1}</label>
            <input type="file" accept=".svg,image/svg+xml" data-slot="${i}" style="font-size:8px;width:64px" />
            <input type="color" data-color="${i}" value="${slot.color}" style="width:32px;height:20px;border:none;padding:0" />
          </div>
        `).join('')}
      </div>
    `;

    el.querySelectorAll<HTMLInputElement>('input[type="file"]').forEach(input => {
      input.addEventListener('change', async (e) => {
        const idx  = parseInt((e.target as HTMLElement).dataset.slot!, 10);
        const file = (e.target as HTMLInputElement).files?.[0];
        if (!file) return;
        const svg = await file.text();
        shapeSlotsAtom.update(prev => {
          const next = [...prev];
          next[idx] = { ...next[idx], svg };
          return next;
        });
        render();
        await rasterizeAll(shapeSlotsAtom.get());
      });
    });

    el.querySelectorAll<HTMLInputElement>('input[type="color"]').forEach(input => {
      input.addEventListener('input', async (e) => {
        const idx   = parseInt((e.target as HTMLElement).dataset.color!, 10);
        const color = (e.target as HTMLInputElement).value;
        shapeSlotsAtom.update(prev => {
          const next = [...prev];
          next[idx] = { ...next[idx], color };
          return next;
        });
        await rasterizeAll(shapeSlotsAtom.get());
      });
    });
  }

  render();
  rasterizeAll(shapeSlotsAtom.get());
}
```

- [ ] **Step 2: Mount the panel and toggle its visibility in `packages/studio/src/main.ts`**

Add this import (alongside the `mountRenderModeToggle` import added in Task 5):

```ts
import { mountShapeSlots } from './ui/shape-slots.js';
```

After the `mountRenderModeToggle(document.getElementById('section-render-mode')!);` line added in Task 5, add:

```ts
const shapesSection = document.getElementById('section-shapes')!;
mountShapeSlots(shapesSection);
shapesSection.style.display = renderModeAtom.get() === 'shapes' ? 'block' : 'none';
renderModeAtom.subscribe(mode => {
  shapesSection.style.display = mode === 'shapes' ? 'block' : 'none';
});
```

- [ ] **Step 3: Verify the build succeeds**

Run: `pnpm --filter studio build`
Expected: succeeds with no TypeScript errors.

- [ ] **Step 4: Manual check in the dev server**

Run: `pnpm --filter studio dev`, switch RENDER to SHAPES, confirm a SHAPES panel with 7 file/color inputs appears below PARAMETERS, and that switching back to ASCII hides it. Upload any small `.svg` file into one slot and confirm no console errors appear (`pnpm --filter studio dev` prints the dev server URL; check the browser devtools console). Stop the dev server when done.

- [ ] **Step 5: Commit**

```bash
git add packages/studio/src/ui/shape-slots.ts packages/studio/src/main.ts
git commit -m "feat(studio): SHAPES slot panel — SVG upload, color, rasterization"
```

---

### Task 8: Preset export for SHAPES mode

**Files:**
- Modify: `packages/studio/src/export/preset.ts`
- Modify: `packages/studio/src/main.ts`

**Interfaces:**
- Consumes: `RenderMode` from Task 5 (`state.ts`); `ShapeParams`, `ShapeSlot` from `@gv/core`.
- Produces: `PresetV1` gains optional `renderMode`/`shapeParams`/`shapeSlots` fields; `exportPreset` gains an optional 4th parameter. Nothing downstream depends on this — it's the export/output boundary.

- [ ] **Step 1: Extend `packages/studio/src/export/preset.ts`**

Replace the full file contents with:

```ts
import type { AsciiParams, ShapeParams, ShapeSlot } from '@gv/core';
import type { SourceMode, RenderMode } from '../state.js';

export interface PresetV1 {
  version: 1;
  source:  SourceMode;
  lottie?: string;
  params:  AsciiParams;
  renderTarget: 'canvas' | 'pre';
  renderMode?:  RenderMode;
  shapeParams?: ShapeParams;
  shapeSlots?:  ShapeSlot[];
}

export interface ShapeExtra {
  renderMode:  RenderMode;
  shapeParams: ShapeParams;
  shapeSlots:  ShapeSlot[];
}

export function exportPreset(
  source: SourceMode,
  filename: string | undefined,
  params: AsciiParams,
  shapeExtra?: ShapeExtra,
): void {
  const preset: PresetV1 = {
    version: 1,
    source,
    lottie:       source === 'lottie' ? filename : undefined,
    params,
    renderTarget: 'canvas',
    ...(shapeExtra ? {
      renderMode:  shapeExtra.renderMode,
      shapeParams: shapeExtra.shapeParams,
      shapeSlots:  shapeExtra.shapeSlots,
    } : {}),
  };
  const blob = new Blob([JSON.stringify(preset, null, 2)], { type: 'application/json' });
  _download(blob, 'preset.json');
}

export function _download(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a   = Object.assign(document.createElement('a'), { href: url, download: filename });
  a.click();
  URL.revokeObjectURL(url);
}
```

- [ ] **Step 2: Pass shape data through the export button in `packages/studio/src/main.ts`**

Add `shapeSlotsAtom` to the existing state import (making it match the full set now needed):

```ts
import { paramsAtom, sourceAtom, playingAtom, recordingAtom, resolutionAtom, renderModeAtom, shapeParamsAtom, shapeSlotsAtom } from './state.js';
```

Replace:

```ts
exportBtn.addEventListener('click', () => {
  exportPreset(sourceAtom.get(), currentLottieFilename, paramsAtom.get());
});
```

with:

```ts
exportBtn.addEventListener('click', () => {
  const mode = renderModeAtom.get();
  exportPreset(
    sourceAtom.get(),
    currentLottieFilename,
    paramsAtom.get(),
    mode === 'shapes'
      ? { renderMode: mode, shapeParams: shapeParamsAtom.get(), shapeSlots: shapeSlotsAtom.get() }
      : undefined,
  );
});
```

- [ ] **Step 3: Verify the build succeeds**

Run: `pnpm --filter studio build`
Expected: succeeds with no TypeScript errors.

- [ ] **Step 4: Manual check in the dev server**

Run: `pnpm --filter studio dev`, switch to SHAPES mode, click EXPORT PRESET, and open the downloaded `preset.json` to confirm it contains `renderMode: "shapes"`, `shapeParams`, and `shapeSlots`. Switch back to ASCII, click EXPORT PRESET again, and confirm the downloaded file has no `renderMode`/`shapeParams`/`shapeSlots` keys. Stop the dev server when done.

- [ ] **Step 5: Commit**

```bash
git add packages/studio/src/export/preset.ts packages/studio/src/main.ts
git commit -m "feat(studio): include shape mode/params/slots in preset export"
```

---

### Task 9: CLAUDE.md scope update and full verification

**Files:**
- Modify: `CLAUDE.md`

**Interfaces:**
- Consumes: nothing (documentation-only change).
- Produces: nothing consumed by other tasks — this is the final task.

- [ ] **Step 1: Update the color-mode scope line in `CLAUDE.md`**

Find, under `## Out of scope (v1)`:

```
- Color ASCII (monochrome only).
```

Replace with:

```
- Color ASCII in the ASCII render mode (monochrome only) — the SHAPES render mode uses per-tone color by design.
```

- [ ] **Step 2: Run the full workspace test suite**

Run: `pnpm -r run test`
Expected: PASS — all tests across `core`, `player`, and `studio` (16 + 3 + 2 = 21 tests, up from the pre-plan baseline of 20, per Task 6's new smoke test).

- [ ] **Step 3: Run the full workspace build**

Run: `pnpm -r run build`
Expected: succeeds — `core`, `player`, and `studio` all build without errors.

- [ ] **Step 4: Commit**

```bash
git add CLAUDE.md
git commit -m "docs: SHAPES render mode uses color, ASCII mode stays monochrome"
```
