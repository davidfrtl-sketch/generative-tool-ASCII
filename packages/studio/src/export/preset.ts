import type { AsciiParams } from '@gv/core';
import type { SourceMode } from '../state.js';

export interface PresetV1 {
  version: 1;
  source:  SourceMode;
  lottie?: string;
  params:  AsciiParams;
  renderTarget: 'canvas' | 'pre';
}

export function exportPreset(
  source: SourceMode,
  filename: string | undefined,
  params: AsciiParams,
): void {
  const preset: PresetV1 = {
    version: 1,
    source,
    lottie:       source === 'lottie' ? filename : undefined,
    params,
    renderTarget: 'canvas',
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
