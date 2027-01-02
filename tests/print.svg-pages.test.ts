/**
 * The printout as SVG pages (React Native Windows' print bridge).
 *
 * The apps' own copies drew at the plan's device pixel ratio (`PRINT_SCALE`,
 * which sizes a bitmap) onto a `viewBox` the size of the page, so a page
 * showed the top-left third of its music, three times too large. Nothing
 * failed: the document was a valid SVG with notes in it.
 */
import { describe, expect, it } from 'vitest';
import { stressScore } from '@sudobility/music_types/test';
import { PRINT_SCALE, PRINT_WIDTH, printPlan } from '@sudobility/music_drawing';
import { printSvgPages } from '../src/print';
import { SvgDrawingContext } from '../src/score';

function plan() {
  const planned = printPlan(stressScore(4, 60));
  if (!planned) throw new Error('no plan');
  expect(planned.pages.length).toBeGreaterThan(1);
  return planned;
}

/** Every element's `matrix(a b c d e f)`. */
function matrices(svg: string): number[][] {
  return [...svg.matchAll(/transform="matrix\(([^)]*)\)"/g)].map(match =>
    match[1]!.split(' ').map(Number)
  );
}

describe('printSvgPages', () => {
  it("is one document a page, each the page's size", () => {
    const planned = plan();
    const pages = printSvgPages(planned);
    const height = Math.round(planned.pageHeight);
    expect(pages).toHaveLength(planned.pages.length);
    for (const page of pages) {
      expect(page.width).toBe(PRINT_WIDTH);
      expect(page.height).toBe(height);
      expect(page.svg).toContain(
        `width="${PRINT_WIDTH}" height="${height}" viewBox="0 0 ${PRINT_WIDTH} ${height}"`
      );
      expect(page.svg).toContain(
        '<rect width="100%" height="100%" fill="white"/>'
      );
    }
  });

  it('draws in the units of its viewBox, not at the bitmap scale', () => {
    const planned = plan();
    // What is being guarded against: the plan does ask for a bitmap's scale.
    expect(planned.renderOptions.devicePixelRatio).toBe(PRINT_SCALE);
    const [first] = printSvgPages(planned);
    const all = matrices(first!.svg);
    expect(all.length).toBeGreaterThan(100);
    for (const [a, b, c, d] of all) {
      expect([a, b, c, d]).toEqual([1, 0, 0, 1]);
    }
  });

  it("puts each page's first system at the top of its document", () => {
    const planned = plan();
    const pages = printSvgPages(planned);
    planned.pages.forEach((page, index) => {
      const top = planned.slices[page.systemIndices[0]!]!.top;
      const all = matrices(pages[index]!.svg);
      expect(all.length).toBeGreaterThan(0);
      for (const matrix of all) {
        expect(matrix[4]).toBe(0);
        expect(matrix[5]).toBeCloseTo(-top, 2);
      }
    });
  });
});

describe('SvgDrawingContext text', () => {
  it('reads a point size, which is what an octave bracket is set in', () => {
    const context = new SvgDrawingContext(100, 100);
    context.font = 'italic 15pt Serif';
    context.fillText('8', 0, 0);
    expect(context.toSvg()).toContain('font-size="20" font-family="Serif"');
    expect(context.measureText('8').width).toBeCloseTo(20 * 0.56);
  });

  it('still reads a pixel size', () => {
    const context = new SvgDrawingContext(100, 100);
    context.font = 'bold 12px Arial';
    context.fillText('A', 0, 0);
    expect(context.toSvg()).toContain(
      'font-size="12" font-family="Arial" font-weight="700"'
    );
  });
});
