/**
 * Every string the components show, in English. A host app overrides them
 * through `MusicUiProvider texts` (built from its i18n); the components never
 * import an i18n library.
 *
 * **Texts are addressed by the apps' i18n key.** The music libraries name
 * their labels by key (`option.labelKey`, `styleLabelKey(style)`,
 * `SAVE_STATE_LABEL_KEY[state]`), so a text here is `<group>.<rest of the
 * key>`: group `print`, name `preparing` for `print.preparing`; name
 * `tab.note` for `inspector.tab.note`. Components read them with `useT()`
 * (`src/host.tsx`): `t('print.preparing')`, `t(option.labelKey)`,
 * `t('editor.bars', { count })`.
 *
 * - A value with variables uses `{name}` placeholders (the host turns its
 *   i18n's `{{name}}` into that).
 * - A count-dependent text is a `<name>_one` / `<name>_other` pair, plus
 *   whatever further plural categories the host's language has
 *   (`_few`, `_many`); the host says which category a count is in.
 * - The defaults below (`src/texts/<group>.ts`, generated from the apps'
 *   English locales) cover the keys this library's source names. A label key
 *   that comes from a music library is the host's to supply, as before; a
 *   host passes its whole bundle, so keys beyond these are accepted.
 */
import { common } from './texts/common';
import { dashboard } from './texts/dashboard';
import { docs } from './texts/docs';
import { duration } from './texts/duration';
import { editor } from './texts/editor';
import { errors } from './texts/errors';
import { exportScope } from './texts/exportScope';
import { flag } from './texts/flag';
import { generate } from './texts/generate';
import { generateScore } from './texts/generateScore';
import { generateTrack } from './texts/generateTrack';
import { generationChoices } from './texts/generationChoices';
import { importTexts } from './texts/import';
import { importMidi } from './texts/importMidi';
import { importXml } from './texts/importXml';
import { inspector } from './texts/inspector';
import { key } from './texts/key';
import { nav } from './texts/nav';
import { newProject } from './texts/newProject';
import { overlay } from './texts/overlay';
import { print } from './texts/print';
import { projectOrigin } from './texts/projectOrigin';
import { replace } from './texts/replace';
import { settings } from './texts/settings';
import { snapshot } from './texts/snapshot';
import { trackerFit } from './texts/trackerFit';
import { transport } from './texts/transport';

export const DEFAULT_MUSIC_TEXTS = {
  common,
  dashboard,
  docs,
  duration,
  editor,
  errors,
  exportScope,
  flag,
  generate,
  generateScore,
  generateTrack,
  generationChoices,
  import: importTexts,
  importMidi,
  importXml,
  inspector,
  key,
  nav,
  newProject,
  overlay,
  print,
  projectOrigin,
  replace,
  settings,
  snapshot,
  trackerFit,
  transport,
};

/** The texts by group; every value is a string. */
export type MusicTexts = {
  [G in keyof typeof DEFAULT_MUSIC_TEXTS]: {
    [K in keyof (typeof DEFAULT_MUSIC_TEXTS)[G]]: string;
  };
};

/** Fill `{name}` placeholders in a text. */
export function fill(text: string, values: Record<string, unknown>): string {
  return text.replace(/\{(\w+)\}/g, (match, key: string) =>
    key in values ? String(values[key]) : match
  );
}

/** Picks the `<key>One` or `<key>Other` text for a count, filling `{count}`. */
export function plural(
  count: number,
  one: string,
  other: string,
  values: Record<string, string | number> = {}
): string {
  return fill(count === 1 ? one : other, { ...values, count });
}

/**
 * Overrides for some texts of some groups. A host usually passes its whole
 * translation bundle, so groups and names beyond the defaults are accepted
 * (they answer the label keys the music libraries name).
 */
export type MusicTextsOverride = {
  [G in keyof MusicTexts]?: Partial<MusicTexts[G]> & Record<string, string>;
} & { [group: string]: Record<string, string> | undefined };

export function mergeTexts(
  overrides: MusicTextsOverride | undefined
): MusicTexts {
  if (!overrides) return DEFAULT_MUSIC_TEXTS;
  const merged = { ...DEFAULT_MUSIC_TEXTS } as Record<string, object>;
  for (const [group, values] of Object.entries(overrides)) {
    merged[group] = {
      ...(DEFAULT_MUSIC_TEXTS as unknown as Record<string, object>)[group],
      ...values,
    };
  }
  return merged as unknown as MusicTexts;
}

/** A text by its i18n key, or `undefined` when no group holds it. */
export function lookupText(
  texts: MusicTextsOverride | MusicTexts | undefined,
  key: string
): string | undefined {
  const dot = key.indexOf('.');
  if (!texts || dot < 0) return undefined;
  const group = (texts as Record<string, Record<string, string> | undefined>)[
    key.slice(0, dot)
  ];
  const value = group?.[key.slice(dot + 1)];
  return typeof value === 'string' ? value : undefined;
}

/** What `t(key, options)` takes: values for the placeholders, and these. */
export type TextOptions = Record<string, unknown> & {
  /** Chooses the plural form (`<key>_one`, `<key>_other`, …). */
  count?: number;
  /** Shown when no text has this key (otherwise the key itself is). */
  defaultValue?: string;
};

/** The plural category of a count: `one`, `other`, `few`, … */
export type PluralCategory = (count: number) => string;

/** English: one, or other. */
export const englishPluralCategory: PluralCategory = count =>
  count === 1 ? 'one' : 'other';

/**
 * The names a count-dependent text may be stored under, in the order i18next
 * tries them: `_zero` for none, the language's plural form, English's form
 * (the fallback language's), the bare key (a singular written without
 * `_one`), then `_other`.
 */
function pluralKeys(
  key: string,
  count: number,
  pluralCategory: PluralCategory
): string[] {
  return [
    ...(count === 0 ? [`${key}_zero`] : []),
    `${key}_${pluralCategory(count)}`,
    `${key}_${englishPluralCategory(count)}`,
    key,
    `${key}_other`,
  ];
}

function lookupForm(
  texts: MusicTexts | MusicTextsOverride | undefined,
  pluralCategory: PluralCategory,
  key: string,
  count: number | undefined
): string | undefined {
  if (typeof count !== 'number') return lookupText(texts, key);
  for (const candidate of pluralKeys(key, count, pluralCategory)) {
    const text = lookupText(texts, candidate);
    if (text !== undefined) return text;
  }
  return undefined;
}

/**
 * The text for a key, as i18next would resolve it: the plural form for
 * `count`, `defaultValue` or the key itself when there is none, and the
 * placeholders filled.
 */
export function translate(
  texts: MusicTexts | MusicTextsOverride,
  pluralCategory: PluralCategory,
  key: string,
  options?: TextOptions
): string {
  let text = lookupForm(texts, pluralCategory, key, options?.count);
  if (text === undefined) {
    if (options?.defaultValue === undefined) return key;
    text = options.defaultValue;
  }
  return options ? fill(text, options) : text;
}

/** Whether a text exists for a key (any plural form, when `count` is given). */
export function textExists(
  texts: MusicTexts | MusicTextsOverride | undefined,
  pluralCategory: PluralCategory,
  key: string,
  options?: { count?: number }
): boolean {
  return lookupForm(texts, pluralCategory, key, options?.count) !== undefined;
}
