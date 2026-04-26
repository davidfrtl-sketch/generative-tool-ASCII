let cached: { ff: any; fetchFile: (src: Blob) => Promise<Uint8Array> } | null = null;

async function getFFmpeg() {
  if (cached) return cached;
  const { FFmpeg }                   = await import('@ffmpeg/ffmpeg');
  const { fetchFile, toBlobURL }     = await import('@ffmpeg/util');
  const ff = new FFmpeg();
  const baseURL = 'https://unpkg.com/@ffmpeg/core@0.12.6/dist/esm';
  await ff.load({
    coreURL: await toBlobURL(`${baseURL}/ffmpeg-core.js`,   'text/javascript'),
    wasmURL: await toBlobURL(`${baseURL}/ffmpeg-core.wasm`, 'application/wasm'),
  });
  cached = { ff, fetchFile: (src: Blob) => fetchFile(src) };
  return cached;
}

export async function convertToGif(webm: Blob): Promise<Blob> {
  const { ff, fetchFile } = await getFFmpeg();
  await ff.writeFile('input.webm', await fetchFile(webm));
  await ff.exec(['-i', 'input.webm', '-vf', 'fps=15,scale=480:-1:flags=lanczos', 'output.gif']);
  const data = await ff.readFile('output.gif') as Uint8Array<ArrayBuffer>;
  return new Blob([data], { type: 'image/gif' });
}

export async function convertToMp4(webm: Blob): Promise<Blob> {
  const { ff, fetchFile } = await getFFmpeg();
  await ff.writeFile('input.webm', await fetchFile(webm));
  await ff.exec(['-i', 'input.webm', '-c:v', 'libx264', '-preset', 'fast', '-pix_fmt', 'yuv420p', 'output.mp4']);
  const data = await ff.readFile('output.mp4') as Uint8Array<ArrayBuffer>;
  return new Blob([data], { type: 'video/mp4' });
}
