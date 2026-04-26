# ASCII Generative Visual Tool — Design Spec

**Date:** 2026-04-25
**Owner:** dbustos@befunentertainment.com
**Status:** Draft

## Purpose

Build a generative visual tool that converts Lottie/SVG animations (and other sources) into ASCII art rendered live in the browser. The system must be lightweight enough to embed on a WordPress site, where the final ASCII animation runs in real time for visitors. Aesthetic reference: Teenage Engineering × Braun × Apple — clean dials, minimal chrome, precise typography.

## Goals

- Real-time ASCII rendering of Lottie/SVG animations in the browser, no server.
- Three source modes: Lottie/SVG playback, text/typography, generative patterns.
- Live parameter tuning via on-screen rotary dials.
- Two distinct deliverables sharing one rendering core: an authoring **Studio** and an embeddable **Player**.
- Optional export to MP4 / GIF via automated post-processing (ffmpeg-wasm).
- Total Player payload on visitor's browser ≤ 200 KB gzipped.

## Non-Goals

- No server, no backend, no database.
- No WYSIWYG Lottie editor — input Lotties are authored elsewhere.
- No mobile-first authoring (Studio is desktop-only). The Player must work on mobile.
- No multi-user collaboration in the Studio.
- No multiple simultaneous animations per Player instance (one mount = one animation).

## Architecture

Monorepo with three packages built by Vite, sharing a single ASCII rendering core.

```
generative-visuals/
├── packages/
│   ├── core/        ← ASCII engine, zero deps, pure TS
│   ├── studio/      ← editor app (the dials UI)
│   └── player/      ← embeddable runtime for WordPress
├── docs/
└── package.json
```

### Package: `core/`

Pure TypeScript library, **zero runtime dependencies**, target output ~10 KB minified.

**Public API:**

```ts
type Charset = 'block' | 'ascii' | 'binary' | 'dots' | 'custom';

interface AsciiParams {
  density: number;     // 0..1 — sampling density (cell count)
  contrast: number;    // 0.5..2.0 — luminance curve
  charset: Charset;
  customChars?: string;
  scale: number;       // 0.25..2.0 — output zoom
  speed: number;       // 0.25..4.0 — animation playback rate multiplier
  jitter: number;      // 0..1 — per-cell randomness
  invert: boolean;
}

interface AsciiFrame {
  cols: number;
  rows: number;
  chars: string;       // length = cols * rows, no separators
}

function renderAscii(pixels: ImageData, params: AsciiParams): AsciiFrame;
function paintToCanvas(frame: AsciiFrame, ctx: CanvasRenderingContext2D, opts: PaintOpts): void;
function paintToPre(frame: AsciiFrame, el: HTMLPreElement): void;
```

**Responsibilities:**
- Convert pixel buffer → grayscale → quantized luminance grid.
- Map luminance to character ramp.
- Provide both canvas and `<pre>` paint helpers (consumer chooses).
- No DOM access in `renderAscii`; DOM only inside paint helpers.

**Generative source helpers** (also in core, opt-in):
- `genNoise(t, params) → ImageData` — Perlin/simplex pattern.
- `genText(text, font, t, params) → ImageData` — text rasterization.
- These produce the same `ImageData` shape as Lottie frames, so the same `renderAscii` works on all three source modes.

### Package: `studio/`

Vite app, vanilla TypeScript, no UI framework.

**Dependencies:**
- `core` (workspace)
- `lottie-web` — to play and rasterize Lottie sources.
- `@ffmpeg/ffmpeg` (lazy-loaded) — only fetched when the user clicks GIF or MP4.

**Layout** (matches the approved mockup):
- Header strip: brand, source indicator, FPS, output resolution, REC indicator.
- Display: large dark canvas showing the live ASCII output (CRT-styled, optional scanlines toggle).
- Right panel:
  - **SOURCE** segmented selector (Lottie / Text / Gen).
  - **PARAMETERS** 3×2 grid of rotary dials (density, contrast, charset, scale, speed, jitter), each with label + numeric readout.
  - **TRANSPORT** row (play, rec, GIF, MP4).

**Rotary dial component:**
- Custom element built with SVG.
- Drag vertically to change value; modifier-drag for fine control; double-click to reset.
- Emits a normalized `change` event; binds to a parameter atom.

