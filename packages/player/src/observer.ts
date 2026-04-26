import type { AsciiRenderer } from './renderer.js';

export function attachObserver(el: Element, renderer: AsciiRenderer): () => void {
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    renderer.play();
    // Render first frame then stop
    setTimeout(() => renderer.pause(), 150);
    return () => {};
  }

  const io = new IntersectionObserver(entries => {
    for (const entry of entries) {
      if (entry.isIntersecting) renderer.play();
      else                      renderer.pause();
    }
  }, { threshold: 0.1 });

  io.observe(el);
  return () => io.disconnect();
}
