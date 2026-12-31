/**
 * The one place a host app plugs into this library: texts, icons,
 * navigation and toasts. Mount `MusicUiProvider` once near the app root
 * (web and React Native alike); every part is optional. Domain actions
 * (`onDelete`, `onSave`, ...) stay ordinary component props.
 */
import { createContext, useContext, useMemo, type ReactNode } from 'react';
import type { InfoType } from '@sudobility/types';
import type { UiPointerEvent } from '@sudobility/ui/components';
import {
  DEFAULT_MUSIC_ICONS,
  type IconComponent,
  type MusicIconName,
} from './icons';
import {
  DEFAULT_MUSIC_TEXTS,
  englishPluralCategory,
  mergeTexts,
  textExists,
  translate,
  type MusicTexts,
  type MusicTextsOverride,
  type PluralCategory,
  type TextOptions,
} from './texts';

/** Same shape as `getInfoService().show` from `@sudobility/di`. */
export type NotifyFn = (
  title: string,
  message: string,
  type: InfoType,
  durationMs?: number
) => void;

export interface MusicUiHost {
  /**
   * The texts in the current language, usually the app's whole i18n bundle
   * by group (see `src/texts.ts`). Names left out use the English defaults.
   */
  texts?: MusicTextsOverride;
  /** The current language tag (`en`, `zh-hant`). Default `en`. */
  language?: string;
  /**
   * The plural category of a count in the current language (`one`, `few`,
   * `other`, …), which picks `<key>_<category>`. Default: English.
   */
  pluralCategory?: PluralCategory;
  /** The app's own icons; names left out use the library's defaults. */
  icons?: Partial<Record<MusicIconName, IconComponent>>;
  /** The `href` for an app path (e.g. with a language prefix). Default: the path. */
  href?: (path: string) => string;
  /** Goes to an app path (React Router on the web, React Navigation on RN). */
  navigate?: (path: string) => void;
  /** Shows a toast. Default: nothing. */
  notify?: NotifyFn;
}

/**
 * `t(key, options)`: the text for one of the apps' i18n keys (see
 * `src/texts.ts`), with what else the components ask their host's language.
 */
export interface MusicT {
  /** A string in place of the options is the `defaultValue`. */
  (key: string, options?: TextOptions | string): string;
  /**
   * Whether the **host** has a text for the key (the English defaults do not
   * count once a host passes `texts`): a component shows a line only the
   * newer locales carry, or picks between an old and a new key, by this.
   */
  exists(key: string, options?: { count?: number }): boolean;
  /** The current language tag. */
  readonly language: string;
}

interface HostValue {
  texts: MusicTexts;
  t: MusicT;
  icons: Record<MusicIconName, IconComponent>;
  href: (path: string) => string;
  navigate?: (path: string) => void;
  notify: NotifyFn;
}

const noop: NotifyFn = () => {};
const identity = (path: string) => path;

function createT(
  texts: MusicTexts,
  provided: MusicTextsOverride | undefined,
  language: string,
  pluralCategory: PluralCategory
): MusicT {
  const t = (key: string, options?: TextOptions | string) =>
    translate(
      texts,
      pluralCategory,
      key,
      typeof options === 'string' ? { defaultValue: options } : options
    );
  return Object.assign(t, {
    exists: (key: string, options?: { count?: number }) =>
      textExists(provided ?? texts, pluralCategory, key, options),
    language,
  });
}

const HostContext = createContext<HostValue>({
  texts: DEFAULT_MUSIC_TEXTS,
  t: createT(DEFAULT_MUSIC_TEXTS, undefined, 'en', englishPluralCategory),
  icons: DEFAULT_MUSIC_ICONS,
  href: identity,
  notify: noop,
});

export function MusicUiProvider({
  children,
  texts,
  language,
  pluralCategory,
  icons,
  href,
  navigate,
  notify,
}: MusicUiHost & { children: ReactNode }) {
  const value = useMemo<HostValue>(() => {
    const merged = mergeTexts(texts);
    return {
      texts: merged,
      t: createT(
        merged,
        texts,
        language ?? 'en',
        pluralCategory ?? englishPluralCategory
      ),
      icons: { ...DEFAULT_MUSIC_ICONS, ...icons },
      href: href ?? identity,
      navigate,
      notify: notify ?? noop,
    };
  }, [texts, language, pluralCategory, icons, href, navigate, notify]);
  return <HostContext.Provider value={value}>{children}</HostContext.Provider>;
}

/** All texts, defaults merged with the host's overrides. */
export function useTexts(): MusicTexts {
  return useContext(HostContext).texts;
}

/**
 * The texts by i18n key: `const t = useT(); t('print.preparing')`,
 * `t(option.labelKey)`, `t('editor.bars', { count })`. Its identity changes
 * only when the host's texts or language do.
 */
export function useT(): MusicT {
  return useContext(HostContext).t;
}

/** The icon component for a name. */
export function useIcon(name: MusicIconName): IconComponent {
  return useContext(HostContext).icons[name];
}

/** Draws a named icon. */
export function Icon({
  name,
  ...props
}: { name: MusicIconName } & React.ComponentProps<IconComponent>) {
  const Component = useIcon(name);
  return <Component {...props} />;
}

/** The host's toast function (a no-op without one). */
export function useNotify(): NotifyFn {
  return useContext(HostContext).notify;
}

/**
 * Links without a router: `href(path)` for a link's `href`, `go(path, e)` for
 * its press. A modified click (new tab or window) is left to the link itself.
 */
export function useNavigation() {
  const { href, navigate } = useContext(HostContext);
  return useMemo(
    () => ({
      href,
      canNavigate: Boolean(navigate),
      go: (path: string, e?: UiPointerEvent) => {
        if (!navigate) return;
        if (
          e &&
          (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button > 0)
        ) {
          return;
        }
        e?.preventDefault();
        navigate(path);
      },
    }),
    [href, navigate]
  );
}
