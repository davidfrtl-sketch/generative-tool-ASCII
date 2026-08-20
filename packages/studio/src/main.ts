import './style.css';
import './ui/rotary-dial.js';
import { mountHeader, updateFPS } from './ui/header.js';
import { mountSourceSelector } from './ui/source-selector.js';
import { mountTransport } from './ui/transport.js';
import { mountRenderModeToggle } from './ui/render-mode-toggle.js';
import { mountShapeSlots } from './ui/shape-slots.js';
import { paramsAtom, sourceAtom, playingAtom, recordingAtom, resolutionAtom, renderModeAtom, shapeParamsAtom, shapeSlotsAtom, scanlinesAtom, bgColorAtom, fgColorAtom } from './state.js';
import { initLoop, setSource, startLoop, renderCurrentFrame } from './loop.js';
import { createLottieSource, openLottiePicker } from './sources/lottie.js';
import type { LottieSource } from './sources/lottie.js';
import { mountTextUI, createTextSource } from './sources/text.js';
import { mountGenUI, createGenSource } from './sources/gen.js';
import { createCameraSource } from './sources/camera.js';
import { createVideoSource, openVideoPicker } from './sources/video.js';
import type { VideoSource } from './sources/video.js';
import { mountVideoScrubber } from './ui/video-scrubber.js';
import { exportPreset, _download } from './export/preset.js';
import { startRecording } from './export/recorder.js';
import { convertToGif, convertToMp4 } from './export/ffmpeg.js';
import type { RecorderHandle } from './export/recorder.js';

const CHARSET_MAP = ['ascii', 'block', 'binary', 'dots'] as const;

// Header
mountHeader(document.getElementById('header')!);

// CRT scanline overlay toggle
const scanlinesEl = document.querySelector('.scanlines') as HTMLElement;
scanlinesEl.style.display = scanlinesAtom.get() ? 'block' : 'none';
scanlinesAtom.subscribe(on => {
  scanlinesEl.style.display = on ? 'block' : 'none';
});

// Preview box background colour — drives the --display CSS var (used by
// .display-wrap's own background, visible in any letterbox gap and before
// a source is loaded) so it matches whatever the canvas itself is painted with.
document.documentElement.style.setProperty('--display', bgColorAtom.get());
bgColorAtom.subscribe(color => {
  document.documentElement.style.setProperty('--display', color);
});

// Source selector
mountSourceSelector(document.getElementById('section-source')!);
mountRenderModeToggle(document.getElementById('section-render-mode')!);

const shapesSection = document.getElementById('section-shapes')!;
mountShapeSlots(shapesSection);
shapesSection.classList.toggle('disabled', renderModeAtom.get() !== 'shapes');
renderModeAtom.subscribe(mode => {
  shapesSection.classList.toggle('disabled', mode !== 'shapes');
});

// Source-mode extra UI (text input or gen pattern selector)
const sourceExtraEl  = document.getElementById('section-source')!;
const textContainer  = document.createElement('div');
const genContainer   = document.createElement('div');

let activeCameraSource: LottieSource | null = null;
let activeVideoSource:  VideoSource  | null = null;
let videoLoadGen = 0;

function stopCamera() {
  activeCameraSource?.destroy();
  activeCameraSource = null;
}

function stopVideo() {
  activeVideoSource?.destroy();
  activeVideoSource = null;
}

async function startCamera() {
  stopCamera();
  const badge = document.getElementById('rec-badge')!;
  badge.textContent = 'CAM…';
  try {
    const { w, h } = resolutionAtom.get();
    const src = await createCameraSource(w, h);
    activeCameraSource = src;
    setSource(src);
    badge.textContent = 'CAMERA';
  } catch {
    badge.textContent = 'CAM ERROR';
  }
}

sourceAtom.subscribe(mode => {
  if (mode !== 'camera') stopCamera();
  if (mode !== 'video') stopVideo();
  textContainer.remove();
  genContainer.remove();
  if (mode === 'text') {
    sourceExtraEl.appendChild(textContainer);
    mountTextUI(textContainer, text => {
      const { w, h } = resolutionAtom.get();
      const src = createTextSource(text, w, h);
      setSource(src);
      document.getElementById('rec-badge')!.textContent = src.filename;
    });
  } else if (mode === 'gen') {
    sourceExtraEl.appendChild(genContainer);
    mountGenUI(genContainer, (pattern) => {
      const { w, h } = resolutionAtom.get();
      const src = createGenSource(pattern, w, h);
      setSource(src);
      document.getElementById('rec-badge')!.textContent = src.filename;
    });
  } else if (mode === 'camera') {
    startCamera();
  } else if (mode === 'video' && currentVideoFile) {
    loadVideoFile(currentVideoFile);
  }
});

