import { sourceAtom, recordingAtom, resolutionAtom, scanlinesAtom, RESOLUTIONS } from '../state.js';

export function mountHeader(el: HTMLElement) {
  const render = () => {
    const src   = sourceAtom.get().toUpperCase();
    const rec   = recordingAtom.get();
    const res   = resolutionAtom.get();
    const crtOn = scanlinesAtom.get();
    el.innerHTML = `
      <div class="brand">
        <span class="logo"></span>
        <h1>ASCII / 01</h1>
        <span class="sub">generative visuals</span>
      </div>
      <div class="header-meta">
        <span>SRC <b>${src}</b></span>
        <span id="fps-display">FPS <b>–</b></span>
        <span id="res-btn" title="Click to change resolution"
          style="cursor:pointer;user-select:none;border-bottom:1px solid #d4d4d0">
          OUT <b>${res.label}</b>
        </span>
        <span id="crt-btn" title="Toggle scanline overlay"
          style="cursor:pointer;user-select:none;border-bottom:1px solid #d4d4d0">
          CRT <b>${crtOn ? 'ON' : 'OFF'}</b>
        </span>
        ${rec ? '<span class="rec-indicator">● REC</span>' : ''}
      </div>
    `;
    el.querySelector('#res-btn')?.addEventListener('click', () => {
      const idx  = RESOLUTIONS.indexOf(resolutionAtom.get());
      const next = RESOLUTIONS[(idx + 1) % RESOLUTIONS.length];
      resolutionAtom.set(next);
    });
    el.querySelector('#crt-btn')?.addEventListener('click', () => {
      scanlinesAtom.set(!scanlinesAtom.get());
    });
  };
  render();
  sourceAtom.subscribe(render);
  recordingAtom.subscribe(render);
  resolutionAtom.subscribe(render);
  scanlinesAtom.subscribe(render);
}

export function updateFPS(fps: number) {
  const el = document.getElementById('fps-display');
  if (el) el.innerHTML = `FPS <b>${fps.toFixed(0)}</b>`;
}
