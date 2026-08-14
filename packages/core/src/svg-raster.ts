export function recolorSvg(svgMarkup: string, color: string): string {
  // Override every existing fill="..." attribute except an explicit "none"
  // (SVGs that rely on fill="none" for a stroke-only look keep that look).
  let out = svgMarkup.replace(/fill="(?!none")[^"]*"/g, `fill="${color}"`);

  // If the root <svg> tag has no fill attribute at all, add one so any
  // shape relying on fill inheritance also picks up the color.
  if (!/<svg[^>]*\sfill=/.test(out)) {
    out = out.replace(/<svg([^>]*)>/, `<svg$1 fill="${color}">`);
  }

  return out;
}

export function rasterizeSvg(svgMarkup: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const blob = new Blob([svgMarkup], { type: 'image/svg+xml' });
    const url  = URL.createObjectURL(blob);
    const img  = new Image();
    img.onload  = () => { URL.revokeObjectURL(url); resolve(img); };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('Failed to rasterize SVG')); };
    img.src = url;
  });
}
