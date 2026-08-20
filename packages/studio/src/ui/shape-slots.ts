import { recolorSvg, rasterizeSvg } from '@gv/core';
import type { ShapeSlot } from '@gv/core';
import { shapeSlotsAtom } from '../state.js';
import { setShapeImages } from '../loop.js';

async function rasterizeAll(slots: ShapeSlot[]): Promise<void> {
  const images = await Promise.all(slots.map(async slot => {
    if (!slot.svg) return null;
    try {
      return await rasterizeSvg(recolorSvg(slot.svg, slot.color));
    } catch {
      return null;
    }
  }));
  setShapeImages(images);
}

function previewMarkup(slot: ShapeSlot): string {
  if (slot.svg) {
    return recolorSvg(slot.svg, slot.color);
  }
  return `<svg viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg"><circle cx="12" cy="12" r="10" fill="${slot.color}"/></svg>`;
}

export function mountShapeSlots(el: HTMLElement): void {
  function render(): void {
    const slots = shapeSlotsAtom.get();
    const filled = slots.filter(s => s.svg).length;
    el.innerHTML = `
      <div class="section-title"><span>SHAPES</span><b>0${filled} / 07</b></div>
      <style>
        .shape-preview svg { width: 100%; height: 100%; display: block; }
        .shape-upload-btn {
          display: flex; align-items: center; justify-content: center;
          width: 28px; height: 22px;
          background: #fff; border: 1px solid #d4d4d0; border-radius: 4px;
          color: #8a8a87; cursor: pointer;
        }
        .shape-upload-btn:hover { border-color: #1a1a1a; color: #1a1a1a; }
        .shape-upload-btn input { position: absolute; width: 1px; height: 1px; opacity: 0; pointer-events: none; }
        .shape-color-btn {
          display: block; width: 22px; height: 22px; border-radius: 50%;
          cursor: pointer; overflow: hidden; position: relative;
          box-shadow: 0 1px 0 #fff inset, 0 -1px 1px rgba(0,0,0,.15) inset, 0 1px 3px rgba(0,0,0,.18);
        }
        .shape-color-btn input {
          position: absolute; inset: -4px; width: calc(100% + 8px); height: calc(100% + 8px);
          border: none; padding: 0; cursor: pointer; appearance: none; -webkit-appearance: none;
        }
      </style>
      <div style="display:grid;grid-template-columns:repeat(4,1fr);gap:8px">
        ${slots.map((slot, i) => `
          <div style="display:flex;flex-direction:column;align-items:center;gap:4px">
            <label style="font-size:9px;color:#8a8a87">TONE ${i + 1}</label>
            <div class="shape-preview" style="width:56px;height:56px;display:flex;align-items:center;justify-content:center;background:#fff;border:1px solid #d4d4d0;border-radius:4px;overflow:hidden">
              ${previewMarkup(slot)}
            </div>
            <div style="display:flex;gap:4px;align-items:center">
              <label class="shape-upload-btn" title="Upload SVG">
                <input type="file" accept=".svg,image/svg+xml" data-slot="${i}" />
                <svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                  <path d="M12 16V4" /><path d="M6 10l6-6 6 6" /><path d="M4 20h16" />
                </svg>
              </label>
              <label class="shape-color-btn" title="Tone colour">
                <input type="color" data-color="${i}" value="${slot.color}" />
              </label>
            </div>
          </div>
        `).join('')}
      </div>
    `;

    el.querySelectorAll<HTMLInputElement>('input[type="file"]').forEach(input => {
      input.addEventListener('change', async (e) => {
        const idx  = parseInt((e.target as HTMLElement).dataset.slot!, 10);
        const file = (e.target as HTMLInputElement).files?.[0];
        if (!file) return;
        const svg = await file.text();
        shapeSlotsAtom.update(prev => {
          const next = [...prev];
          next[idx] = { ...next[idx], svg };
          return next;
        });
        render();
        await rasterizeAll(shapeSlotsAtom.get());
      });
    });

    el.querySelectorAll<HTMLInputElement>('input[type="color"]').forEach(input => {
      input.addEventListener('input', async (e) => {
        const idx   = parseInt((e.target as HTMLElement).dataset.color!, 10);
        const color = (e.target as HTMLInputElement).value;
        shapeSlotsAtom.update(prev => {
          const next = [...prev];
          next[idx] = { ...next[idx], color };
          return next;
        });
        // Update just this slot's preview swatch directly (not a full
        // render()) so we don't recreate the colour <input> mid-drag,
        // which would interrupt the native picker popup.
        const preview = el.querySelectorAll('.shape-preview')[idx];
        if (preview) preview.innerHTML = previewMarkup(shapeSlotsAtom.get()[idx]);
        await rasterizeAll(shapeSlotsAtom.get());
      });
    });
  }

  render();
  rasterizeAll(shapeSlotsAtom.get());
}
