import './style.css';
import './ui/rotary-dial.js';
import { mountHeader, updateFPS } from './ui/header.js';
import { mountSourceSelector } from './ui/source-selector.js';
import { mountTransport } from './ui/transport.js';
import { paramsAtom, sourceAtom, playingAtom, recordingAtom } from './state.js';
import { initLoop, setSource, startLoop } from './loop.js';
import { createLottieSource, openLottiePicker } from './sources/lottie.js';
import { mountTextUI, createTextSource } from './sources/text.js';
import { mountGenUI, createGenSource } from './sources/gen.js';

const CHARSET_MAP = ['ascii', 'block', 'binary', 'dots'] as const;

// Header
mountHeader(document.getElementById('header')!);

// Source selector
mountSourceSelector(document.getElementById('section-source')!);

// Source-mode extra UI (text input or gen pattern selector)
const sourceExtraEl  = document.getElementById('section-source')!;
const textContainer  = document.createElement('div');
const genContainer   = document.createElement('div');

sourceAtom.subscribe(mode => {
  textContainer.remove();
  genContainer.remove();
  if (mode === 'text') {
    sourceExtraEl.appendChild(textContainer);
    mountTextUI(textContainer, src => {
      setSource(src);
      document.getElementById('rec-badge')!.textContent = src.filename;
    });
  } else if (mode === 'gen') {
    sourceExtraEl.appendChild(genContainer);
    mountGenUI(genContainer, src => {
      setSource(src);
      document.getElementById('rec-badge')!.textContent = src.filename;
    });
  }
});

// Params section with rotary dials
const paramsSection = document.getElementById('section-params')!;
paramsSection.innerHTML = `
  <div class="section-title"><span>PARAMETERS</span><b>LIVE</b></div>
  <div class="knobs">
    <rotary-dial label="density"  min="0"    max="1"    value="0.62" step="0.01" format="toFixed:2" default="0.62"></rotary-dial>
    <rotary-dial label="contrast" min="0.5"  max="2"    value="1.4"  step="0.05" format="toFixed:2" default="1.4"></rotary-dial>
    <rotary-dial label="charset"  min="0"    max="0.99" value="0.25" step="0.33" format="charset"   default="0.25"></rotary-dial>
    <rotary-dial label="scale"    min="0.25" max="2"    value="0.8"  step="0.05" format="toFixed:2" default="0.8"></rotary-dial>
    <rotary-dial label="speed"    min="0.25" max="4"    value="1"    step="0.25" format="toFixed:2" default="1"></rotary-dial>
    <rotary-dial label="jitter"   min="0"    max="1"    value="0.15" step="0.01" format="toFixed:2" default="0.15"></rotary-dial>
  </div>
`;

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

// Transport (callbacks wired in later tasks)
mountTransport(document.getElementById('section-transport')!, {
  onPlay:  () => playingAtom.set(true),
  onPause: () => playingAtom.set(false),
  onRec:   () => recordingAtom.set(true),
  onStop:  () => recordingAtom.set(false),
  onGif:   () => {},
  onMp4:   () => {},
});

// Display canvas
const displayCanvas = document.getElementById('display') as HTMLCanvasElement;
displayCanvas.width  = 800;
displayCanvas.height = 600;

// Init + start the RAF loop
initLoop(displayCanvas);
startLoop();

// Click display to load a Lottie file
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

export { updateFPS, displayCanvas };
