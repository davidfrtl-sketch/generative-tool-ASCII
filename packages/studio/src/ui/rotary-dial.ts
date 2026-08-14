const CHARSET_LABELS = ['ASCII', 'BLOCK', 'BINARY', 'DOTS'];
const FONT_LABELS    = ['JB MONO', 'COURIER', 'SF MONO', 'SYSTEM'];

function valueToRotDeg(v: number, min: number, max: number): number {
  const t = (v - min) / (max - min);
  return -135 + t * 270;
}

export class RotaryDial extends HTMLElement {
  private _min     = 0;
  private _max     = 1;
  private _value   = 0.5;
  private _step    = 0.01;
  private _default = 0.5;
  private _label   = '';
  private _format  = 'toFixed:2';
  private _dragStartY  = 0;
  private _dragStartVal = 0;

  static get observedAttributes() {
    return ['min', 'max', 'value', 'step', 'label', 'format', 'default'];
  }

  connectedCallback() {
    this._min     = parseFloat(this.getAttribute('min')     ?? '0');
    this._max     = parseFloat(this.getAttribute('max')     ?? '1');
    this._value   = parseFloat(this.getAttribute('value')   ?? '0.5');
    this._step    = parseFloat(this.getAttribute('step')    ?? '0.01');
    this._default = parseFloat(this.getAttribute('default') ?? String(this._value));
    this._label   = this.getAttribute('label')  ?? '';
    this._format  = this.getAttribute('format') ?? 'toFixed:2';
    this._render();
  }

  private _formatValue(): string {
    const [fn, arg] = this._format.split(':');
    if (fn === 'toFixed') return this._value.toFixed(parseInt(arg ?? '2'));
    if (fn === 'charset') return CHARSET_LABELS[Math.round(this._value * 3)] ?? 'BLOCK';
    if (fn === 'font')    return FONT_LABELS[Math.round(this._value * 3)]    ?? 'JB MONO';
    return String(this._value);
  }

  private _render() {
    const rot = valueToRotDeg(this._value, this._min, this._max);
    this.innerHTML = `
      <div style="display:flex;flex-direction:column;align-items:center;gap:6px">
        <div class="dial-circle" style="
          width:56px;height:56px;border-radius:50%;cursor:ns-resize;position:relative;
          background:radial-gradient(circle at 30% 25%,#fff 0%,#e8e8e4 55%,#c9c9c4 100%);
          box-shadow:0 1px 0 #fff inset,0 -1px 2px rgba(0,0,0,.15) inset,0 2px 4px rgba(0,0,0,.18);
          touch-action:none;
        ">
          <div style="
            position:absolute;top:6px;left:50%;
            width:2px;height:12px;
            background:#1a1a1a;border-radius:2px;
            transform-origin:50% 22px;
            transform:translateX(-50%) rotate(${rot}deg);
            pointer-events:none;
          "></div>
        </div>
        <span style="font-size:9px;text-transform:uppercase;letter-spacing:0.16em;color:#8a8a87">
          ${this._label}
        </span>
        <span style="font-family:'JetBrains Mono',monospace;font-size:10px;color:#1a1a1a">
          ${this._formatValue()}
        </span>
      </div>
    `;
    const circle = this.querySelector('.dial-circle') as HTMLElement;
    circle.addEventListener('mousedown', this._onMouseDown);
    circle.addEventListener('dblclick',  this._onDblClick);
  }

  private _onMouseDown = (e: MouseEvent) => {
    e.preventDefault();
    this._dragStartY   = e.clientY;
    this._dragStartVal = this._value;
    window.addEventListener('mousemove', this._onMouseMove);
    window.addEventListener('mouseup',   this._onMouseUp);
  };

  private _onMouseMove = (e: MouseEvent) => {
    const delta = this._dragStartY - e.clientY;
    const sensitivity = e.shiftKey ? 0.001 : 0.008;
    const range = this._max - this._min;
    const raw   = this._dragStartVal + delta * sensitivity * range;
    const snapped = Math.round(raw / this._step) * this._step;
    this._value = Math.min(this._max, Math.max(this._min, snapped));
    this._render();
    this.dispatchEvent(new CustomEvent('dial-change', {
      bubbles: true,
      detail: { value: this._value, label: this._label },
    }));
  };

  private _onMouseUp = () => {
    window.removeEventListener('mousemove', this._onMouseMove);
    window.removeEventListener('mouseup',   this._onMouseUp);
  };

  private _onDblClick = () => {
    this._value = this._default;
    this._render();
    this.dispatchEvent(new CustomEvent('dial-change', {
      bubbles: true,
      detail: { value: this._value, label: this._label },
    }));
  };

  getValue(): number { return this._value; }
}

customElements.define('rotary-dial', RotaryDial);
