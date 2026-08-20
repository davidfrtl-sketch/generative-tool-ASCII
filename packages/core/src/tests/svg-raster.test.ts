import { describe, it, expect } from 'vitest';
import { recolorSvg } from '../svg-raster.js';

describe('recolorSvg', () => {
  it('replaces an existing fill colour', () => {
    const input  = '<svg xmlns="http://www.w3.org/2000/svg"><circle fill="red" r="5"/></svg>';
    const output = recolorSvg(input, '#00ff00');
    expect(output).toContain('fill="#00ff00"');
    expect(output).not.toContain('fill="red"');
  });

  it('leaves fill="none" shapes untouched (stroke-only caveat)', () => {
    const input  = '<svg xmlns="http://www.w3.org/2000/svg"><path stroke="blue" fill="none" d="M0 0 L10 10"/></svg>';
    const output = recolorSvg(input, '#00ff00');
    expect(output).toContain('fill="none"');
    expect(output).toContain('stroke="blue"');
  });

  it('adds a fill attribute to a bare svg root with no existing fill', () => {
    const input  = '<svg xmlns="http://www.w3.org/2000/svg"><circle r="5"/></svg>';
    const output = recolorSvg(input, '#123456');
    expect(output).toMatch(/<svg[^>]*\sfill="#123456"/);
  });

  it('recolors multiple shape elements in one document', () => {
    const input  = '<svg xmlns="http://www.w3.org/2000/svg"><circle fill="red" r="5"/><rect fill="blue" width="4" height="4"/></svg>';
    const output = recolorSvg(input, '#ffffff');
    expect((output.match(/fill="#ffffff"/g) ?? []).length).toBeGreaterThanOrEqual(2);
  });

  it('recolors fill set via inline style attribute', () => {
    const input  = '<svg xmlns="http://www.w3.org/2000/svg"><path style="fill:#ffffff;stroke:none" d="M0 0"/></svg>';
    const output = recolorSvg(input, '#123456');
    expect(output).toContain('fill:#123456');
    expect(output).not.toContain('fill:#ffffff');
  });

  it('recolors fill declared via a <style> CSS class block (Figma/Illustrator exports)', () => {
    const input  =
      '<svg xmlns="http://www.w3.org/2000/svg"><style>.a{fill:#ffffff;}</style><path class="a" d="M0 0"/></svg>';
    const output = recolorSvg(input, '#123456');
    expect(output).toContain('fill:#123456');
    expect(output).not.toContain('fill:#ffffff');
  });
});
