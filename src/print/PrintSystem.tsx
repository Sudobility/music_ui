/**
 * One system of the score, drawn into its own canvas.
 *
 * One canvas per system. Feature 6 groups them into pages it chooses itself,
 * but the canvas per system is what keeps a page break from ever falling
 * through one.
 *
 * The canvas is the print page host's (`./print-page-host`): its backing
 * store is print resolution while its box is the page's width, which the
 * screen canvas of `@sudobility/ui/canvas` does not offer. What is drawn on
 * it, and at what size, is here.
 */
import { useCallback } from 'react';
import { Box } from '@sudobility/ui/components';
import type { Score } from '@sudobility/music_types';
import {
  CanvasScoreRenderer,
  PRINT_SCALE,
  PRINT_WIDTH,
  printRenderOptions,
} from '@sudobility/music_drawing';
import type {
  DrawingContext2D,
  PrintSystemSlice,
} from '@sudobility/music_drawing';
import { printPageHost } from './print-page-host';

export type PrintSystemProps = {
  score: Score;
  slice: PrintSystemSlice;
  trackIds: string[];
  /**
   * Called once this system has been drawn (or found nothing to draw on), so
   * the print view knows when every page is ready for paper.
   */
  onDrawn?: (systemIndex: number) => void;
};

export function PrintSystem({
  score,
  slice,
  trackIds,
  onDrawn,
}: PrintSystemProps) {
  const { Surface } = printPageHost();

  const paint = useCallback(
    (ctx: DrawingContext2D) => {
      new CanvasScoreRenderer().render(score, ctx, {
        ...printRenderOptions(trackIds),
        viewport: { top: slice.top, bottom: slice.bottom },
      });
    },
    [score, slice, trackIds]
  );
  const { systemIndex } = slice;
  const painted = useCallback(
    () => onDrawn?.(systemIndex),
    [onDrawn, systemIndex]
  );

  // The never-break-across-a-page rule is carried by `<PrintSlice>` (from
  // `@sudobility/printing`), which the print view wraps each system in: one
  // shared place for the rule rather than an inline style here.
  return (
    <Box testID={`print-system-${slice.systemIndex}`}>
      {/* Drawn far larger than it is displayed: the box is the page, the
          backing store is print resolution. */}
      <Surface
        pixelWidth={Math.floor(PRINT_WIDTH * PRINT_SCALE)}
        pixelHeight={Math.floor(slice.height * PRINT_SCALE)}
        paint={paint}
        onPainted={painted}
      />
    </Box>
  );
}
