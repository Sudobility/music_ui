/**
 * The colours the canvas draws in.
 *
 * VexFlow paints straight to the context and never resolves a CSS variable or
 * a NativeWind class, so the notation's colours are two hand-written palettes
 * (`LIGHT_RENDER_THEME` / `DARK_RENDER_THEME` of music_drawing) rather than
 * tokens, and the canvas has to be told the scheme: the same reason the
 * notation glyphs take a literal ink.
 */
import {
  DARK_RENDER_THEME,
  LIGHT_RENDER_THEME,
} from '@sudobility/music_drawing';
import type { RenderTheme } from '@sudobility/music_drawing';

export function renderThemeFor(scheme: 'light' | 'dark'): RenderTheme {
  return scheme === 'dark' ? DARK_RENDER_THEME : LIGHT_RENDER_THEME;
}
