import { sourceAtom } from '../state.js';
import type { SourceMode } from '../state.js';

const MODES: SourceMode[] = ['lottie', 'text', 'gen'];

export function mountSourceSelector(el: HTMLElement) {
  const render = () => {
    const current = sourceAtom.get();
    el.innerHTML = `
      <div class="section-title">
        <span>SOURCE</span><b>0${MODES.indexOf(current) + 1} / 03</b>
      </div>
      <div class="source-row">
        ${MODES.map(m => `
          <div class="src-btn ${m === current ? 'active' : ''}" data-mode="${m}">
            ${m.toUpperCase()}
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