**Source pipelines:**
- Lottie: file picker → `lottie-web` renders to hidden canvas → per-frame `getImageData` → `core.renderAscii` → paint to display.
- Text: text input + font selector → core text rasterizer → ASCII.
- Gen: noise/pattern selector → core gen helpers → ASCII.

**Preset export:**
- "Export Preset" button → downloads `preset.json`:
  ```json
  {
    "version": 1,
    "source": "lottie",
    "lottie": "filename.lottie",
    "params": { "density": 0.62, "contrast": 1.4, ... },
    "renderTarget": "canvas"
  }
  ```

**Video/GIF export:**
- REC starts `MediaRecorder` on the display canvas → WebM blob.
- On STOP, if user requested GIF or MP4, `ffmpeg-wasm` is lazy-loaded (~20 MB, one-time) and converts.
- Download triggers automatically.
- Single mode only (live capture). Offline frame-by-frame render is out of scope for v1.

### Package: `player/`

Vite library build → single `ascii-player.js` UMD bundle.

**Dependencies:**
- `core` (workspace)
- `lottie-web` (the heavy bit; ~150 KB gzipped).

**Public API:**

```js
AsciiPlayer.mount(selector, {
  lottie: 'url-to.lottie',
  preset: 'url-to-preset.json',
  renderTarget: 'canvas' | 'pre',  // optional, defaults from preset
  autoplay: true,
  loop: true,
  pauseWhenHidden: true             // IntersectionObserver pause
});
```

**Behavior:**
- Fetches preset JSON and Lottie file.
- Spins up a hidden Lottie renderer → per-frame ImageData → `core.renderAscii` → paint.
- IntersectionObserver pauses when the element leaves the viewport.
- `prefers-reduced-motion` → falls back to a single static frame.
- Returns a control handle: `{ play, pause, destroy, setParam(name, value) }` for advanced embeds.

**Build target:** ≤ 200 KB gzipped total (core + player + lottie-web).

## Data Flow

### Studio (authoring)
```
Lottie file → lottie-web → hidden canvas
                                ↓
                        getImageData per frame
                                ↓
                   core.renderAscii(pixels, params)
                                ↓
                        paint to display canvas
                                ↑
                   dial events update params (RAF-throttled)
```

### Player (runtime on WordPress)
```
preset.json + .lottie  ←  fetched on mount
        ↓
lottie-web (hidden) → getImageData → core.renderAscii → canvas/pre
        ↑
IntersectionObserver controls play/pause
```

### Export
```
display canvas → MediaRecorder → WebM blob
                                       ↓
                           ffmpeg-wasm (lazy)
                                       ↓
                              .gif or .mp4 download
```

## Error Handling

- **Invalid Lottie file:** Studio shows an inline error in the display area; Player logs to console and renders a one-line error message in the mount target — never throws and breaks the host page.
- **Preset version mismatch:** Player checks `preset.version`; if newer than supported, falls back to defaults and logs a warning.
- **ffmpeg-wasm fetch fails:** Studio offers WebM download as fallback.
- **MediaRecorder unsupported:** REC button disabled with tooltip.
- **Canvas/ImageData unavailable:** Player degrades to static first-frame text in `<pre>`.

## Testing

- **Core:** unit tests on `renderAscii` with fixed `ImageData` inputs and golden ASCII outputs. Charset mapping, contrast curve, dimensions all covered.
- **Studio:** smoke test that loads a fixture Lottie, applies a preset, and asserts the display canvas is non-empty.
- **Player:** integration test that mounts on a JSDOM-with-canvas environment, asserts the mount target gets populated within N ms, and asserts pause-on-hidden behavior.
- **Bundle size budget:** CI check that `player/dist/ascii-player.js` gzipped is ≤ 200 KB. Build fails otherwise.

## Open Decisions (deferred to implementation)

- Exact charset definitions (`block`, `ascii`, `binary`, `dots`).
- Default font for `<pre>` rendering (likely a self-hosted monospace subset).
- Preset format extensions for the Text and Gen source modes (v1 ships Lottie-only preset schema; Text/Gen schema added in v1.1).

## Out of Scope for v1

- Text and Gen source modes in the Player (Studio supports all three; Player ships Lottie playback only initially).
- Audio reactivity.
- Color ASCII (v1 is monochrome).
- Multi-source compositing.
- Self-hosted preset library / cloud sync.