const videoScrubWrap = document.getElementById('video-scrub-wrap')!;
sourceAtom.subscribe(mode => {
  videoScrubWrap.style.display = mode === 'video' ? 'block' : 'none';
});
mountVideoScrubber(videoScrubWrap, () => activeVideoSource, renderCurrentFrame);

// Params section with rotary dials — mode-aware (ASCII vs SHAPES)
const paramsSection = document.getElementById('section-params')!;

function renderParamsSection(): void {
  if (renderModeAtom.get() === 'ascii') {
    const p = paramsAtom.get();
    paramsSection.innerHTML = `
      <div class="section-title"><span>PARAMETERS</span><b>LIVE</b></div>
      <div class="knobs">
        <rotary-dial label="density"    min="0"    max="1"    value="${p.density}"    step="0.01" format="toFixed:2" default="0.62"></rotary-dial>
        <rotary-dial label="contrast"   min="0.5"  max="2"    value="${p.contrast}"   step="0.05" format="toFixed:2" default="1.4"></rotary-dial>
        <rotary-dial label="charset"    min="0"    max="0.99" value="${CHARSET_MAP.indexOf(p.charset) / 3}" step="0.33" format="charset"   default="0.25"></rotary-dial>
        <rotary-dial label="scale"      min="0.25" max="2"    value="${p.scale}"      step="0.05" format="toFixed:2" default="0.8"></rotary-dial>
        <rotary-dial label="speed"      min="0.25" max="4"    value="${p.speed}"      step="0.25" format="toFixed:2" default="1"></rotary-dial>
        <rotary-dial label="jitter"     min="0"    max="1"    value="${p.jitter}"     step="0.01" format="toFixed:2" default="0.15"></rotary-dial>
        <rotary-dial label="line-h"     min="1"    max="3"    value="${p.lineHeight}" step="0.1"  format="toFixed:1" default="2"></rotary-dial>
        <rotary-dial label="font"       min="0"    max="0.99" value="${p.fontIndex}"  step="0.33" format="font"      default="0"></rotary-dial>
        <div style="display:flex;flex-direction:column;align-items:center;gap:6px">
          <label style="
            width:56px;height:56px;border-radius:50%;cursor:pointer;display:block;overflow:hidden;position:relative;
            box-shadow:0 1px 0 #fff inset,0 -1px 2px rgba(0,0,0,.15) inset,0 2px 4px rgba(0,0,0,.18);
          ">
            <input id="ascii-bg-color" type="color" value="${bgColorAtom.get()}" style="
              position:absolute;inset:-6px;width:calc(100% + 12px);height:calc(100% + 12px);
              border:none;padding:0;cursor:pointer;appearance:none;-webkit-appearance:none;
            " />
          </label>
          <span style="font-size:9px;text-transform:uppercase;letter-spacing:0.16em;color:#8a8a87">bg</span>
          <span id="ascii-bg-value" style="font-family:'JetBrains Mono',monospace;font-size:10px;color:#1a1a1a">${bgColorAtom.get()}</span>
        </div>
        <div style="display:flex;flex-direction:column;align-items:center;gap:6px">
          <label style="
            width:56px;height:56px;border-radius:50%;cursor:pointer;display:block;overflow:hidden;position:relative;
            box-shadow:0 1px 0 #fff inset,0 -1px 2px rgba(0,0,0,.15) inset,0 2px 4px rgba(0,0,0,.18);
          ">
            <input id="ascii-fg-color" type="color" value="${fgColorAtom.get()}" style="
              position:absolute;inset:-6px;width:calc(100% + 12px);height:calc(100% + 12px);
              border:none;padding:0;cursor:pointer;appearance:none;-webkit-appearance:none;
            " />
          </label>
          <span style="font-size:9px;text-transform:uppercase;letter-spacing:0.16em;color:#8a8a87">char</span>
          <span id="ascii-fg-value" style="font-family:'JetBrains Mono',monospace;font-size:10px;color:#1a1a1a">${fgColorAtom.get()}</span>
        </div>
      </div>
    `;
    paramsSection.querySelector('#ascii-bg-color')!.addEventListener('input', (e) => {
      const value = (e.target as HTMLInputElement).value;
      bgColorAtom.set(value);
      paramsSection.querySelector('#ascii-bg-value')!.textContent = value;
    });
    paramsSection.querySelector('#ascii-fg-color')!.addEventListener('input', (e) => {
      const value = (e.target as HTMLInputElement).value;
      fgColorAtom.set(value);
      paramsSection.querySelector('#ascii-fg-value')!.textContent = value;
    });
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
      <rotary-dial label="single"    min="0" max="6"   value="${sp.singleShapeIndex}" step="1" format="toFixed:0" default="0"></rotary-dial>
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
      if (label === 'single')    next.singleShapeIndex = Math.round(value);
      return next;
    });
  }
});

