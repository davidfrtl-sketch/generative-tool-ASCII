import type { LottieSource } from './lottie.js';

// Cap the sampling canvas so getImageData() cost on a large source video
// doesn't tank frame rate — the aspect ratio is preserved, only scale changes.
const MAX_SAMPLE_DIMENSION = 960;

export interface VideoSource extends LottieSource {
  seek(t: number): Promise<void>;
  getCurrentTime(): number;
  play(): void;
  pause(): void;
  setPlaybackRate(rate: number): void;
}

export async function createVideoSource(file: File): Promise<VideoSource> {
  const url = URL.createObjectURL(file);
  const video = document.createElement('video');
  video.src        = url;
  video.muted      = true;
  video.loop       = true;
  video.playsInline = true;

  await new Promise<void>((resolve, reject) => {
    video.onloadedmetadata = () => resolve();
    video.onerror = () => reject(new Error('Video load error'));
  });

  await video.play().catch(() => {});

  // Size the sampling canvas from the video's own dimensions, not a fixed
  // Studio resolution — this is what lets the source's real aspect ratio
  // (16:9, vertical, square, whatever) propagate through renderAscii's
  // aspect-preserving paint instead of being stretched into a foreign box.
  // Downscale (preserving aspect) if the source exceeds MAX_SAMPLE_DIMENSION,
  // so getImageData() on a 4K upload doesn't tank frame rate.
  const nativeW = video.videoWidth  || 640;
  const nativeH = video.videoHeight || 480;
  const scale   = Math.min(1, MAX_SAMPLE_DIMENSION / Math.max(nativeW, nativeH));
  const w = Math.max(1, Math.round(nativeW * scale));
  const h = Math.max(1, Math.round(nativeH * scale));

  const canvas = document.createElement('canvas');
  canvas.width  = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!;

  return {
    duration: video.duration || 0,
    filename: file.name,

    getFrame(_t: number, _speed: number): ImageData | null {
      if (video.readyState < HTMLMediaElement.HAVE_CURRENT_DATA) return null;
      ctx.drawImage(video, 0, 0, w, h);
      return ctx.getImageData(0, 0, w, h);
    },

    seek(t: number): Promise<void> {
      return new Promise(resolve => {
        const onSeeked = () => {
          video.removeEventListener('seeked', onSeeked);
          resolve();
        };
        video.addEventListener('seeked', onSeeked);
        video.currentTime = Math.max(0, Math.min(t, video.duration || t));
      });
    },

    getCurrentTime(): number {
      return video.currentTime;
    },

    play(): void {
      video.play().catch(() => {});
    },

    pause(): void {
      video.pause();
    },

    setPlaybackRate(rate: number): void {
      video.playbackRate = rate;
    },

    destroy() {
      video.pause();
      video.removeAttribute('src');
      video.load();
      URL.revokeObjectURL(url);
    },
  };
}

export function openVideoPicker(): Promise<File | null> {
  return new Promise(resolve => {
    const input = document.createElement('input');
    input.type   = 'file';
    input.accept = 'video/*';
    input.style.cssText = 'position:fixed;left:-9999px;opacity:0;';
    document.body.appendChild(input);

    const cleanup = () => { input.remove(); };

    input.onchange = () => { cleanup(); resolve(input.files?.[0] ?? null); };
    input.oncancel = () => { cleanup(); resolve(null); };
    const timer = setTimeout(() => { cleanup(); resolve(null); }, 60_000);
    input.addEventListener('change', () => clearTimeout(timer), { once: true });

    input.click();
  });
}
