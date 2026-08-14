# Shape Dither Render Mode

## Context

Reference: [mgmaik/svg-dither-filter](https://github.com/mgmaik/svg-dither-filter) — a
zero-dependency tool that dithers an image/video into a grid of SVG shapes, one shape+color
per brightness "tone zone" (shadow → highlight), with controls for tone-zone count, shape
scale, rotation, and invert.

Goal: bring an equivalent shape-based render mode into Studio, as an alternative to the
existing ASCII-character render mode. Both modes operate on the same per-cell luminance grid
already computed by the ASCII pipeline — the render mode changes what gets drawn into each
cell (a character vs. a colored SVG shape), not how the source image is sampled.

## Scope

- **In scope:** a new "SHAPES" render mode in Studio, selectable independently of the
  existing SOURCE (Lottie/Text/Gen/Camera). Full parity with the reference project's control
  set: tone-zone count (3–7), per-tone vs. single shape mode, shape scale range, 90° rotation
  (global + per-cell random), invert, and up to 7 user-uploaded SVG shapes (one per tone
  zone) each with its own fill color. Existing GIF/MP4/HTML export paths, unchanged.
- **Out of scope:** Player. This mode ships in Studio only; the Player runtime keeps its
  current Lottie → monochrome-ASCII pipeline. Bringing shapes to Player is a future,
  separately-scoped project.
- **Scope decision update:** this feature supersedes the CLAUDE.md v1 decision "Color ASCII
  (monochrome only)" for the SHAPES render mode specifically. The ASCII render mode remains
  monochrome; SHAPES uses per-tone color by design (it is the point of the feature).

## Data model (`packages/core`)

```ts
export interface ShapeParams {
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
  svg: string;    // raw SVG markup, fill color applied by recoloring util
  color: string;  // hex/CSS color for this tone zone
}

export interface ShapeCell {
  toneIndex: number;   // 0..toneCount-1, index into the slots array
  scale: number;        // 0–1, interpolated from scaleMin/scaleMax by cell brightness
  rotationDeg: number;  // resolved rotation for this cell (rotation + random offset)
}

export interface ShapeFrame {
  cols: number;
  rows: number;
  cells: ShapeCell[];  // length === cols * rows, row-major
}
```

Default `ShapeParams`: `{ toneCount: 7, shapeMode: 'per-tone', singleShapeIndex: 0, scaleMin: 0.3, scaleMax: 1.0, rotation: 0, randomRotation: false, invert: false }`.

Empty slots (`svg: ''`) fall back to a built-in circle shape at render time, matching the
reference project's behavior — this keeps the mode usable before the user uploads anything.

## Core additions

**Shared cell sampling.** `render.ts` currently computes, inline, per-cell luminance
(contrast curve, invert, jitter) while walking the `cols × rows` grid to pick an ASCII
character. Extract that per-cell luminance computation into an internal helper:

```ts
// render.ts (internal, not exported from index.ts)
function sampleLuminanceGrid(
  pixels: ImageData,
  cellPx: number,
  cellH: number,
  contrast: number,
  invert: boolean,
  jitter: number,
): { cols: number; rows: number; luminances: Float32Array }
```

`renderAscii` is refactored to call this helper instead of inlining the math, with no change
to its public signature or output. This is the only change to existing ASCII behavior in this
project — a pure refactor, covered by the existing `renderAscii` test suite (must stay green,
unchanged assertions).

**`renderShapes(pixels: ImageData, params: ShapeParams): ShapeFrame`** (new file
`packages/core/src/shapes.ts`) — computes `cellPx`/`cellH` the same way `renderAscii` does
(reusing the existing density→cell-size formula isn't part of `ShapeParams`, so shape mode
reuses a fixed default grid density; see Open Question below — resolved: shape mode gets its
own implicit grid resolution derived from `toneCount`-independent fixed cell size of 16px,
matching the reference project's "grid resolution" being a separate control from tone count).
Calls `sampleLuminanceGrid`, buckets each cell's luminance into `toneCount` zones (applying
`invert` to the bucket index), and computes `scale` (lerp between `scaleMin`/`scaleMax` by
normalized luminance) and `rotationDeg` (`rotation` plus, if `randomRotation`, a random
multiple of 90°) per cell.

**SVG recolor + raster cache** (new file `packages/core/src/svg-raster.ts`):

```ts
export function recolorSvg(svgMarkup: string, color: string): string;
export function rasterizeSvg(svgMarkup: string): Promise<HTMLImageElement>;
```

`recolorSvg` parses the markup with `DOMParser`, sets `fill` on the root and all shape
descendants that don't already define a `fill` other than `none`, and serializes back to a
string — same approach as the reference project ("colour is applied by overriding fill";
stroke-only SVGs won't pick up color, documented as a known caveat, not solved here).
`rasterizeSvg` converts markup to a `Blob` → object URL → `Image`, resolved once the image
loads. Studio caches one rasterized, recolored image per slot (7 max) and reuses it across
frames — never rasterizes per-cell.

**`paintShapesToCanvas(frame: ShapeFrame, ctx: CanvasRenderingContext2D, slots: ShapeSlot[], images: (HTMLImageElement | null)[], opts: { cellPx: number; cellH: number; bg: string }): void`**
(new export from `paint.ts`) — fills the background, then for each cell draws the
pre-rasterized image for its `toneIndex` (or a built-in circle path if that slot's image is
`null`), scaled by `cell.scale` and rotated by `cell.rotationDeg`, centered in the cell.

`index.ts` exports the new `ShapeParams`, `ShapeSlot`, `ShapeCell`, `ShapeFrame` types,
`renderShapes`, `recolorSvg`, `rasterizeSvg`, and `paintShapesToCanvas`.

## Studio additions

**`state.ts`:**
```ts
export type RenderMode = 'ascii' | 'shapes';
export const renderModeAtom = new Atom<RenderMode>('ascii');
export const shapeParamsAtom = new Atom<ShapeParams>({ ...DEFAULT_SHAPE_PARAMS });
export const shapeSlotsAtom = new Atom<ShapeSlot[]>(Array(7).fill(null).map(() => ({ svg: '', color: '#d8ff3e' })));
```

**UI:**
- A RENDER MODE toggle (two buttons, ASCII / SHAPES) mounted next to the existing SOURCE
  section, following the same visual pattern as `source-selector.ts`.
- The PARAMETERS section becomes mode-aware: when `renderModeAtom` is `'ascii'`, renders the
  existing 8-dial grid unchanged; when `'shapes'`, renders a dial grid for `toneCount`,
  `scaleMin`, `scaleMax`, `rotation`, plus toggle-style controls for `shapeMode`,
  `randomRotation`, `invert`.
- A new SHAPES panel (new file `packages/studio/src/ui/shape-slots.ts`), visible only in
  shapes mode: 7 slots, each with a file-upload button (accepts `.svg`) and a color input.
  Uploading a file reads it as text, stores `{ svg, color }` in `shapeSlotsAtom`, and triggers
  rasterization + caching. Empty slots show a placeholder circle preview.

**`loop.ts`:** `tick()` branches on `renderModeAtom.get()`. Shapes branch calls
`renderShapes(pixels, shapeParamsAtom.get())` then `paintShapesToCanvas(...)` with the cached
rasterized images for the current `shapeSlotsAtom` value. Canvas resize logic is adapted to
use the fixed shape-mode cell size instead of the ASCII font-derived cell size.

**Export (`export/preset.ts`):** `PresetV1` gains optional fields:
```ts
renderMode?: RenderMode;
shapeParams?: ShapeParams;
shapeSlots?: ShapeSlot[]; // svg markup inlined as text, portable in one JSON file
```
Additive and optional — existing presets without these fields still parse as ASCII-mode
presets. GIF/MP4/HTML export already work off the live canvas and need no changes.

**CLAUDE.md:** update the "Out of scope (v1)" bullet "Color ASCII (monochrome only)" to
"Color ASCII in the ASCII render mode (monochrome only) — the SHAPES render mode uses color by
design."

## Testing

- `packages/core/src/tests/shapes.test.ts`: `renderShapes` with a synthetic gradient
  `ImageData` asserts monotonic tone-bucket assignment (darker cells → lower `toneIndex`),
  correct `cells.length === cols * rows`, `invert` flips bucket direction, `scale` values fall
  within `[scaleMin, scaleMax]`.
- `packages/core/src/tests/svg-raster.test.ts`: `recolorSvg` on a sample `<svg><circle
  fill="red"/></svg>` produces the requested color; a stroke-only SVG is left with its
  original stroke (documented caveat, asserted as current behavior not a bug).
- `packages/core/src/tests/render.test.ts`: existing assertions unchanged, confirming the
  `sampleLuminanceGrid` extraction is a pure refactor.
- `packages/studio/src/tests/smoke.test.ts`: extend with a shapes-mode smoke test —
  `renderShapes` + `paintShapesToCanvas` with default params and a solid-color `ImageData`
  produces a non-throwing paint call (canvas mocked as in the existing ASCII smoke test).

## Open questions resolved during design

- **Shape-mode grid resolution:** the reference project has an explicit "grid resolution"
  control (4–160 cells) separate from tone count. To keep scope tight, this project does not
  add a second grid-resolution dial for shapes mode — it uses a fixed 16px cell size. If this
  turns out to feel wrong once built, a `gridSize` dial can be added in a follow-up without
  restructuring `ShapeParams`.
