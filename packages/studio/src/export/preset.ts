import type { AsciiParams, ShapeParams, ShapeSlot } from '@gv/core';
import type { SourceMode, RenderMode } from '../state.js';

export interface PresetV1 {
  version: 1;
  source:  SourceMode;
  lottie?: string;
  params:  AsciiParams;
  renderTarget: 'canvas' | 'pre';
  renderMode?:  RenderMode;
  shapeParams?: ShapeParams;
  shapeSlots?:  ShapeSlot[];
}

export interface ShapeExtra {
  renderMode:  RenderMode;
  shapeParams: ShapeParams;
  shapeSlots:  ShapeSlot[];
}

export function exportPreset(
  source: SourceMode,
  filename: string | undefined,
  params: AsciiParams,
  shapeExtra?: ShapeExtra,
): void {
  const preset: PresetV1 = {
    version: 1,
    source,
    lottie:       source === 'lottie' ? filename : undefined,
    params,
    renderTarget: 'canvas',
    ...(shapeExtra ? {
      renderMode:  shapeExtra.renderMode,
      shapeParams: shapeExtra.shapeParams,
      shapeSlots:  shapeExtra.shapeSlots,
    } : {}),
  };
  const blob = new Blob([JSON.stringify(preset, null, 2)], { type: 'application/json' });
  _download(blob, 'preset.json');
}

export function _download(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a   = Object.assign(document.createElement('a'), { href: url, download: filename });
  a.click();
  URL.revokeObjectURL(url);
}
