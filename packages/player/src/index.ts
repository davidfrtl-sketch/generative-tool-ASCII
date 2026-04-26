import { fetchPreset } from './loader.js';
import { AsciiRenderer } from './renderer.js';
import { attachObserver } from './observer.js';
import type { MountOptions, PlayerHandle } from './loader.js';
import { DEFAULT_PARAMS } from '@gv/core';
import type { AsciiParams } from '@gv/core';

export async function mount(
  selector: string | Element,
  opts: MountOptions,
): Promise<PlayerHandle> {
  const el = typeof selector === 'string'
    ? document.querySelector(selector)
    : selector;
  if (!el) {
    console.error(`[AsciiPlayer] mount target not found: ${String(selector)}`);
    return { play: () => {}, pause: () => {}, destroy: () => {}, setParam: () => {} };
  }

  try {
    const preset = await fetchPreset(opts.preset).catch(() => ({
      version:      1 as const,
      source:       'lottie',
      params:       { ...DEFAULT_PARAMS },
      renderTarget: 'canvas' as const,
    }));

    const renderTarget = opts.renderTarget ?? preset.renderTarget ?? 'canvas';
    const params: AsciiParams = { ...DEFAULT_PARAMS, ...preset.params };

    const renderer = new AsciiRenderer(el, {
      lottieUrl:    opts.lottie,
      params,
      renderTarget,
      loop:         opts.loop ?? true,
    });

    await renderer.load();

    let disconnect: (() => void) | null = null;

    if (opts.pauseWhenHidden !== false) {
      disconnect = attachObserver(el, renderer);
    } else if (opts.autoplay !== false) {
      renderer.play();
    }

    return {
      play:     () => renderer.play(),
      pause:    () => renderer.pause(),
      destroy:  () => { renderer.destroy(); disconnect?.(); },
      setParam: (name, value) => {
        (renderer.params as Record<string, unknown>)[name as string] = value;
      },
    };
  } catch (err) {
    console.error('[AsciiPlayer]', err);
    el.textContent = '[ASCII Player error — check console]';
    return { play: () => {}, pause: () => {}, destroy: () => {}, setParam: () => {} };
  }
}

// UMD global
if (typeof window !== 'undefined') {
  (window as any).AsciiPlayer = { mount };
}
