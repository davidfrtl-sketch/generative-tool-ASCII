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
      <style>.shape-preview svg { width: 100%; height: 100%; display: block; }</style>
      <div style="display:grid;grid-template-columns:repeat(4,1fr);gap:8px">
        ${slots.map((slot, i) => `
          <div style="display:flex;flex-direction:column;align-items:center;gap:4px">
            <label style="font-size:9px;color:#8a8a87">TONE ${i + 1}</label>
            <div class="shape-preview" style="width:32px;height:32px;display:flex;align-items:center;justify-content:center;background:#fff;border:1px solid #d4d4d0;border-radius:4px;overflow:hidden">
              ${previewMarkup(slot)}
            </div>
            <input type="file" accept=".svg,image/svg+xml" data-slot="${i}" style="font-size:8px;width:64px" />
            <input type="color" data-color="${i}" value="${slot.color}" style="width:32px;height:20px;border:none;padding:0" />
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
        await rasterizeAll(shapeSlotsAtom.get());
      });
    });
  }

  render();
  rasterizeAll(shapeSlotsAtom.get());
}
