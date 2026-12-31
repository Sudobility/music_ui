/**
 * The web host's print page services, as `music_app` registers them
 * (`setPrintPageHost(WEB_PRINT_PAGE_HOST)` in its
 * `src/config/musicUiServices.tsx` is the same code): rules in a `<style>`,
 * one DOM canvas per system at print resolution, `window.print()`, and the
 * browser's languages. The library holds no DOM code; its tests register
 * this so `PrintView` runs as it does in the web app.
 */
import { useEffect, useRef } from 'react';
import type { DrawingContext2D } from '@sudobility/music_drawing';
import type {
  PrintPageHost,
  PrintSurfaceProps,
} from '../src/print/print-page-host';

function WebPrintSurface({
  pixelWidth,
  pixelHeight,
  paint,
  onPainted,
}: PrintSurfaceProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    // Drawn far larger than it is displayed: the CSS width is the page, the
    // backing store is print resolution.
    canvas.width = pixelWidth;
    canvas.height = pixelHeight;
    const ctx = canvas.getContext('2d');
    if (ctx) paint(ctx as unknown as DrawingContext2D);
    onPainted();
  }, [pixelWidth, pixelHeight, paint, onPainted]);
  return <canvas ref={canvasRef} style={{ width: '100%', display: 'block' }} />;
}

export const WEB_PRINT_PAGE_HOST: PrintPageHost = {
  Style: ({ css }) => <style>{css}</style>,
  Surface: WebPrintSurface,
  print: () => window.print(),
  languages: () =>
    typeof navigator === 'undefined' ? [] : navigator.languages,
};
