/**
 * A host icon (`src/icons.tsx`) at a size, in a theme ink.
 */
import { UI_PLATFORM } from '@sudobility/ui';
import { cn } from '@sudobility/ui/components';
import { useIcon } from '../host';
import type { MusicIconName } from '../icons';
import { INK_CLASS, type InkTone } from '../theme/ink';
import { useInk } from '../theme/ink';

/*
  Whole class strings: Tailwind extracts classes by scanning source text, so a
  size interpolated into a class is never generated.
*/
const SIZE_CLASS: Record<number, string> = {
  12: 'size-3',
  14: 'size-3.5',
  16: 'size-4',
  18: 'size-[18px]',
  20: 'size-5',
  24: 'size-6',
  32: 'size-8',
};

export type IconSize = 12 | 14 | 16 | 18 | 20 | 24 | 32;

export interface ToneIconProps {
  name: MusicIconName;
  /** Side in points / CSS pixels. Default 18, the size of every bar glyph. */
  size?: IconSize;
  /**
   * The ink. Left out, a web icon inherits its control's colour (which is
   * how a pressed toggle inverts it) and a React Native one is `foreground`.
   */
  tone?: InkTone;
  className?: string;
  'aria-label'?: string;
}

/**
 * A host icon at a size, in a theme ink. On the web both are classes; a
 * prebuilt React Native icon reads neither, so it is also handed the size and
 * the resolved colour.
 */
export function ToneIcon({
  name,
  size = 18,
  tone,
  className,
  'aria-label': label,
}: ToneIconProps) {
  const Component = useIcon(name);
  const ink = useInk();
  const classes = cn(
    'shrink-0',
    SIZE_CLASS[size],
    tone
      ? INK_CLASS[tone]
      : UI_PLATFORM === 'web'
        ? undefined
        : INK_CLASS.foreground,
    className
  );
  if (UI_PLATFORM === 'web')
    return <Component className={classes} aria-label={label} />;
  return (
    <Component
      className={classes}
      aria-label={label}
      size={size}
      color={ink[tone ?? 'foreground']}
    />
  );
}
