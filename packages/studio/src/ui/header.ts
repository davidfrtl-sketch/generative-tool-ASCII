import { sourceAtom, recordingAtom } from '../state.js';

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
        <span>OUT <b>LIVE</b></span>
        ${rec ? '<span class="rec-indicator">● REC</span>' : ''}
      </div>
    `;
  };
  render();
  sourceAtom.subscribe(render);
  recordingAtom.subscribe(render);
}

export function updateFPS(fps: number) {
  const el = document.getElementById('fps-display');
  if (el) el.innerHTML = `FPS <b>${fps.toFixed(0)}</b>`;
}
