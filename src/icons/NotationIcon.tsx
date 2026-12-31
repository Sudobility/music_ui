/**
 * One notation glyph, by name: `NOTATION_ICONS` of `@sudobility/music_types`
 * replayed through `./Glyph`. See `./notation` for the named set.
 */
import { memo } from 'react';
import { NOTATION_ICONS, NOTATION_ICON_VIEWBOX } from '@sudobility/music_types';
import type { NotationIconName } from '@sudobility/music_types';
import { Glyph } from './Glyph';
import type { InkTone } from '../theme/ink';

export type NotationIconProps = {
  name: NotationIconName;
  /** Side in points / CSS pixels. Default 18, the size of every bar glyph. */
  size?: number;
  /**
   * The ink. Left out, a web glyph inherits its control's colour and a React
   * Native one is `foreground`.
   */
  tone?: InkTone;
  /** A literal colour instead of a theme ink (a caller that owns its colour). */
  color?: string;
  className?: string;
};

export const NotationIcon = memo(function NotationIcon({
  name,
  size,
  tone,
  color,
  className,
}: NotationIconProps) {
  return (
    <Glyph
      shapes={NOTATION_ICONS[name]}
      viewBox={NOTATION_ICON_VIEWBOX}
      {...(size === undefined ? {} : { size })}
      {...(tone ? { tone } : {})}
      {...(color ? { color } : {})}
      {...(className ? { className } : {})}
    />
  );
});
