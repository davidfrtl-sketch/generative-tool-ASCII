import { describe, it, expect, vi, beforeEach } from 'vitest';

vi.mock('lottie-web', () => ({
  default: {
    loadAnimation: vi.fn(() => ({
      addEventListener: vi.fn((event: string, cb: () => void) => {
        if (event === 'DOMLoaded') setTimeout(cb, 0);
      }),
      goToAndStop: vi.fn(),
      destroy:     vi.fn(),
      frameRate:   30,
      totalFrames: 60,
    })),
  },
}));

global.fetch = vi.fn(async (_url: string) => ({
  ok: true,
  json: async () => ({
    version: 1,
    source: 'lottie',
    params: {
      density: 0.5, contrast: 1.0, charset: 'ascii',
      scale: 1.0, speed: 1.0, jitter: 0, invert: false,
    },
    renderTarget: 'pre',
  }),
})) as any;

beforeEach(() => {
  document.body.innerHTML = '';
  vi.clearAllMocks();
});

describe('AsciiPlayer', () => {
  it('mount populates the target element', async () => {
    document.body.innerHTML = '<div id="ascii"></div>';
    const { mount } = await import('../index.js');
    const handle = await mount('#ascii', {
      lottie: 'test.lottie',
      preset: 'preset.json',
      autoplay: false,
      pauseWhenHidden: false,
    });
    expect(document.getElementById('ascii')!.children.length).toBeGreaterThan(0);
    handle.destroy();
  });

  it('handle exposes play/pause/destroy/setParam', async () => {
    document.body.innerHTML = '<div id="ascii2"></div>';
    const { mount } = await import('../index.js');
    const handle = await mount('#ascii2', {
      lottie: 'test.lottie',
      preset: 'preset.json',
      autoplay: false,
      pauseWhenHidden: false,
    });
    expect(typeof handle.play).toBe('function');
    expect(typeof handle.pause).toBe('function');
    expect(typeof handle.destroy).toBe('function');
    expect(typeof handle.setParam).toBe('function');
    handle.destroy();
  });

  it('returns error handle when mount target missing', async () => {
    const { mount } = await import('../index.js');
    const handle = await mount('#nonexistent', {
      lottie: 'test.lottie',
      preset: 'preset.json',
    });
    expect(typeof handle.play).toBe('function');
  });
});
