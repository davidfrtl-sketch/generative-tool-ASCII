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
  const hasRecorder = typeof MediaRecorder !== 'undefined';

  el.innerHTML = `
    <div class="section-title"><span>TRANSPORT</span><b>OUT</b></div>
    <div class="transport">
      <button class="t-btn" id="btn-play">▶</button>
      <button class="t-btn rec" id="btn-rec"
        ${!hasRecorder ? 'disabled title="MediaRecorder not supported"' : ''}>●</button>
      <button class="t-btn" id="btn-gif">GIF</button>
      <button class="t-btn export" id="btn-mp4">MP4</button>
    </div>
  `;

  const btnPlay = el.querySelector('#btn-play') as HTMLButtonElement;
  const btnRec  = el.querySelector('#btn-rec')  as HTMLButtonElement;

  el.querySelector('#btn-gif')!.addEventListener('click', cb.onGif);
  el.querySelector('#btn-mp4')!.addEventListener('click', cb.onMp4);

  btnPlay.addEventListener('click', () =>
    playingAtom.get() ? cb.onPause() : cb.onPlay()
  );
  btnRec.addEventListener('click', () =>
    recordingAtom.get() ? cb.onStop() : cb.onRec()
  );

  playingAtom.subscribe(playing => {
    btnPlay.textContent = playing ? '⏸' : '▶';
  });
  recordingAtom.subscribe(recording => {
    btnRec.classList.toggle('active-rec', recording);
  });
}
