/**
 * The colour scheme the editor draws in: the reader's setting (`light`,
 * `dark`, `system`) resolved against the operating system's, which each
 * platform reads its own way (the host's `appearance` service: media queries on
 * the web, `Appearance` on React Native).
 */
import { useCallback, useSyncExternalStore } from 'react';
import { resolveThemeMode } from '@sudobility/music_lib';
import type { ThemeMode } from '@sudobility/music_types';
import {
  getSystemColorScheme,
  subscribeSystemColorScheme,
} from '../theme/system-appearance';

export {
  getSystemColorScheme,
  prefersReducedMotion,
} from '../theme/system-appearance';

export type ColorSchemeMode = ThemeMode;

export type ResolvedColorScheme = Exclude<ThemeMode, 'system'>;

export function resolveColorScheme(mode: ColorSchemeMode): ResolvedColorScheme {
  return resolveThemeMode(mode, getSystemColorScheme() === 'dark');
}

/** The resolved scheme, re-read when the OS's changes while the mode is `system`. */
export function useResolvedColorScheme(
  mode: ColorSchemeMode
): ResolvedColorScheme {
  const subscribe = useCallback(
    (onChange: () => void) =>
      mode === 'system'
        ? subscribeSystemColorScheme(onChange)
        : () => undefined,
    [mode]
  );
  const get = (): ResolvedColorScheme => resolveColorScheme(mode);
  return useSyncExternalStore(subscribe, get, get);
}
