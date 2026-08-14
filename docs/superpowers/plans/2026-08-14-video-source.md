# Video Source (Studio) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add a fifth Studio source mode, VIDEO — load a video file via the same click/drag-drop flow Lottie uses, with real play/pause (fixing the transport button to actually control media elements) and a scrubber to seek to any point.

**Architecture:** A new `createVideoSource()` (mirrors `camera.ts`'s live-`<video>`-to-canvas pattern, but backed by a file instead of `getUserMedia`, and exposes extra playback-control methods beyond the shared `LottieSource` interface). `loop.ts` gains a `renderCurrentFrame()` export so a manual seek can repaint immediately even while paused. A new `video-scrubber.ts` UI component polls the active video's position and lets the user drag to seek. `main.ts` wires it all together, following the exact patterns `camera.ts`/`lottie.ts` already established for source lifecycle (mode switch, resolution change, click/drop loading).

**Tech Stack:** TypeScript, vanilla DOM (`<video>`, `<input type="range">`), no new dependencies.

## Global Constraints

- Studio-only — no Player changes.
- Video is always muted (matches Camera; ASCII/SHAPES art has no use for audio).
- Autoplay + loop by default (`video.loop = true`).
- The existing global ▶/⏸ transport button must actually call `play()`/`pause()` on the active video element, not just gate the render loop (today it only does the latter, which is a real, user-visible bug for any media source that plays independently of `tick()` — camera is already technically affected too, since the stream keeps running while "paused", but this plan only fixes the transport wiring for the source it's adding: video. Camera's own live-stream nature makes "pause" a less meaningful concept for it and is out of scope here).
- No automated tests for this feature — consistent with `camera.ts`/`lottie.ts`, which have zero unit test coverage today (real `<video>`/DOM/file-picker interaction). Verification is `pnpm --filter studio build` succeeding plus a manual browser pass.

---

### Task 1: Video source module

**Files:**
- Create: `packages/studio/src/sources/video.ts`

**Interfaces:**
- Consumes: `LottieSource` type from `packages/studio/src/sources/lottie.ts` (already exists — `{ getFrame(t, speed): ImageData | null; destroy(): void; readonly duration: number; readonly filename: string; }`).
- Produces: `VideoSource` (extends `LottieSource` with `seek(t: number): Promise<void>`, `getCurrentTime(): number`, `play(): void`, `pause(): void`, `setPlaybackRate(rate: number): void`), `createVideoSource(file: File, w?: number, h?: number): Promise<VideoSource>`, `openVideoPicker(): Promise<File | null>`. Task 4 (scrubber) and Task 5 (main.ts) consume all three.

- [ ] **Step 1: Create `packages/studio/src/sources/video.ts`**

```ts
import type { LottieSource } from './lottie.js';

export interface VideoSource extends LottieSource {
  seek(t: number): Promise<void>;
  getCurrentTime(): number;
  play(): void;
  pause(): void;
  setPlaybackRate(rate: number): void;
}

export async function createVideoSource(file: File, w = 640, h = 480): Promise<VideoSource> {
  const url = URL.createObjectURL(file);
  const video = document.createElement('video');
  video.src        = url;
  video.muted      = true;
  video.loop       = true;
  video.playsInline = true;

  await new Promise<void>((resolve, reject) => {
    video.onloadedmetadata = () => resolve();
    video.onerror = () => reject(new Error('Video load error'));
  });

  await video.play().catch(() => {});

  const canvas = document.createElement('canvas');
  canvas.width  = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!;

  return {
    duration: video.duration || Infinity,
    filename: file.name,

    getFrame(_t: number, _speed: number): ImageData | null {
      if (video.readyState < HTMLMediaElement.HAVE_CURRENT_DATA) return null;
      ctx.drawImage(video, 0, 0, w, h);
      return ctx.getImageData(0, 0, w, h);
    },

    seek(t: number): Promise<void> {
      return new Promise(resolve => {
        const onSeeked = () => {
          video.removeEventListener('seeked', onSeeked);
          resolve();
        };
        video.addEventListener('seeked', onSeeked);
        video.currentTime = Math.max(0, Math.min(t, video.duration || t));
      });
    },

    getCurrentTime(): number {
      return video.currentTime;
    },

    play(): void {
      video.play().catch(() => {});
    },

    pause(): void {
      video.pause();
    },

    setPlaybackRate(rate: number): void {
      video.playbackRate = rate;
    },

    destroy() {
      video.pause();
      video.src = '';
      URL.revokeObjectURL(url);
    },
  };
}

export function openVideoPicker(): Promise<File | null> {
  return new Promise(resolve => {
    const input = document.createElement('input');
    input.type   = 'file';
    input.accept = 'video/*';
    input.style.cssText = 'position:fixed;left:-9999px;opacity:0;';
    document.body.appendChild(input);

    const cleanup = () => { input.remove(); };

    input.onchange = () => { cleanup(); resolve(input.files?.[0] ?? null); };
    input.oncancel = () => { cleanup(); resolve(null); };
    const timer = setTimeout(() => { cleanup(); resolve(null); }, 60_000);
    input.addEventListener('change', () => clearTimeout(timer), { once: true });

    input.click();
  });
}
```

- [ ] **Step 2: Verify the build succeeds**

Run: `pnpm --filter studio build`
Expected: succeeds with no TypeScript errors (this file isn't imported anywhere yet, so this only checks it compiles standalone — Task 5 wires it in).

- [ ] **Step 3: Commit**

```bash
git add packages/studio/src/sources/video.ts
git commit -m "feat(studio): add video source module (createVideoSource, openVideoPicker)"
```

---

### Task 2: `VIDEO` source mode — state, selector, layout

**Files:**
- Modify: `packages/studio/src/state.ts`
- Modify: `packages/studio/src/ui/source-selector.ts`
- Modify: `packages/studio/src/style.css`

**Interfaces:**
- Consumes: nothing from other tasks.
- Produces: `SourceMode` now includes `'video'` — consumed by Task 5's `sourceAtom.subscribe` branching and by `openVideoPicker`/`loadVideoFile` mode checks.

- [ ] **Step 1: Add `'video'` to `SourceMode` in `packages/studio/src/state.ts`**

Change:
```ts
export type SourceMode = 'lottie' | 'text' | 'gen' | 'camera';
```
to:
```ts
export type SourceMode = 'lottie' | 'text' | 'gen' | 'camera' | 'video';
```

- [ ] **Step 2: Add the VIDEO button to `packages/studio/src/ui/source-selector.ts`**

Change:
```ts
const MODES: SourceMode[] = ['lottie', 'text', 'gen', 'camera'];
const LABELS: Record<SourceMode, string> = {
  lottie:  'LOTTIE',
  text:    'TEXT',
  gen:     'GEN',
  camera:  'CAM',
};
```
to:
```ts
const MODES: SourceMode[] = ['lottie', 'text', 'gen', 'camera', 'video'];
const LABELS: Record<SourceMode, string> = {
  lottie:  'LOTTIE',
  text:    'TEXT',
  gen:     'GEN',
  camera:  'CAM',
  video:   'VIDEO',
};
```

- [ ] **Step 3: Grow the SOURCE grid from 4 to 5 columns in `packages/studio/src/style.css`**

Change:
```css
.source-row { display: grid; grid-template-columns: repeat(4, 1fr); gap: 6px; }
```
to:
```css
.source-row { display: grid; grid-template-columns: repeat(5, 1fr); gap: 6px; }
```

- [ ] **Step 4: Add scrubber-bar CSS**

Append to `packages/studio/src/style.css`:

```css
.video-scrub-wrap {
  position: absolute;
  left: 0; right: 0; bottom: 0;
  padding: 8px 10px;
  background: linear-gradient(to top, rgba(0,0,0,0.55), transparent);
  z-index: 3;
}

.video-scrub-wrap input[type="range"] {
  width: 100%;
  display: block;
  accent-color: var(--accent);
  cursor: pointer;
}
```

- [ ] **Step 5: Verify the build succeeds**

Run: `pnpm --filter studio build`
Expected: succeeds with no TypeScript errors.

- [ ] **Step 6: Commit**

```bash
git add packages/studio/src/state.ts packages/studio/src/ui/source-selector.ts packages/studio/src/style.css
git commit -m "feat(studio): add VIDEO source mode to selector, state, and layout"
```

---

### Task 3: `renderCurrentFrame()` export for manual repaint

**Files:**
- Modify: `packages/studio/src/loop.ts`

**Interfaces:**
- Consumes: nothing new (uses the existing `state`, `tickAscii`, `tickShapes` already in this file).
- Produces: `renderCurrentFrame(): void`, exported — consumed by Task 4's scrubber (called after a seek completes, so a paused video shows the newly-sought frame immediately instead of waiting for `playingAtom` to become true).

- [ ] **Step 1: Add `renderCurrentFrame` to `packages/studio/src/loop.ts`**

Add this function after `setShapeImages` (and before `startLoop`):

```ts
export function renderCurrentFrame(): void {
  if (!state.source) return;
  const pixels = state.source.getFrame(0, 1);
  if (!pixels) return;
  if (renderModeAtom.get() === 'shapes') {
    tickShapes(pixels);
  } else {
    tickAscii(pixels);
  }
}
```

- [ ] **Step 2: Verify the build succeeds**

Run: `pnpm --filter studio build`
Expected: succeeds with no TypeScript errors.

- [ ] **Step 3: Commit**

```bash
git add packages/studio/src/loop.ts
git commit -m "feat(studio): export renderCurrentFrame for manual repaint after a seek"
```

---

### Task 4: Video scrubber UI component

**Files:**
- Create: `packages/studio/src/ui/video-scrubber.ts`

**Interfaces:**
- Consumes: `VideoSource` type from Task 1 (`packages/studio/src/sources/video.js`).
- Produces: `mountVideoScrubber(el: HTMLElement, getSource: () => VideoSource | null, onSeek: () => void): { destroy(): void }`. Task 5 (`main.ts`) consumes this — mounts it into a container element, passes a getter for the currently-active video source, and passes `renderCurrentFrame` (from Task 3) as `onSeek`.

- [ ] **Step 1: Create `packages/studio/src/ui/video-scrubber.ts`**

```ts
import type { VideoSource } from '../sources/video.js';

export interface ScrubberHandle {
  destroy(): void;
}

export function mountVideoScrubber(
  el: HTMLElement,
  getSource: () => VideoSource | null,
  onSeek: () => void,
): ScrubberHandle {
  el.innerHTML = `<input type="range" id="video-scrub-input" min="0" max="1" step="0.001" value="0" />`;
  const input = el.querySelector('#video-scrub-input') as HTMLInputElement;

  let dragging = false;
  input.addEventListener('pointerdown', () => { dragging = true; });
  input.addEventListener('pointerup',   () => { dragging = false; });

  input.addEventListener('input', () => {
    const src = getSource();
    if (!src) return;
    input.max = String(src.duration || 1);
    src.seek(parseFloat(input.value)).then(onSeek);
  });

  const pollId = window.setInterval(() => {
    if (dragging) return;
    const src = getSource();
    if (!src) return;
    input.max   = String(src.duration || 1);
    input.value = String(src.getCurrentTime());
  }, 150);

  return {
    destroy() {
      window.clearInterval(pollId);
    },
  };
}
```

- [ ] **Step 2: Verify the build succeeds**

Run: `pnpm --filter studio build`
Expected: succeeds with no TypeScript errors (unused-file compile check — Task 5 wires it in).

- [ ] **Step 3: Commit**

```bash
git add packages/studio/src/ui/video-scrubber.ts
git commit -m "feat(studio): add video scrubber UI component"
```

---

### Task 5: Wire VIDEO source into `main.ts`

**Files:**
- Modify: `packages/studio/index.html`
- Modify: `packages/studio/src/main.ts`

**Interfaces:**
- Consumes: `createVideoSource`, `openVideoPicker`, `VideoSource` (Task 1); `SourceMode` including `'video'` (Task 2); `renderCurrentFrame` (Task 3); `mountVideoScrubber` (Task 4).
- Produces: nothing consumed by later tasks — this is the final task, and the feature is fully working after it.

- [ ] **Step 1: Add the scrubber container to `packages/studio/index.html`**

Change:
```html
    <div class="display-wrap">
      <canvas id="display"></canvas>
      <div class="scanlines"></div>
      <span class="badge" id="rec-badge">PREVIEW</span>
    </div>
```
to:
```html
    <div class="display-wrap">
      <canvas id="display"></canvas>
      <div class="scanlines"></div>
      <span class="badge" id="rec-badge">PREVIEW</span>
      <div class="video-scrub-wrap" id="video-scrub-wrap" style="display:none"></div>
    </div>
```

- [ ] **Step 2: Import the new modules in `packages/studio/src/main.ts`**

Change:
```ts
import { initLoop, setSource, startLoop } from './loop.js';
import { createLottieSource, openLottiePicker } from './sources/lottie.js';
import type { LottieSource } from './sources/lottie.js';
import { mountTextUI, createTextSource } from './sources/text.js';
import { mountGenUI, createGenSource } from './sources/gen.js';
import { createCameraSource } from './sources/camera.js';
```
to:
```ts
import { initLoop, setSource, startLoop, renderCurrentFrame } from './loop.js';
import { createLottieSource, openLottiePicker } from './sources/lottie.js';
import type { LottieSource } from './sources/lottie.js';
import { mountTextUI, createTextSource } from './sources/text.js';
import { mountGenUI, createGenSource } from './sources/gen.js';
import { createCameraSource } from './sources/camera.js';
import { createVideoSource, openVideoPicker } from './sources/video.js';
import type { VideoSource } from './sources/video.js';
import { mountVideoScrubber } from './ui/video-scrubber.js';
```

- [ ] **Step 3: Track the active video source, alongside the existing camera tracking**

Change:
```ts
let activeCameraSource: LottieSource | null = null;

function stopCamera() {
  activeCameraSource?.destroy();
  activeCameraSource = null;
}
```
to:
```ts
let activeCameraSource: LottieSource | null = null;
let activeVideoSource:  VideoSource  | null = null;

function stopCamera() {
  activeCameraSource?.destroy();
  activeCameraSource = null;
}

function stopVideo() {
  activeVideoSource?.destroy();
  activeVideoSource = null;
}
```

- [ ] **Step 4: Extend the mode-switch effect to stop video when leaving VIDEO mode**

Change:
```ts
sourceAtom.subscribe(mode => {
  if (mode !== 'camera') stopCamera();
  textContainer.remove();
```
to:
```ts
sourceAtom.subscribe(mode => {
  if (mode !== 'camera') stopCamera();
  if (mode !== 'video') stopVideo();
  textContainer.remove();
```

- [ ] **Step 5: Show/hide the scrubber bar based on source mode**

Add this block right after the `sourceAtom.subscribe(mode => { ... });` block that was just modified in Step 4 (i.e., after its closing `});`):

```ts
const videoScrubWrap = document.getElementById('video-scrub-wrap')!;
sourceAtom.subscribe(mode => {
  videoScrubWrap.style.display = mode === 'video' ? 'block' : 'none';
});
mountVideoScrubber(videoScrubWrap, () => activeVideoSource, renderCurrentFrame);
```

- [ ] **Step 6: Add `loadVideoFile`, next to the existing `loadLottieFile`**

Add this function right after `loadLottieFile`'s closing `}` (the function defined around the existing `async function loadLottieFile(file: File) { ... }`):

```ts
async function loadVideoFile(file: File) {
  hint.style.display = 'none';
  document.getElementById('rec-badge')!.textContent = 'LOADING…';
  try {
    const { w, h } = resolutionAtom.get();
    stopVideo();
    const src = await createVideoSource(file, w, h);
    activeVideoSource = src;
    src.setPlaybackRate(paramsAtom.get().speed);
    setSource(src);
    document.getElementById('rec-badge')!.textContent = src.filename;
  } catch (err) {
    console.error('Failed to load video:', err);
    document.getElementById('rec-badge')!.textContent = 'ERROR — invalid file';
    hint.style.display = 'flex';
  }
}
```

- [ ] **Step 7: Extend the click-to-open-picker handler to cover VIDEO mode**

Change:
```ts
// Click anywhere on display-wrap to open file picker (Lottie mode only)
displayWrap.addEventListener('click', async (e) => {
  if (sourceAtom.get() !== 'lottie') return;
  if ((e.target as HTMLElement).closest('button, input')) return;
  const file = await openLottiePicker();
  if (file) loadLottieFile(file);
});
```
to:
```ts
// Click anywhere on display-wrap to open file picker (Lottie or Video mode)
displayWrap.addEventListener('click', async (e) => {
  const mode = sourceAtom.get();
  if (mode !== 'lottie' && mode !== 'video') return;
  if ((e.target as HTMLElement).closest('button, input')) return;
  if (mode === 'lottie') {
    const file = await openLottiePicker();
    if (file) loadLottieFile(file);
  } else {
    const file = await openVideoPicker();
    if (file) loadVideoFile(file);
  }
});
```

- [ ] **Step 8: Extend drag & drop to cover VIDEO mode**

Change:
```ts
displayWrap.addEventListener('drop', e => {
  e.preventDefault();
  displayWrap.style.outline = '';
  const file = e.dataTransfer?.files[0];
  if (file && sourceAtom.get() === 'lottie') loadLottieFile(file);
});
```
to:
```ts
displayWrap.addEventListener('drop', e => {
  e.preventDefault();
  displayWrap.style.outline = '';
  const file = e.dataTransfer?.files[0];
  if (!file) return;
  const mode = sourceAtom.get();
  if (mode === 'lottie') loadLottieFile(file);
  else if (mode === 'video') loadVideoFile(file);
});
```

- [ ] **Step 9: Make the load-hint mode-aware (Lottie or Video text)**

Change:
```ts
hint.innerHTML = `
  <div style="font-size:28px;opacity:0.3">▼</div>
  <div>Click or drop a .lottie / .json file</div>
`;
displayWrap.appendChild(hint);
```
to:
```ts
function updateHintText() {
  hint.innerHTML = sourceAtom.get() === 'video'
    ? `<div style="font-size:28px;opacity:0.3">▼</div><div>Click or drop a video file</div>`
    : `<div style="font-size:28px;opacity:0.3">▼</div><div>Click or drop a .lottie / .json file</div>`;
}
updateHintText();
sourceAtom.subscribe(updateHintText);
displayWrap.appendChild(hint);
```

- [ ] **Step 10: Update the hint-visibility effect to also cover VIDEO mode (no file loaded yet)**

Change:
```ts
// Show hint only in lottie mode with no file loaded
sourceAtom.subscribe(mode => {
  hint.style.display = mode === 'lottie' && !currentLottieFilename ? 'flex' : 'none';
});
```
to:
```ts
// Show hint only in lottie/video mode with no file loaded yet
sourceAtom.subscribe(mode => {
  const noFileYet = mode === 'lottie' ? !currentLottieFilename : !activeVideoSource;
  hint.style.display = (mode === 'lottie' || mode === 'video') && noFileYet ? 'flex' : 'none';
});
```

- [ ] **Step 11: Make the global transport play/pause actually control the active video, and sync speed changes**

Change:
```ts
mountTransport(document.getElementById('section-transport')!, {
  onPlay:  () => playingAtom.set(true),
  onPause: () => playingAtom.set(false),
```
to:
```ts
mountTransport(document.getElementById('section-transport')!, {
  onPlay:  () => { playingAtom.set(true);  activeVideoSource?.play();  },
  onPause: () => { playingAtom.set(false); activeVideoSource?.pause(); },
```

Then, after the `paramsSection.addEventListener('dial-change', ...)` block (added in earlier work, ends with its closing `});`), add:

```ts
// Keep video playback rate in sync with the speed dial
paramsAtom.subscribe(p => {
  activeVideoSource?.setPlaybackRate(p.speed);
});
```

- [ ] **Step 12: Extend resolution-change reload to cover VIDEO mode**

Change:
```ts
resolutionAtom.subscribe(() => {
  const mode = sourceAtom.get();
  if (mode === 'lottie' && currentLottieFile) {
    loadLottieFile(currentLottieFile);
  } else if (mode === 'camera') {
    startCamera();
  } else if (mode === 'gen') {
```
to:
```ts
resolutionAtom.subscribe(() => {
  const mode = sourceAtom.get();
  if (mode === 'lottie' && currentLottieFile) {
    loadLottieFile(currentLottieFile);
  } else if (mode === 'camera') {
    startCamera();
  } else if (mode === 'video' && currentVideoFile) {
    loadVideoFile(currentVideoFile);
  } else if (mode === 'gen') {
```

This references a new `currentVideoFile` variable — add it next to the existing `currentLottieFile` declaration:

Change:
```ts
// Keep reference to current lottie File for resolution changes
let currentLottieFile: File | undefined;
```
to:
```ts
// Keep reference to current lottie File for resolution changes
let currentLottieFile: File | undefined;
let currentVideoFile:  File | undefined;
```

And record it inside `loadVideoFile` (from Step 6) — change:
```ts
    stopVideo();
    const src = await createVideoSource(file, w, h);
    activeVideoSource = src;
```
to:
```ts
    stopVideo();
    const src = await createVideoSource(file, w, h);
    activeVideoSource = src;
    currentVideoFile   = file;
```

- [ ] **Step 13: Verify the build succeeds**

Run: `pnpm --filter studio build`
Expected: succeeds with no TypeScript errors.

- [ ] **Step 14: Manual check in the dev server**

Run: `pnpm --filter studio dev`, open the printed local URL, switch SOURCE to VIDEO, click the display (or drag a small video file onto it), confirm: the video loads and plays looping; the global ▶/⏸ button actually starts/stops the video (not just the render loop — visually confirm the video motion itself stops, not just the ASCII/SHAPES redraw); the scrubber bar appears at the bottom of the display only in VIDEO mode, dragging it while paused updates the rendered frame immediately, and it tracks playback position while playing. Stop the dev server when done.

- [ ] **Step 15: Commit**

```bash
git add packages/studio/index.html packages/studio/src/main.ts
git commit -m "feat(studio): wire VIDEO source into main.ts (load, play/pause, scrubber)"
```