// Keep video playback rate in sync with the speed dial
paramsAtom.subscribe(p => {
  activeVideoSource?.setPlaybackRate(p.speed);
});

// Export state
let recHandle: RecorderHandle | null = null;
let pendingFormat: 'gif' | 'mp4' | null = null;
let currentLottieFilename: string | undefined;

// Display canvas (declared early so transport callbacks can reference it)
const displayCanvas = document.getElementById('display') as HTMLCanvasElement;
displayCanvas.width  = 800;
displayCanvas.height = 600;

// Transport
mountTransport(document.getElementById('section-transport')!, {
  onPlay:  () => { playingAtom.set(true);  activeVideoSource?.play();  },
  onPause: () => { playingAtom.set(false); activeVideoSource?.pause(); },
  onRec: () => {
    pendingFormat = null;
    recordingAtom.set(true);
    recHandle = startRecording(displayCanvas);
  },
  onStop: async () => {
    recordingAtom.set(false);
    if (!recHandle) return;
    const blob = await recHandle.stop();
    recHandle = null;
    if (pendingFormat === 'gif') {
      try {
        _download(await convertToGif(blob), 'ascii-export.gif');
      } catch { _download(blob, 'ascii-capture.webm'); }
    } else if (pendingFormat === 'mp4') {
      try {
        _download(await convertToMp4(blob), 'ascii-export.mp4');
      } catch { _download(blob, 'ascii-capture.webm'); }
    } else {
      _download(blob, 'ascii-capture.webm');
    }
    pendingFormat = null;
  },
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
});

// Export Preset button
const exportBtn = document.createElement('button');
exportBtn.className = 't-btn';
exportBtn.style.cssText = 'grid-column:1/-1;margin-top:6px;';
exportBtn.textContent = 'EXPORT PRESET';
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
document.getElementById('section-transport')!.appendChild(exportBtn);

// Init + start the RAF loop
initLoop(displayCanvas);
startLoop();

// Hint overlay shown when no source is loaded
const displayWrap = displayCanvas.parentElement!;
const hint = document.createElement('div');
hint.id = 'load-hint';
hint.style.cssText = `
  position:absolute;inset:0;display:flex;flex-direction:column;
  align-items:center;justify-content:center;gap:10px;
  color:#8a8a87;font-size:10px;letter-spacing:0.18em;text-transform:uppercase;
  pointer-events:none;user-select:none;
`;
function updateHintText() {
  hint.innerHTML = sourceAtom.get() === 'video'
    ? `<div style="font-size:28px;opacity:0.3">▼</div><div>Click or drop a video file</div>`
    : `<div style="font-size:28px;opacity:0.3">▼</div><div>Click or drop a .lottie / .json file</div>`;
}
updateHintText();
sourceAtom.subscribe(updateHintText);
displayWrap.appendChild(hint);

// Keep reference to current lottie File for resolution changes
let currentLottieFile: File | undefined;
let currentVideoFile:  File | undefined;

async function loadLottieFile(file: File) {
  hint.style.display = 'none';
  document.getElementById('rec-badge')!.textContent = 'LOADING…';
  try {
    const { w, h } = resolutionAtom.get();
    const src = await createLottieSource(file, w, h);
    currentLottieFile = file;
    currentLottieFilename = src.filename;
    setSource(src);
    document.getElementById('rec-badge')!.textContent = src.filename;
  } catch (err) {
    console.error('Failed to load Lottie:', err);
    document.getElementById('rec-badge')!.textContent = 'ERROR — invalid file';
    hint.style.display = 'flex';
  }
}

