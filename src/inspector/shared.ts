/**
 * The vocabulary every inspector control shares.
 *
 * `MIXED` is the interesting one. A panel field can be shown a selection of
 * several notes whose values disagree, and it has to render *something* that
 * is neither a lie nor a blank, so the fields resolve to this sentinel and
 * the controls know how to draw it.
 *
 * The `*_CLASS` constants exist for the reason the toolbar's do: on the web a
 * select trigger, an input and a label each size themselves from their own
 * content, so a column of them comes out ragged unless the height is stated
 * once. React Native's fields are sized by the library to the touch target,
 * so there the classes state nothing.
 */

import { ACCIDENTAL_OPTIONS } from '@sudobility/music_types';
import type { Accidental } from '@sudobility/music_types';
import { commonValue as sharedValue } from '@sudobility/music_types';
import type { EditingStoreApi } from '@sudobility/music_editing';
import { IS_WEB } from '../controls';

/**
 * The store the inspector reads and edits: the web app's one store, or a
 * React Native app's store of one open document. Both are the editing store
 * `@sudobility/music_editing`'s operations take, read with `store(selector)`.
 */
export type InspectorStore = EditingStoreApi;

/** Sentinel distinguishing "every selected object agrees" from "differing values" (spec §20's "mixed"). */
export const MIXED = Symbol('mixed');

export type MixedOr<T> = T | typeof MIXED;

/**
 * The symbol each accidental is written with in the web inspector's narrow
 * picker.
 *
 * A record keyed by the type, not a list beside it: a sixth accidental would
 * fail to compile here rather than quietly go missing from the picker.
 *
 * The *vocabulary and its order* are music_types' (`ACCIDENTAL_OPTIONS`).
 * Only the wording is the panel's: the web's picker is one control wide in a
 * column of controls, so it writes `bb`, where React Native's sheet, which
 * has a whole row per entry, writes the option's own words ("Double flat").
 */
const ACCIDENTAL_SYMBOL: Record<Accidental, string> = {
  [-2]: 'bb',
  [-1]: 'b',
  [0]: 'natural',
  [1]: '#',
  [2]: 'x',
};

/**
 * The accidental picker in symbols: the library's vocabulary and order.
 *
 * Deliberately not named `ACCIDENTAL_OPTIONS`: music_types exports one of
 * those, and two things under one name in two packages is exactly how a picker
 * comes to offer a set the model no longer has.
 */
export const ACCIDENTAL_PICKER: Array<{ value: Accidental; label: string }> =
  ACCIDENTAL_OPTIONS.map(({ value }) => ({
    value,
    label: ACCIDENTAL_SYMBOL[value],
  }));

/** The string form of `MIXED`, for a control whose values are strings. */
export const MIXED_VALUE = '__mixed__';

/*
  Nothing else in the inspector's vocabulary is this panel's. The picker lists
  (articulations, ornaments, dynamics, barlines, key modes) and the sentinels
  that stand for an absence (no mark, a custom duration, inherit the clef, no
  pickup, the single barline, no jump) are music_types', and the rules the
  fields follow are music_editing's `inspector.ts`.
*/

/** A field's label, and the hint under it. */
export const FIELD_LABEL_CLASS = IS_WEB
  ? 'text-xs text-muted-foreground'
  : 'text-muted-foreground text-sm';

/**
 * One stated height for every field in the web panel.
 *
 * An `Input`, a Radix select trigger and a `SheetSelector` each size
 * themselves from their own content and padding, so a column of them comes out
 * ragged no matter how the padding is tuned.
 */
export const FIELD_HEIGHT_CLASS = IS_WEB ? 'h-9' : '';

export const TEXT_INPUT_CLASS = IS_WEB ? 'h-9 w-full px-2 py-1.5 text-sm' : '';

export const SELECT_CLASS = IS_WEB
  ? 'h-9 w-full justify-between px-2 py-1.5 text-sm'
  : '';

/** A tab's heading: which of the four tabs this is, or what is selected. */
export const HEADING_CLASS = 'text-foreground text-sm font-semibold';
/** The Note and Bar tabs' heading names the selection, a size up on React Native. */
export const SELECTION_HEADING_CLASS = IS_WEB
  ? 'text-foreground text-sm font-semibold'
  : 'text-foreground text-base font-semibold';

/** A tab's column of fields. */
export const TAB_CLASS = IS_WEB
  ? 'flex flex-col gap-4 p-2'
  : 'flex flex-col gap-3';

/** `values[0]` if every entry deep-equals it (by `JSON.stringify`, sufficient for this panel's primitive/plain-object fields), `MIXED` if they differ, or `null` for an empty list. */
export function commonValue<T>(values: T[]): MixedOr<T> | null {
  /*
    The agreement test is music_types' `commonValue`, which answers `null` for
    "they differ". This wrapper keeps the panel's `MIXED` sentinel, because the
    panel distinguishes "no selection" (null) from "a selection that
    disagrees" (MIXED): a difference in what is drawn, not in the rule.
  */
  if (values.length === 0) return null;
  const agreed = sharedValue(values);
  return agreed === null ? MIXED : agreed;
}

/**
 * The newer key for a label where the host app carries it, the older one it
 * replaces until then. A key the host's locale lacks renders as the key
 * itself, so a call site cannot simply switch.
 */
export { hostKey } from '../layout/host-key';
