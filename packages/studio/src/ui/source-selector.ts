import { sourceAtom } from '../state.js';
import type { SourceMode } from '../state.js';

const MODES: SourceMode[] = ['lottie', 'text', 'gen', 'camera', 'video'];
const LABELS: Record<SourceMode, string> = {
  lottie:  'LOTTIE',
  text:    'TEXT',
  gen:     'GEN',
  camera:  'CAM',
  video:   'VIDEO',
};

export function mountSourceSelector(el: HTMLElement) {
  const render = () => {
    const current = sourceAtom.get();
    const idx     = MODES.indexOf(current) + 1;
    el.innerHTML = `
      <div class="section-title">
        <span>SOURCE</span><b>0${idx} / 0${MODES.length}</b>
      </div>
      <div class="source-row">
        ${MODES.map(m => `
          <div class="src-btn ${m === current ? 'active' : ''}" data-mode="${m}">
            ${LABELS[m]}
          </div>
        `).join('')}
      </div>
    `;
    el.querySelectorAll('.src-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        sourceAtom.set((btn as HTMLElement).dataset.mode as SourceMode);
      });
    });
  };
  render();
  sourceAtom.subscribe(render);
}
