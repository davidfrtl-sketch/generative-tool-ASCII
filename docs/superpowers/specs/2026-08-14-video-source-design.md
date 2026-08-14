# Video Source (Studio)

## Context

The reference project ([mgmaik/svg-dither-filter](https://github.com/mgmaik/svg-dither-filter))
supports dropping in a video, filtered live frame by frame. Studio currently has four source
modes (Lottie / Text / Gen / Camera) but no way to load an arbitrary video file. This adds a
fifth source, VIDEO, with real playback controls — play/pause (via the existing global
transport button) and a scrubber to seek to any point — not just live/loop-only playback.

## Scope

- **In scope:** a VIDEO source mode in Studio. Load via the same click-canvas-or-drag-drop
  interaction Lottie already uses. Autoplay + loop by default. The existing global ▶/⏸
  transport button actually plays/pauses the underlying `<video>` element (today it only
  gates the render loop, leaving audio/video elements running silently in the background —
  this source is the first to make that distinction visible, so it must be handled
  correctly). A scrubber overlay on the display canvas, visible only in VIDEO mode, seeks to
  any point and repaints immediately even while paused. `speed` (existing dial) maps to
  `video.playbackRate`.
- **Out of scope:** Player (VIDEO stays Studio-only, consistent with Camera/Text/Gen).
  Trimming/clipping. Audio (video is always muted, matching Camera's approach and the
  ASCII-art use case). Multiple simultaneous videos.

## Data flow

`packages/studio/src/sources/video.ts` (new) exports:

```ts
import type { LottieSource } from './lottie.js';

export interface VideoSource extends LottieSource {
  seek(t: number): Promise<void>;   // jump playback to an exact time, resolves once the frame is ready
  getCurrentTime(): number;         // for the scrubber's live position
  play(): void;
  pause(): void;
}

export function createVideoSource(file: File, w?: number, h?: number): Promise<VideoSource>;
export function openVideoPicker(): Promise<File | null>;
```

`getFrame(_t, _speed)` ignores its arguments (like Camera) — the underlying `<video>` element
drives its own position, either by playing in real time or by an explicit `seek()` call from
the scrubber. `duration` is `video.duration` once metadata loads.

## UI

- **SOURCE row** grows from 4 to 5 buttons: LOTTIE / TEXT / GEN / CAM / VIDEO. CSS grid goes
  from `repeat(4, 1fr)` to `repeat(5, 1fr)`.
- **Loading a video:** reuse the exact click-canvas-or-drag-drop flow Lottie already has in
  `main.ts` — extend the mode check from `=== 'lottie'` to `=== 'lottie' || === 'video'`, and
  branch which loader (`loadLottieFile` / `loadVideoFile`) runs based on the current
  `sourceAtom`. The load-hint overlay text becomes mode-aware (`.lottie/.json` vs. a video
  file) instead of being Lottie-only.
- **Scrubber:** a thin overlay bar at the bottom of `.display-wrap` (matching the project's
  minimal TE/Braun chrome — a single range input, no extra decoration), visible only when
  `sourceAtom` is `'video'`. Dragging it calls `videoSource.seek(value)` then immediately
  repaints one frame (so scrubbing while paused shows instant feedback, not just on the next
  RAF tick). While the video plays, the scrubber's position is kept in sync via a lightweight
  poll (not tied into the render loop), skipped while the user is actively dragging it (so
  the poll doesn't fight the drag).
- **Global play/pause:** `main.ts`'s existing `onPlay`/`onPause` transport callbacks, beyond
  setting `playingAtom`, also call `activeVideoSource?.play()` / `.pause()` when a video
  source is active — this is a real behavior fix, not new UI, since today those callbacks
  only ever touch `playingAtom` and never told any underlying media element to actually pause.

## Loop integration

`packages/studio/src/loop.ts` exports a new `renderCurrentFrame(): void` — pulls one frame
from the active source via `getFrame(0, 1)` (args ignored by Camera/Video sources) and paints
it through whichever render mode (ASCII/SHAPES) is currently active, reusing the existing
`tickAscii`/`tickShapes` helpers. This is what the scrubber calls after a seek completes, so a
paused video still shows the newly-sought frame instead of waiting for the next `tick()` (which
does nothing while `playingAtom` is false).

## Testing

No automated test coverage for this feature — consistent with the existing project pattern:
`camera.ts` and `lottie.ts` (real `<video>`/DOM/file-picker interaction) have zero unit tests
today, verified only by build success and manual browser checks. This feature is verified the
same way: `pnpm --filter studio build` succeeding, plus a manual pass in a real browser
(load a video file, confirm play/pause actually starts/stops the video, drag the scrubber
while paused and confirm the frame updates).
