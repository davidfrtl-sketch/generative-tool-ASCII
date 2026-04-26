import { playingAtom, recordingAtom } from '../state.js';

export interface TransportCallbacks {
  onPlay:   () => void;
  onPause:  () => void;
  onRec:    () => void;
  onStop:   () => void;
  onGif:    () => void;
  onMp4:    () => void;
}

export function mountTransport(el: HTMLElement, cb: TransportCallbacks) {
  const render = () => {
    const playing   = playingAtom.get();
    const recording = recordingAtom.get();
    const hasRecorder = typeof MediaRecorder !== 'undefined';
    el.innerHTML = `
      <div class="section-title"><span>TRANSPORT</span><b>OUT</b></div>
      <div class="transport">
        <button class="t-btn" id="btn-play">${playing ? '⏸' : '▶'}</button>
        <button class="t-btn rec ${recording ? 'active-rec' : ''}" id="btn-rec"
          ${!hasRecorder ? 'disabled title="MediaRecorder not supported"' : ''}>●</button>
        <button class="t-btn" id="btn-gif">GIF</button>
        <button class="t-btn export" id="btn-mp4">MP4</button>
      </div>
    `;
    el.querySelector('#btn-play')!.addEventListener('click', () =>
      playing ? cb.onPause() : cb.onPlay()
    );
    el.querySelector('#btn-rec')!.addEventListener('click', () =>
      recording ? cb.onStop() : cb.onRec()
    );
    el.querySelector('#btn-gif')!.addEventListener('click', cb.onGif);
    el.querySelector('#btn-mp4')!.addEventListener('click', cb.onMp4);
  };
  render();
  playingAtom.subscribe(render);
  recordingAtom.subscribe(render);
}
