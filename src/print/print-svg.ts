/**
 * The pages of a printout as SVG documents.
 *
 * For a host whose print pipeline takes vector pages (React Native Windows:
 * its print bridge hands each page to WebView2, which rasterises it for the
 * chosen printer or PDF driver). The other React Native hosts print pictures
 * (`paintPrintPage` of `@sudobility/music_drawing/skia`); the web prints the
 * page it is showing (`PrintView`). All three draw music_drawing's
 * `printPlan`.
 *
 * **Drawn at a pixel ratio of 1.** The plan's render options carry
 * `PRINT_SCALE` as the device pixel ratio, which sizes a *bitmap's* backing
 * store. An SVG has none: its user unit is the layout unit and its `viewBox`
 * is the page. Drawn at the plan's ratio, every element was scaled three
 * times onto a page-sized `viewBox`, so the printed page was the top-left
 * third of the music, enlarged.
 */
import { CanvasScoreRenderer, PRINT_WIDTH } from '@sudobility/music_drawing';
import type { PrintPlan } from '@sudobility/music_drawing';
import { SvgDrawingContext } from '../score/svg-context';

/** One page: the document, and its size in layout units. */
export type PrintSvgPage = {
  svg: string;
  width: number;
  height: number;
};

/**
 * Every page of `plan`, each an SVG document on white whose `viewBox` is the
 * page, with the page's first system at the top.
 */
export function printSvgPages(plan: PrintPlan): PrintSvgPage[] {
  const { score, slices, pages, pageHeight, renderOptions } = plan;
  const height = Math.round(pageHeight);
  const renderer = new CanvasScoreRenderer();

  return pages.map(page => {
    const first = slices[page.systemIndices[0] ?? -1];
    const last =
      slices[page.systemIndices[page.systemIndices.length - 1] ?? -1];
    const context = new SvgDrawingContext(PRINT_WIDTH, height);
    if (first && last) {
      // The plan's score (the part or the marked full score), never the
      // stored one: the slices were measured from it. The band is the
      // renderer's viewport, which is what moves its first system to the top.
      renderer.render(score, context, {
        ...renderOptions,
        devicePixelRatio: 1,
        viewport: { top: first.top, bottom: last.bottom },
      });
    }
    return { svg: context.toSvg(), width: PRINT_WIDTH, height };
  });
}
