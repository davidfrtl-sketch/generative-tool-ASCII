import type { AsciiParams } from '@gv/core';
import { DEFAULT_PARAMS } from '@gv/core';

export interface MountOptions {
  lottie:           string;
  preset:           string;
  renderTarget?:    'canvas' | 'pre';
  autoplay?:        boolean;
  loop?:            boolean;
  pauseWhenHidden?: boolean;
}

export interface PresetV1 {
  version:      number;
  source:       string;
  lottie?:      string;
  params:       AsciiParams;
  renderTarget: 'canvas' | 'pre';
}

export interface PlayerHandle {
  play():   void;
  pause():  void;
  destroy(): void;
  setParam(name: keyof AsciiParams, value: AsciiParams[keyof AsciiParams]): void;
}

export async function fetchPreset(url: string): Promise<PresetV1> {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Preset fetch failed: ${res.status}`);
  const preset = await res.json() as PresetV1;
  if (preset.version !== 1) {
    console.warn('[AsciiPlayer] Preset version mismatch — using defaults');
    preset.params = { ...DEFAULT_PARAMS, ...preset.params };
  }
  return preset;
}
