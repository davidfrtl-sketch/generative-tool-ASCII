import { genText } from '@gv/core';
import type { LottieSource } from './lottie.js';

export function createTextSource(text: string): LottieSource {
  const W = 400, H = 300;
  return {
    duration: Infinity,
    filename: `text:"${text}"`,
    getFrame(t: number, _speed: number): ImageData {
      return genText(text, t, { width: W, height: H });
    },
    destroy() {},
  };
}

export function mountTextUI(
  container: HTMLElement,
  onSource: (src: ReturnType<typeof createTextSource>) => void,
): void {
  container.innerHTML = `
    <div style="display:flex;flex-direction:column;gap:8px;margin-top:10px">
      <input id="text-input" type="text" value="ASCII" placeholder="Enter text…"
        style="font-family:'JetBrains Mono',monospace;font-size:12px;padding:6px 8px;
               border:1px solid #d4d4d0;border-radius:6px;background:#fff;width:100%" />
      <button id="text-apply"
        style="padding:8px;background:#1a1a1a;color:#fff;border:none;border-radius:6px;
               font-size:9px;letter-spacing:0.15em;cursor:pointer;font-family:inherit">
        RENDER
      </button>
    </div>
  `;
  const input  = container.querySelector('#text-input')  as HTMLInputElement;
  const button = container.querySelector('#text-apply')  as HTMLButtonElement;
  button.addEventListener('click', () => onSource(createTextSource(input.value || 'ASCII')));
}