async function loadVideoFile(file: File) {
  const gen = ++videoLoadGen;
  hint.style.display = 'none';
  document.getElementById('rec-badge')!.textContent = 'LOADING…';
  try {
    stopVideo();
    const src = await createVideoSource(file);
    if (gen !== videoLoadGen || sourceAtom.get() !== 'video') {
      src.destroy();
      return;
    }
    activeVideoSource = src;
    currentVideoFile   = file;
    src.setPlaybackRate(paramsAtom.get().speed);
    setSource(src);
    document.getElementById('rec-badge')!.textContent = src.filename;
  } catch (err) {
    console.error('Failed to load video:', err);
    document.getElementById('rec-badge')!.textContent = 'ERROR — invalid file';
    hint.style.display = 'flex';
  }
}

// Click anywhere on display-wrap to open file picker (Lottie or Video mode)
displayWrap.addEventListener('click', async (e) => {
  const mode = sourceAtom.get();
  if (mode !== 'lottie' && mode !== 'video') return;
  if ((e.target as HTMLElement).closest('button, input, .video-scrub-wrap')) return;
  if (mode === 'lottie') {
    const file = await openLottiePicker();
    if (file) loadLottieFile(file);
  } else {
    const file = await openVideoPicker();
    if (file) loadVideoFile(file);
  }
});

// Drag & drop support
displayWrap.addEventListener('dragover', e => { e.preventDefault(); displayWrap.style.outline = '2px dashed #ff5b1f'; });
displayWrap.addEventListener('dragleave', () => { displayWrap.style.outline = ''; });
displayWrap.addEventListener('drop', e => {
  e.preventDefault();
  displayWrap.style.outline = '';
  const file = e.dataTransfer?.files[0];
  if (!file) return;
  const mode = sourceAtom.get();
  if (mode === 'lottie') loadLottieFile(file);
  else if (mode === 'video') loadVideoFile(file);
});

// Show hint only in lottie/video mode with no file loaded yet
sourceAtom.subscribe(mode => {
  const noFileYet = mode === 'lottie' ? !currentLottieFilename : !activeVideoSource;
  hint.style.display = (mode === 'lottie' || mode === 'video') && noFileYet ? 'flex' : 'none';
});

// Reload current source when resolution changes
resolutionAtom.subscribe(() => {
  const mode = sourceAtom.get();
  if (mode === 'lottie' && currentLottieFile) {
    loadLottieFile(currentLottieFile);
  } else if (mode === 'camera') {
    startCamera();
  } else if (mode === 'gen') {
    // Gen reloads automatically on next getFrame — just update dimensions live
    // by triggering a re-render of the gen UI so new source picks up resolution
    sourceAtom.set('gen');
  }
  // Video keeps its own native aspect/resolution — no reload needed on
  // Studio resolution changes. Text sources update on next RENDER click.
});

// Export HTML button
const exportHtmlBtn = document.createElement('button');
exportHtmlBtn.className = 't-btn';
exportHtmlBtn.style.cssText = 'grid-column:1/-1;margin-top:4px;';
exportHtmlBtn.textContent = 'EXPORT HTML';
exportHtmlBtn.addEventListener('click', () => {
  const ctx = displayCanvas.getContext('2d');
  if (!ctx) return;
  const w = displayCanvas.width, h = displayCanvas.height;
  if (w === 0 || h === 0) return;
  // Capture current frame as data URL
  const dataUrl = displayCanvas.toDataURL('image/png');
  const html = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<title>ASCII Export</title>
<style>
  body { margin:0; background:#1a1a1a; display:grid; place-items:center; min-height:100vh; }
  img  { image-rendering:pixelated; max-width:100%; }
</style>
</head>
<body>
  <img src="${dataUrl}" width="${w}" height="${h}" alt="ASCII art export">
</body>
</html>`;
  _download(new Blob([html], { type: 'text/html' }), 'ascii-export.html');
});
document.getElementById('section-transport')!.appendChild(exportHtmlBtn);

export { updateFPS, displayCanvas };
