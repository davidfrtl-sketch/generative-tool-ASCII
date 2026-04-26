import { genNoise } from '@gv/core';
import type { LottieSource } from './lottie.js';

export type GenPattern = 'noise1' | 'noise2' | 'noise4';

const OCTAVES: Record<GenPattern, number> = { noise1: 1, noise2: 2, noise4: 4 };

export function createGenSource(pattern: GenPattern = 'noise1'): LottieSource {
  const W = 400, H = 300;
  return {
    duration: Infinity,
    filename: `gen:${pattern}`,
    getFrame(t: number, speed: number): ImageData {
      return genNoise(t * speed, { width: W, height: H, scale: 4, octaves: OCTAVES[pattern] });
    },
    destroy() {},
  };
}

export function mountGenUI(
  container: HTMLElement,
  onSource: (src: ReturnType<typeof createGenSource>) => void,
): void {
  const patterns: GenPattern[] = ['noise1', 'noise2', 'noise4'];
  container.innerHTML = `
    <div style="display:flex;flex-direction:column;gap:6px;margin-top:10px">
      ${patterns.map(p => `
        <button class="src-btn" data-pattern="${p}"
          style="text-align:left;padding:8px 10px;width:100%">
          ${p.toUpperCase()} · ${OCTAVES[p]} octave${OCTAVES[p] > 1 ? 's' : ''}
        </button>
      `).join('')}
    </div>
  `;
  container.querySelectorAll('[data-pattern]').forEach(btn => {
    btn.addEventListener('click', () => {
      onSource(createGenSource((btn as HTMLElement).dataset.pattern as GenPattern));
    });
  });
}
