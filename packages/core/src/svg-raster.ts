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

  // Classes styled via a <style> block (e.g. Illustrator/Figma exports use
  // generic names like `.cls-1 { fill: #fff; }`) are global to the whole
  // HTML document once this markup is inserted inline — if two recolored
  // SVGs reuse the same class name (very common, since design tools all
  // start numbering from "cls-1"), the *last* one's <style> block wins for
  // every element with that class, in every SVG on the page. Resolve those
  // classes to an inline fill="" attribute per element instead, and drop
  // the <style> block, so recolored SVGs never collide with each other.
  const classesWithFill = new Set<string>();
  out = out.replace(/<style[^>]*>([\s\S]*?)<\/style>/gi, (_match, css: string) => {
    const classRuleRe = /\.([\w-]+)\s*\{([^}]*)\}/g;
    let ruleMatch: RegExpExecArray | null;
    while ((ruleMatch = classRuleRe.exec(css))) {
      if (/fill\s*:\s*(?!none\b)/.test(ruleMatch[2])) classesWithFill.add(ruleMatch[1]);
    }
    return '';
  });

  if (classesWithFill.size > 0) {
    out = out.replace(/<([a-zA-Z][\w-]*)\s([^>]*?)(\/?)>/g, (full, tag, attrs, selfClose) => {
      const classMatch = attrs.match(/\bclass\s*=\s*"([^"]*)"|\bclass\s*=\s*'([^']*)'/);
      if (!classMatch) return full;
      const classList = (classMatch[1] ?? classMatch[2] ?? '').split(/\s+/).filter(Boolean);
      if (!classList.some((c: string) => classesWithFill.has(c))) return full;

      const remaining = classList.filter((c: string) => !classesWithFill.has(c));
      let newAttrs = attrs.slice(0, classMatch.index) + attrs.slice(classMatch.index! + classMatch[0].length);
      if (remaining.length) newAttrs = `class="${remaining.join(' ')}" ${newAttrs}`;
      if (!/\bfill\s*=/.test(newAttrs)) newAttrs = `fill="${color}" ${newAttrs}`;
      return `<${tag} ${newAttrs.trim()}${selfClose ? ' /' : ''}>`;
    });
  }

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
