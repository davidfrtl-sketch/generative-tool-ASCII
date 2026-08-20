export function recolorSvg(svgMarkup: string, color: string): string {
  // Override every existing fill="..." / fill='...' attribute except an
  // explicit "none" (SVGs that rely on fill="none" for a stroke-only look
  // keep that look).
  let out = svgMarkup
    .replace(/fill="(?!none")[^"]*"/g, `fill="${color}"`)
    .replace(/fill='(?!none')[^']*'/g, `fill='${color}'`);

  // Override fill declared via inline style="fill:...;" (common in exports
  // from design tools), again preserving an explicit "none".
  out = out.replace(/(style="[^"]*?fill\s*:\s*)(?!none\b)[^;"]+/g, `$1${color}`);
  out = out.replace(/(style='[^']*?fill\s*:\s*)(?!none\b)[^;']+/g, `$1${color}`);

  // Override fill declared inside <style> CSS blocks via classes/selectors —
  // these take precedence over an inherited/presentation fill attribute.
  out = out.replace(/(<style[\s\S]*?<\/style>)/gi, block =>
    block.replace(/(fill\s*:\s*)(?!none\b)[^;}"']+/g, `$1${color}`)
  );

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
