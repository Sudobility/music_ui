import type { ReactElement, ReactNode } from 'react';
import { render, type RenderOptions } from '@testing-library/react';
import './web-host';
import {
  DEFAULT_MUSIC_TEXTS,
  MusicUiProvider,
  type MusicTextsOverride,
  type MusicUiHost,
} from '../src';

/**
 * Texts that read as their own i18n key (`print.preparing`), so a test
 * asserts which text a component asked for, not its English wording.
 */
export const KEY_TEXTS: MusicTextsOverride = Object.fromEntries(
  Object.entries(DEFAULT_MUSIC_TEXTS).map(([group, texts]) => [
    group,
    Object.fromEntries(
      // A plural form reads as its base key, as an i18n without the key does.
      Object.keys(texts).map(name => [
        name,
        `${group}.${name.replace(/_(zero|one|other)$/, '')}`,
      ])
    ),
  ])
);

/**
 * Renders inside the provider, as a host app would. The provider is RTL's
 * `wrapper`, so `rerender` keeps it (and the component's state).
 */
export function renderWithHost(
  ui: ReactElement,
  host: MusicUiHost = {},
  options?: Omit<RenderOptions, 'wrapper'>
) {
  const Wrapper = ({ children }: { children: ReactNode }) => (
    <MusicUiProvider {...host}>{children}</MusicUiProvider>
  );
  return render(ui, { ...options, wrapper: Wrapper });
}
