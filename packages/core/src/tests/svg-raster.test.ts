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
    expect(output).toContain('fill="#123456"');
    expect(output).not.toContain('fill:#ffffff');
  });

  it('strips the <style> block and inlines fill so classes cannot collide across documents', () => {
    // Design-tool exports reuse generic class names like "cls-1" across
    // files. If two recolored SVGs with the same class end up in the same
    // live document, a <style> rule from one would repaint the other's
    // shapes too — so recolorSvg must not leave the rule behind.
    const input  =
      '<svg xmlns="http://www.w3.org/2000/svg"><style>.cls-1{fill:#fff;}</style><path class="cls-1" d="M0 0"/></svg>';
    const output = recolorSvg(input, '#123456');
    expect(output).not.toContain('<style>');
    expect(output).not.toContain('class="cls-1"');
    expect(output).toContain('fill="#123456"');
  });

  it('does not duplicate the fill attribute on an element that already has one', () => {
    const input  =
      '<svg xmlns="http://www.w3.org/2000/svg"><style>.cls-1{fill:#fff;}</style><path class="cls-1" fill="red" d="M0 0"/></svg>';
    const output = recolorSvg(input, '#123456');
    expect((output.match(/fill=/g) ?? []).length).toBe(2); // one on <svg> root, one on <path>
    expect(output).toContain('fill="#123456"');
  });

  it('preserves other classes on an element that only partially matches a fill class', () => {
    const input  =
      '<svg xmlns="http://www.w3.org/2000/svg"><style>.cls-1{fill:#fff;}</style><path class="icon cls-1" d="M0 0"/></svg>';
    const output = recolorSvg(input, '#123456');
    expect(output).toContain('class="icon"');
    expect(output).toContain('fill="#123456"');
  });
});
