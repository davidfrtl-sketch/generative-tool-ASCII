import type { LottieSource } from './lottie.js';

export async function createCameraSource(w = 640, h = 480): Promise<LottieSource> {
  const stream = await navigator.mediaDevices.getUserMedia({
    video: { width: { ideal: w }, height: { ideal: h }, facingMode: 'user' },
    audio: false,
  });

  const video = document.createElement('video');
  video.srcObject  = stream;
  video.muted      = true;
  video.playsInline = true;

  await new Promise<void>((resolve, reject) => {
    video.onloadedmetadata = () => video.play().then(resolve).catch(reject);
    video.onerror = () => reject(new Error('Camera video error'));
  });

  const canvas = document.createElement('canvas');
  canvas.width  = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!;

  return {
    duration: Infinity,
    filename: 'camera',

    getFrame(_t: number, _speed: number): ImageData | null {
      if (video.readyState < HTMLMediaElement.HAVE_CURRENT_DATA) return null;
      ctx.drawImage(video, 0, 0, w, h);
      return ctx.getImageData(0, 0, w, h);
    },

    destroy() {
      stream.getTracks().forEach(t => t.stop());
      video.srcObject = null;
    },
  };
}
