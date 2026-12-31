/**
 * Which generation backend ("model") a request is sent to, and where that
 * choice is remembered.
 *
 * The preference (`generationVariant`) lives in a different store per host:
 * the web app's one editor store, which is a bound hook; a React Native app's
 * device-prefs store (`createDevicePrefsStore`), which is a plain store,
 * because its editing stores are per document. Either is handed in as
 * `store`; the list of providers, the selection and the write-back are
 * music_lib's `useGenerationProviders` both ways.
 *
 * With no store: the web falls back to the app-wide store (`useAppStore`),
 * as its dialogs always have. React Native has no app-wide store, so there is
 * nothing to remember a choice in: no picker is offered (`choosable` is
 * false) and `selected` is the default every other request already carries
 * (`DEFAULT_GENERATION_VARIANT`, which is also the pref's default).
 */
import { useMemo } from 'react';
import { useStore } from 'zustand';
import { createStore } from 'zustand/vanilla';
import {
  DEFAULT_GENERATION_VARIANT,
  useAppStore,
  useGenerationProviders,
} from '@sudobility/music_lib';
import type {
  DevicePrefsStore,
  EditorStoreApi,
  GenerationProviderPrefs,
} from '@sudobility/music_lib';
import { IS_WEB } from '../controls';

/** The part of a device-prefs store the picker reads and writes. */
export type GenerationModelPrefsStore = Pick<
  DevicePrefsStore,
  'getState' | 'subscribe' | 'getInitialState'
>;

/**
 * Where the model preference lives: the web's editor store (a bound hook) or
 * a device-prefs store.
 */
export type GenerationModelStore = EditorStoreApi | GenerationModelPrefsStore;

type PrefsHook = {
  <Value>(selector: (state: GenerationProviderPrefs) => Value): Value;
  getState: () => GenerationProviderPrefs;
};

/** Stands in when there is no store: the default, and nowhere to write. */
const DEFAULT_PREFS = createStore<GenerationProviderPrefs>(() => ({
  generationVariant: DEFAULT_GENERATION_VARIANT,
  setGenerationVariant: () => {},
}));

export function useGenerationModel(store?: GenerationModelStore) {
  const usePrefs = useMemo<PrefsHook>(() => {
    const source = store ?? (IS_WEB ? useAppStore : undefined);
    // A bound hook (the web's editor store) is what music_lib asks for.
    if (typeof source === 'function') return source as unknown as PrefsHook;
    const vanilla: Pick<
      typeof DEFAULT_PREFS,
      'getState' | 'subscribe' | 'getInitialState'
    > = source ?? DEFAULT_PREFS;
    const usePrefsHook = <Value>(
      selector: (state: GenerationProviderPrefs) => Value
    ): Value => useStore(vanilla, selector);
    return Object.assign(usePrefsHook, { getState: vanilla.getState });
  }, [store]);
  const { providers, selected, setSelected } = useGenerationProviders(usePrefs);
  return {
    providers,
    selected,
    setSelected,
    /** Whether there is a preference to choose into, i.e. whether to draw the picker. */
    choosable: IS_WEB || store !== undefined,
  };
}
