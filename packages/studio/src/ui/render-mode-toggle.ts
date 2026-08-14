import { renderModeAtom } from '../state.js';
import type { RenderMode } from '../state.js';

const MODES: RenderMode[] = ['ascii', 'shapes'];
const LABELS: Record<RenderMode, string> = { ascii: 'ASCII', shapes: 'SHAPES' };

export function mountRenderModeToggle(el: HTMLElement): void {
  const render = () => {
    const current = renderModeAtom.get();
    el.innerHTML = `
      <div class="section-title">
        <span>RENDER</span><b>${LABELS[current]}</b>
      </div>
      <div class="source-row" style="grid-template-columns:repeat(2,1fr)">
        ${MODES.map(m => `
          <div class="src-btn ${m === current ? 'active' : ''}" data-mode="${m}">
            ${LABELS[m]}
          </div>
        `).join('')}
      </div>
    `;
    el.querySelectorAll('.src-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        renderModeAtom.set((btn as HTMLElement).dataset.mode as RenderMode);
      });
    });
  };
  render();
  renderModeAtom.subscribe(render);
}
