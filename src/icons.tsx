/**
 * The icons shared components draw, by name. A host app hands in its own set
 * once (`MusicUiProvider icons`): heroicons on the web, `react-native-heroicons`
 * on React Native. A name it leaves out falls back to the matching icon of
 * `@sudobility/ui/components`, or to a text glyph where the contract has none.
 *
 * Shared code draws one with `ToneIcon` (`./icons/ToneIcon`: a size and a
 * theme ink), never by importing an icon package. Notation glyphs are not here: they are drawn art
 * (`./icons/notation`), not interchangeable icons.
 */
import type { ComponentType } from 'react';
import {
  CheckIcon,
  ChevronLeftIcon,
  ClockIcon,
  Cog6ToothIcon,
  ExclamationTriangleIconSolid,
  PlusIcon,
  Text,
  XMarkIcon,
} from '@sudobility/ui/components';

/**
 * Any component that takes a `className` (size and colour, which is how a
 * web icon is sized and inked) and, for an icon that cannot read a class (a
 * prebuilt React Native Svg icon), a `size` and a `color`.
 */
export type IconComponent = ComponentType<{
  className?: string;
  'aria-label'?: string;
  size?: number;
  color?: string;
}>;

/** Every icon the shared components ask for. */
export type MusicIconName =
  | 'check'
  | 'close'
  | 'chevronLeft'
  | 'chevronDoubleLeft'
  | 'chevronDoubleRight'
  | 'plus'
  | 'pencil'
  | 'more'
  | 'zoomIn'
  | 'zoomOut'
  | 'play'
  | 'pause'
  | 'loop'
  | 'spatial'
  | 'speaker'
  | 'warning'
  | 'undo'
  | 'redo'
  | 'download'
  | 'exportFile'
  | 'print'
  | 'camera'
  | 'history'
  | 'settings'
  | 'help'
  | 'docs'
  | 'projects'
  | 'music';

/** A text glyph, for a name the contract has no icon for. */
export function glyph(char: string): IconComponent {
  const Glyph: IconComponent = ({ className, 'aria-label': label }) => (
    <Text as='span' className={className} aria-label={label}>
      {char}
    </Text>
  );
  Glyph.displayName = `Glyph(${char})`;
  return Glyph;
}

export const DEFAULT_MUSIC_ICONS: Record<MusicIconName, IconComponent> = {
  check: CheckIcon,
  close: XMarkIcon,
  chevronLeft: ChevronLeftIcon,
  chevronDoubleLeft: glyph('«'),
  chevronDoubleRight: glyph('»'),
  plus: PlusIcon,
  pencil: glyph('✎'),
  more: glyph('⋯'),
  zoomIn: glyph('+'),
  zoomOut: glyph('−'),
  play: glyph('▶'),
  pause: glyph('⏸'),
  loop: glyph('↻'),
  spatial: glyph('◇'),
  speaker: glyph('🔊'),
  warning: ExclamationTriangleIconSolid,
  undo: glyph('↶'),
  redo: glyph('↷'),
  download: glyph('⤓'),
  exportFile: glyph('⇩'),
  print: glyph('⎙'),
  camera: glyph('◉'),
  history: ClockIcon,
  settings: Cog6ToothIcon,
  help: glyph('?'),
  docs: glyph('☰'),
  projects: glyph('▤'),
  music: glyph('♪'),
};
