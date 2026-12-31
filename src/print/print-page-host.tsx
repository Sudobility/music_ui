/**
 * What the print page asks of a host that prints the document it is showing.
 *
 * `PrintView` is a page laid out for paper: the browser prints it, from the
 * document on screen. Three things in that are the browser's and nothing
 * else's, and neither `@sudobility/ui` nor `@sudobility/printing` (whose
 * shared half is the options, the geometry, the draw gate and `PrintSlice`)
 * has a neutral form for them:
 *
 * - rules written into the document (`@page`, `@media print`): a `<style>`;
 * - one canvas per system whose backing store is print resolution while its
 *   box is the width of the page (the canvas of `@sudobility/ui/canvas` is
 *   sized for the screen's density, in fixed pixels);
 * - the command that prints the document (`window.print()`), and the
 *   reader's languages, which choose the region's paper.
 *
 * So they are the host's (`setPrintPageHost`), and the page itself (layout,
 * options, the plan, the draw gate, the texts) is written once. A host with
 * no document to print (React Native, which draws its pages itself and hands
 * them to the system) registers nothing and shows `PrintSheet` instead; the
 * defaults below then draw no rules and no systems and print nothing.
 */
import { useEffect } from 'react';
import type { ComponentType } from 'react';
import type { DrawingContext2D } from '@sudobility/music_drawing';

export type PrintStyleProps = {
  /** CSS text for the document being printed. */
  css: string;
};

export type PrintSurfaceProps = {
  /** The backing store's size in device pixels (print resolution). */
  pixelWidth: number;
  pixelHeight: number;
  /**
   * Draws the picture. Called after mount and whenever this function or the
   * size changes; not called where there is no context to draw on.
   */
  paint: (ctx: DrawingContext2D) => void;
  /** Called after each paint, and where there was nothing to paint on. */
  onPainted: () => void;
};

export interface PrintPageHost {
  /** Writes rules into the document (the web: a `<style>` element). */
  Style: ComponentType<PrintStyleProps>;
  /**
   * A canvas as wide as its container, drawn at the given backing size (the
   * web: `<canvas style="width:100%;display:block">`).
   */
  Surface: ComponentType<PrintSurfaceProps>;
  /** Prints the document on screen (the web: `window.print()`). */
  print: () => void;
  /** The reader's languages, most preferred first (`navigator.languages`). */
  languages: () => readonly string[];
}

const NO_LANGUAGES: readonly string[] = [];

/** No canvas to draw on: says so at once, so nothing waits on it. */
function NoSurface({ onPainted }: PrintSurfaceProps) {
  useEffect(() => onPainted(), [onPainted]);
  return null;
}

const NO_PRINT_PAGE_HOST: PrintPageHost = {
  Style: () => null,
  Surface: NoSurface,
  print: () => undefined,
  languages: () => NO_LANGUAGES,
};

let registered: PrintPageHost = NO_PRINT_PAGE_HOST;

/**
 * Registers the host's print page services. Call it at module load, before
 * anything renders; `null` forgets them (tests).
 */
export function setPrintPageHost(host: PrintPageHost | null): void {
  registered = host ?? NO_PRINT_PAGE_HOST;
}

/** The registered print page services (internal to the library and its tests). */
export function printPageHost(): PrintPageHost {
  return registered;
}
