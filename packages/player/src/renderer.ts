import lottie from 'lottie-web';
import type { AnimationItem } from 'lottie-web';
import { renderAscii, paintToCanvas, paintToPre } from '@gv/core';
import type { AsciiParams } from '@gv/core';

export interface RendererOptions {
  lottieUrl:    string;
  params:       AsciiParams;
  renderTarget: 'canvas' | 'pre';
  loop:         boolean;
}

export class AsciiRenderer {
  private anim:      AnimationItem | null = null;
  private hidden:    HTMLDivElement;
  private display:   HTMLCanvasElement | HTMLPreElement;
  private rafId:     number = 0;
  private startTime: number = 0;
  private _playing   = false;
  params:            AsciiParams;
  private opts:      RendererOptions;

  constructor(mount: Element, opts: RendererOptions) {
    this.opts   = opts;
    this.params = { ...opts.params };

    this.hidden = document.createElement('div');
    this.hidden.style.cssText =
      'position:fixed;left:-9999px;top:-9999px;width:400px;height:400px;pointer-events:none;visibility:hidden;';
    document.body.appendChild(this.hidden);

    const wrapper = document.createElement('div');
    wrapper.style.cssText =
      'aspect-ratio:1/1;width:100%;background:#1a1a1a;display:flex;' +
      'align-items:center;justify-content:center;overflow:hidden;';
    mount.appendChild(wrapper);

    if (opts.renderTarget === 'canvas') {
      const canvas = document.createElement('canvas');
      canvas.style.cssText = 'max-width:100%;max-height:100%;display:block;';
      wrapper.appendChild(canvas);
      this.display = canvas;
    } else {
      const pre = document.createElement('pre');
      pre.style.cssText =
        'font-family:"JetBrains Mono",monospace;font-size:9px;line-height:1;' +
        'color:#d8ff3e;margin:0;max-width:100%;max-height:100%;overflow:hidden;';
      wrapper.appendChild(pre);
      this.display = pre;
    }
  }

  async load(): Promise<void> {
    this.anim = lottie.loadAnimation({
      container: this.hidden,
      renderer: 'canvas',
      autoplay: false,
      loop: this.opts.loop,
      path: this.opts.lottieUrl,
      rendererSettings: {
        clearCanvas: true,
        preserveAspectRatio: 'xMidYMid meet',
      },
    });

    await new Promise<void>((resolve, reject) => {
      this.anim!.addEventListener('DOMLoaded', () => resolve());
      this.anim!.addEventListener('error',     () => reject(new Error('Lottie load failed')));
    });
  }

  play(): void {
    if (this._playing) return;
    this._playing  = true;
    this.startTime = performance.now() / 1000;
    this._tick();
  }

  pause(): void {
    this._playing = false;
    cancelAnimationFrame(this.rafId);
  }

  private _tick(): void {
    if (!this._playing || !this.anim) return;
    this.rafId = requestAnimationFrame(() => {
      const now  = performance.now() / 1000;
      const t    = now - this.startTime;
      const fps   = (this.anim as any).frameRate  ?? 30;
      const total = (this.anim as any).totalFrames ?? 60;
      const frame = Math.floor((t * this.params.speed * fps) % total);

      this.anim!.goToAndStop(frame, true);

      const lottieCanvas = this.hidden.querySelector('canvas') as HTMLCanvasElement;
      const lctx = lottieCanvas?.getContext('2d', { willReadFrequently: true });
      if (!lctx) { this._tick(); return; }

      const pixels = lctx.getImageData(0, 0, lottieCanvas.width, lottieCanvas.height);
      const asciiFrame = renderAscii(pixels, this.params);

      if (this.display instanceof HTMLCanvasElement) {
        const fontSize = 9 * this.params.scale;
        const charH    = fontSize * 2;
        const w = Math.max(1, Math.round(asciiFrame.cols * fontSize * 0.6));
        const h = Math.max(1, Math.round(asciiFrame.rows * charH));
        if (this.display.width !== w || this.display.height !== h) {
          this.display.width = w; this.display.height = h;
        }
        const ctx = this.display.getContext('2d')!;
        paintToCanvas(asciiFrame, ctx, {
          font: `${fontSize}px "JetBrains Mono", monospace`,
        });
      } else {
        paintToPre(asciiFrame, this.display as HTMLPreElement);
      }

      this._tick();
    });
  }

  destroy(): void {
    this.pause();
    this.anim?.destroy();
    this.hidden.remove();
  }
}
