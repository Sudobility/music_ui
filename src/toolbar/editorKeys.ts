/**
 * Where the editor's key presses come from, and when a key is the platform's
 * business rather than the editor's.
 *
 * The bindings are `runEditorShortcut` (music_editing), one table for every
 * platform. The source is the contract's `useKeyboardShortcut`:
 *
 * - web: `keydown` on `document`; skipped while focus is in a field or
 *   anything `contentEditable` (the hook's own rule) or in an open dialog
 *   (`keyboardFocusInDialog` below); the key is swallowed only when the
 *   editor claims it;
 * - React Native on macOS and Windows: a hardware key reaching the app's
 *   `KeyboardShortcutRoot`; skipped while a text input has focus (the hook's
 *   own rule). Nothing on a phone.
 *
 * A React Native host may also hand in its own key source (`subscribe`: the
 * desktop shells' native key commands, which see keys the menu bar claims).
 * A press that arrives both ways is handled once (`claimEditorKey`).
 *
 * `useKeyboardShortcut` listens for one combination at a time and
 * `runEditorShortcut` is a function, not a list, so the combinations it can
 * claim are spelled out here (`EDITOR_KEY_COMBOS`), from the library's own
 * lists where it publishes them (`DURATION_DIGITS`, `SHIFT_MARK_KEYS`). A
 * combination in the list that the table does not claim is simply not
 * swallowed; one the table claims that is missing here would never be heard,
 * so the list errs wide.
 */
import { DURATION_DIGITS, SHIFT_MARK_KEYS } from '@sudobility/music_editing';
import type { EditorKeyChord } from '@sudobility/music_types';
import type { KeyboardShortcutEvent } from '@sudobility/ui/components';

/** A host's key source: calls `handle` per chord, returns the unsubscribe. */
export type SubscribeEditorKeys = (
  handle: (chord: EditorKeyChord) => void
) => () => void;

const either = (prefix: string): readonly string[] => ['', prefix];

/** Every combination of the four modifiers, as combo prefixes. */
const ANY_MODIFIERS: readonly string[] = either('ctrl+').flatMap(ctrl =>
  either('meta+').flatMap(meta =>
    either('alt+').flatMap(alt =>
      either('shift+').map(shift => `${ctrl}${meta}${alt}${shift}`)
    )
  )
);

/**
 * Ctrl, Cmd or both: the chord's `mod`. Spelled out rather than the combo
 * syntax's own `mod`, which is one of the two by platform: the editor has
 * always taken either on every platform.
 */
const MOD: readonly string[] = ['ctrl+', 'meta+', 'ctrl+meta+'];

const letters = (text: string): readonly string[] => text.split('');

/** The combinations `runEditorShortcut` can claim (see the file header). */
export const EDITOR_KEY_COMBOS: readonly string[] = [
  // Claimed whatever is held with them.
  ...['space', 'Escape', 'Delete', 'Home', 'End'].flatMap(key =>
    ANY_MODIFIERS.map(modifiers => `${modifiers}${key}`)
  ),
  // Undo / redo, copy, cut, paste, select all.
  ...letters('zcxva').flatMap(key =>
    MOD.flatMap(mod =>
      either('alt+').flatMap(alt =>
        either('shift+').map(shift => `${mod}${alt}${shift}${key}`)
      )
    )
  ),
  // The caret, on Alt, whatever else is held.
  ...['ArrowLeft', 'ArrowRight'].flatMap(key =>
    either('ctrl+').flatMap(ctrl =>
      either('meta+').flatMap(meta =>
        either('shift+').map(shift => `${ctrl}${meta}alt+${shift}${key}`)
      )
    )
  ),
  // The selection (left / right) and its pitch (up / down; Shift: an octave).
  ...['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].flatMap(key =>
    either('shift+').map(shift => `${shift}${key}`)
  ),
  // Note entry, never modified: pitches, note input, rest, slur, tie, and
  // the letters of the Shift marks (a symbol's Shift is the layout's, and
  // the combo syntax does not compare it).
  ...[
    ...new Set([
      ...letters('abcdefgnrst'),
      ...SHIFT_MARK_KEYS.filter(key => /^[a-z]$/i.test(key)).map(key =>
        key.toLowerCase()
      ),
    ]),
  ].flatMap(key => either('shift+').map(shift => `${shift}${key}`)),
  ...SHIFT_MARK_KEYS.filter(key => !/^[a-z]$/i.test(key)),
  ...Object.keys(DURATION_DIGITS),
  '.',
];

/** The chord a key press is, as the editor's table reads one. */
export function chordOf(event: KeyboardShortcutEvent): EditorKeyChord {
  return {
    // `code` as well as `key`: a space arrives as `' '` everywhere that
    // matters, but not on every layout.
    key: event.code === 'Space' ? ' ' : event.key,
    shift: event.shiftKey,
    alt: event.altKey,
    // Cmd on macOS, Ctrl elsewhere: one flag for either.
    mod: event.metaKey || event.ctrlKey,
  };
}

/**
 * Whether the keyboard focus is inside an open dialog (web:
 * `document.activeElement` within `[role="dialog"]`), where a key is the
 * dialog's and never a score edit. The contract's shortcut event does not
 * say where the key was typed, and the library holds no browser code, so the
 * host answers. Default: no.
 *
 * To be folded into `MusicServices` as `keyboardFocusInDialog`.
 */
let keyboardFocusInDialog: () => boolean = () => false;

export function setKeyboardFocusInDialog(answer: () => boolean): void {
  keyboardFocusInDialog = answer;
}

export function isKeyboardFocusInDialog(): boolean {
  return keyboardFocusInDialog();
}

/** The two ways a key press reaches the editor. */
export type EditorKeySource = 'shortcut' | 'host';

/**
 * How close together the same chord from the two sources is one press. A
 * held key repeats no faster than about thirty times a second, and each
 * source repeats on its own; the two reports of one press are a few
 * milliseconds apart.
 */
const SAME_PRESS_MS = 25;

/** Remembers the last press handled, so its other report can be dropped. */
export interface EditorKeyClaims {
  /** False when this report is the second of a press already handled. */
  claim(chord: EditorKeyChord, source: EditorKeySource, now: number): boolean;
}

export function createEditorKeyClaims(): EditorKeyClaims {
  let last: {
    chord: EditorKeyChord;
    source: EditorKeySource;
    at: number;
  } | null = null;
  return {
    claim(chord, source, now) {
      if (
        last &&
        last.source !== source &&
        now - last.at <= SAME_PRESS_MS &&
        last.chord.key.toLowerCase() === chord.key.toLowerCase() &&
        last.chord.shift === chord.shift &&
        last.chord.alt === chord.alt &&
        last.chord.mod === chord.mod
      )
        return false;
      last = { chord, source, at: now };
      return true;
    },
  };
}
