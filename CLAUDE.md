# ASCII Generative Visual Tool

## What this project is

A generative visual tool that converts Lottie/SVG animations (and other sources: text, generative patterns) into ASCII art rendered live in the browser. Final deliverable runs embedded on a WordPress site, where the ASCII animation plays in real time for visitors.

**Aesthetic reference:** Teenage Engineering × Braun × Apple. Clean rotary dials, minimal chrome, precise typography, orange accent.

## Architecture (approved)

Monorepo with three packages built by Vite, sharing a single ASCII rendering core.

```
generative-visuals/
├── packages/
│   ├── core/        ← ASCII engine, zero deps, pure TS (~10kb)
│   ├── studio/      ← editor app with rotary dials UI
│   └── player/      ← embeddable runtime for WordPress (≤200kb gz)
├── docs/
└── package.json
```

### `core/` — shared engine

Pure TypeScript, zero deps. Public API:

```ts
renderAscii(pixels: ImageData, params: AsciiParams): AsciiFrame
paintToCanvas(frame, ctx, opts)
paintToPre(frame, el)
```

Same code runs in Studio and Player → guarantees parity between authoring and runtime.

### `studio/` — editor

Vite + vanilla TS + `lottie-web` + `ffmpeg-wasm` (lazy).

UI (per approved mockup):
- Header: brand, source indicator, FPS, output res, REC indicator.
- Display: large dark canvas with optional CRT scanlines.
- Right panel:
  - SOURCE selector (Lottie / Text / Gen)
  - PARAMETERS — 3×2 grid of rotary dials (density, contrast, charset, scale, speed, jitter)
  - TRANSPORT — play, rec, GIF, MP4

Rotary dials: SVG custom element. Vertical drag = value change. Modifier-drag = fine. Double-click = reset.

Outputs:
- `preset.json` (small, locked param values + Lottie reference)
- Optional `.mp4` / `.gif` via MediaRecorder → ffmpeg-wasm

### `player/` — WordPress runtime

Vite library build → `ascii-player.js` UMD. Includes core + lottie-web. Budget: ≤200 KB gzipped.

```html
<div id="ascii"></div>
<script src="ascii-player.js"></script>
<script>
  AsciiPlayer.mount('#ascii', {
    lottie: 'mi-anim.lottie',
    preset: 'mi-preset.json'
  });
</script>
```

Behavior:
- Auto-pause via IntersectionObserver when out of viewport.
- Respects `prefers-reduced-motion` → static first frame.
- Returns control handle: `{ play, pause, destroy, setParam }`.

## Decisions made

- **Stack:** Vite + vanilla TS, no UI framework.
- **Controls:** rotary dials only (no sliders), per TE aesthetic.
- **Export:** automated, transparent (ffmpeg-wasm in browser).
- **Deployment:** WordPress-friendly (pure static files).
- **Lottie usage:** as animation source, not UI.
- **Three source modes** in Studio (Lottie / Text / Gen); Player ships Lottie-only in v1.
- **No server, no backend.** Everything client-side.

## Out of scope (v1)

- Text and Gen modes in the Player (Studio only).
- Audio reactivity.
- Color ASCII in the ASCII render mode (monochrome only) — the SHAPES render mode uses per-tone color by design.
- Multi-source compositing.
- Cloud preset library.

## Files

- [docs/specs/2026-04-25-ascii-generative-tool-design.md](docs/specs/2026-04-25-ascii-generative-tool-design.md) — full design spec
- [mockup.html](mockup.html) — visual reference for the Studio UI

## Next step

Implementation plan via `superpowers:writing-plans` skill. Plan should sequence: core first (with tests) → studio (Lottie source first, then Text/Gen) → player → export pipeline.

## User preferences

- Spanish-speaking user. Reply in Spanish unless code/spec.
- Likes lightweight, no-bloat solutions.
- Strong design sense — TE/Braun/Apple references resonate.
