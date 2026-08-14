import type { VideoSource } from '../sources/video.js';

export interface ScrubberHandle {
  destroy(): void;
}

export function mountVideoScrubber(
  el: HTMLElement,
  getSource: () => VideoSource | null,
  onSeek: () => void,
): ScrubberHandle {
  el.innerHTML = `<input type="range" id="video-scrub-input" min="0" max="1" step="0.001" value="0" />`;
  const input = el.querySelector('#video-scrub-input') as HTMLInputElement;

  let dragging = false;
  input.addEventListener('pointerdown', () => { dragging = true; });
  input.addEventListener('pointerup',   () => { dragging = false; });
  input.addEventListener('pointercancel', () => { dragging = false; });
  input.addEventListener('lostpointercapture', () => { dragging = false; });

  input.addEventListener('input', () => {
    const src = getSource();
    if (!src) return;
    input.max = String(src.duration || 1);
    src.seek(parseFloat(input.value)).then(onSeek);
  });

  const pollId = window.setInterval(() => {
    if (dragging) return;
    const src = getSource();
    if (!src) return;
    input.max   = String(src.duration || 1);
    input.value = String(src.getCurrentTime());
  }, 150);

  return {
    destroy() {
      window.clearInterval(pollId);
    },
  };
}
