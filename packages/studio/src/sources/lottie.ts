import lottie from 'lottie-web';
import type { AnimationItem } from 'lottie-web';

export interface LottieSource {
  getFrame(t: number, speed: number): ImageData | null;
  destroy(): void;
  readonly duration: number;
  readonly filename: string;
}

export async function createLottieSource(file: File, w = 640, h = 480): Promise<LottieSource> {
  const text = await file.text();
  const animationData = JSON.parse(text);

  const container = document.createElement('div');
  container.style.cssText =
    `position:fixed;left:-9999px;top:-9999px;width:${w}px;height:${h}px;pointer-events:none;visibility:hidden;`;
  document.body.appendChild(container);

  const anim: AnimationItem = lottie.loadAnimation({
    container,
    renderer: 'canvas',
    autoplay: false,
    loop: false,
    animationData,
    rendererSettings: {
      preserveAspectRatio: 'xMidYMid meet',
      clearCanvas: true,
    },
  });

  await new Promise<void>((resolve, reject) => {
    if ((anim as any).isLoaded) { resolve(); return; }
    anim.addEventListener('DOMLoaded', () => resolve());
    anim.addEventListener('error', () => reject(new Error('Lottie load error')));
  });

  const canvas = container.querySelector('canvas') as HTMLCanvasElement;
  const ctx2d   = canvas.getContext('2d', { willReadFrequently: true })!;
  const fps      = anim.frameRate;
  const total    = anim.totalFrames;
  const duration = total / fps;

  let lastFrame = -1;

  return {
    duration,
    filename: file.name,

    getFrame(t: number, speed: number): ImageData | null {
      const adjustedT = (t * speed) % duration;
      const frame     = Math.floor(adjustedT * fps);
      if (frame === lastFrame) return null;
      lastFrame = frame;
      try {
        anim.goToAndStop(frame, true);
        return ctx2d.getImageData(0, 0, canvas.width, canvas.height);
      } catch {
        return null;
      }
    },

    destroy() {
      anim.destroy();
      container.remove();
    },
  };
}

export function openLottiePicker(): Promise<File | null> {
  return new Promise(resolve => {
    const input = document.createElement('input');
    input.type   = 'file';
    input.accept = '.json,.lottie,application/json';
    input.style.cssText = 'position:fixed;left:-9999px;opacity:0;';
    document.body.appendChild(input);

    const cleanup = () => { input.remove(); };

    input.onchange = () => { cleanup(); resolve(input.files?.[0] ?? null); };
    input.oncancel = () => { cleanup(); resolve(null); };
    // Fallback: if neither fires in 60s, resolve null
    const timer = setTimeout(() => { cleanup(); resolve(null); }, 60_000);
    input.addEventListener('change', () => clearTimeout(timer), { once: true });

    input.click();
  });
}
