/**
 * A track's instrument, as a small line drawing (`trackInstrumentIcon` of
 * `@sudobility/music_types`: strokes on a square grid, no fill).
 */
import { memo } from 'react';
import {
  ICON_STROKE_WIDTH,
  ICON_VIEWBOX,
  trackInstrumentIcon,
} from '@sudobility/music_types';
import type { Track } from '@sudobility/music_types';
import { Glyph } from './Glyph';
import type { GlyphPaint, GlyphShape } from './Glyph';
import type { InkTone } from '../theme/ink';

export type InstrumentIconProps = {
  track: Pick<Track, 'clef' | 'midiProgram'>;
  /** Side in points / CSS pixels. Default 16. */
  size?: number;
  /** Left out: inherited on the web, `foreground` on React Native. */
  tone?: InkTone;
  className?: string;
};

const PAINT: GlyphPaint = {
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: ICON_STROKE_WIDTH,
  strokeLinecap: 'round',
  strokeLinejoin: 'round',
};

export const InstrumentIcon = memo(function InstrumentIcon({
  track,
  size = 16,
  tone,
  className,
}: InstrumentIconProps) {
  const art = trackInstrumentIcon(track);
  return (
    <Glyph
      shapes={art.shapes as readonly GlyphShape[]}
      viewBox={ICON_VIEWBOX}
      size={size}
      paint={PAINT}
      {...(tone ? { tone } : {})}
      {...(className ? { className } : {})}
    />
  );
});
