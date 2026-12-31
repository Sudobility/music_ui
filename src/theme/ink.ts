/**
 * Theme ink for a drawing that takes its colour as a value.
 *
 * The tone's class (`INK_CLASS`) colours text and anything that inherits
 * `currentColor`; `useInk()` gives the values. Without a host resolver every
 * tone is `currentColor` (the web: the element's own colour, set by the
 * tone's class or inherited from the control around it, so it follows the
 * theme and a pressed toggle's inverse ink with no value). A React Native
 * host registers `resolveInk` (`setMusicServices`), since `react-native-svg`
 * does not resolve `currentColor`: the design tokens as hex, by the mode
 * `ThemeModeProvider` carries.
 */
import { useMemo } from 'react';
import { musicServices, type Ink, type InkTone } from '../services';
import { useThemeMode } from './theme-mode';

export type { Ink, InkTone } from '../services';

/** The theme class of each tone. */
export const INK_CLASS: Readonly<Record<InkTone, string>> = {
  foreground: 'text-foreground',
  onPrimary: 'text-primary-foreground',
  muted: 'text-muted-foreground',
  primary: 'text-primary',
  border: 'text-border',
};

const CURRENT_COLOR_INK: Ink = {
  foreground: 'currentColor',
  onPrimary: 'currentColor',
  muted: 'currentColor',
  primary: 'currentColor',
  border: 'currentColor',
};

export function useInk(): Ink {
  const resolved = useThemeMode();
  const resolveInk = musicServices().resolveInk;
  return useMemo<Ink>(
    () => (resolveInk ? resolveInk(resolved) : CURRENT_COLOR_INK),
    [resolveInk, resolved]
  );
}
