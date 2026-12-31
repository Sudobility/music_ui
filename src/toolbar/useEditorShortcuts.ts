/**
 * Keyboard shortcuts for the score editor (spec §7's shortcut table):
 *
 * ```
 * Space: play/pause. Escape: clear selection. Delete: delete selected notes.
 * Ctrl/Cmd+Z: undo. Ctrl/Cmd+Shift+Z: redo. Ctrl/Cmd+C: copy. Ctrl/Cmd+X: cut. Ctrl/Cmd+V: paste.
 * ArrowUp/ArrowDown: move pitch up/down (semitone). Shift+Up/Shift+Down: move pitch up/down one octave.
 * ArrowLeft/ArrowRight: move selection backward/forward.
 * Ctrl/Cmd+A: select every note.
 *
 * Note entry, none of it modified so a browser or OS shortcut is never
 * mistaken for a note:
 * A-G: write that pitch at the caret, in the octave nearest the note before it.
 * 1-6: choose the note value. `.`: dot it. R: insert a rest. T: tie. S: slur.
 * N: note input on/off — while on, a click on a stave writes a note there.
 * ```
 *
 * The bindings themselves are `runEditorShortcut` in music_editing, so every
 * platform transposes with the same arrows and writes notes with the same
 * letters. What differs is where keys come from and when one belongs to the
 * platform instead (a focused field, an open dialog): that is `./editorKeys`.
 * The source is the contract's `useKeyboardShortcut` (`document` on the web;
 * a hardware keyboard inside the app's `KeyboardShortcutRoot` on React Native
 * for macOS and Windows; nothing on a phone), and a React Native host may
 * also hand in its desktop key source as `subscribe`.
 *
 * `controller` is injected by the host (the app passes its playback
 * controller; a test passes a fake), so this hook never reaches for an
 * app-wide singleton or eagerly constructs an audio engine.
 */
import { useEffect, useRef } from 'react';
import { UI_PLATFORM } from '@sudobility/ui';
import { useKeyboardShortcut } from '@sudobility/ui/components';
import type { KeyboardShortcutEvent } from '@sudobility/ui/components';
import { runEditorShortcut } from '@sudobility/music_editing';
import type {
  ClipboardPrompts,
  EditingState,
  EditingStoreApi,
} from '@sudobility/music_editing';
import type { EditorKeyChord } from '@sudobility/music_types';
import { musicServices } from '../services';
import {
  EDITOR_KEY_COMBOS,
  chordOf,
  createEditorKeyClaims,
  isKeyboardFocusInDialog,
  type EditorKeySource,
  type SubscribeEditorKeys,
} from './editorKeys';

export { setKeyboardFocusInDialog } from './editorKeys';
export type { SubscribeEditorKeys };

const IS_WEB = UI_PLATFORM === 'web';

/** The slice of a playback controller this hook needs: real-time play/pause, not a score edit. */
export type PlaybackToggle = { togglePlay: () => void | Promise<void> };

export function useEditorShortcuts<T extends EditingState>(
  store: EditingStoreApi<T>,
  controller: PlaybackToggle,
  /**
   * Cut/paste prompts. Optional so a test, or a host that renders the editor
   * without dialogs, still gets working shortcuts, falling back to the store
   * actions' own defaults.
   */
  clipboard?: ClipboardPrompts,
  /**
   * False on a read-only host (the published-snapshot page): every one of
   * these shortcuts is either a score edit or reaches a dialog that is not
   * rendered there. Default true.
   */
  enabled = true,
  /**
   * React Native: the host's desktop key source (its native key commands),
   * heard as well as the keys reaching the app's `KeyboardShortcutRoot`; a
   * press that arrives both ways is handled once. Ignored on the web.
   */
  subscribe?: SubscribeEditorKeys
): void {
  // Read at key time, so a new controller or prompt object does not rebind.
  const latest = useRef({ controller, clipboard, store });
  latest.current = { controller, clipboard, store };
  const claims = useRef(createEditorKeyClaims()).current;

  /** Runs the chord's binding; answers whether the editor claimed the key. */
  const run = useRef(
    (chord: EditorKeyChord, source: EditorKeySource): boolean => {
      const { controller, clipboard, store } = latest.current;
      // React Native's prompts are sheets with no focused field of their own,
      // so a pending one is asked directly; the web's are dialogs, which the
      // focus guard already skips.
      if (!IS_WEB && (clipboard?.pendingCut || clipboard?.pendingPaste))
        return false;
      // The other report of a press already handled: claimed, not run again.
      if (!IS_WEB && !claims.claim(chord, source, Date.now())) return true;
      return runEditorShortcut(store, chord, {
        togglePlay: () => {
          void controller.togglePlay();
        },
        ...(clipboard
          ? {
              requestCut: clipboard.requestCut,
              requestPaste: clipboard.requestPaste,
            }
          : {}),
      });
    }
  ).current;

  const onShortcut = (event: KeyboardShortcutEvent): void => {
    // A key typed in a dialog is the dialog's (a field's never gets here).
    if (IS_WEB && isKeyboardFocusInDialog()) return;
    // Swallowed only when the editor claims it.
    if (run(chordOf(event), 'shortcut')) event.preventDefault();
  };
  // The web cancels a key from the handler, once the editor has claimed it.
  // React Native's desktops cancel natively, by declaring the combination on
  // the `KeyboardShortcutRoot` beforehand.
  const options = { enabled, preventDefault: !IS_WEB };
  // A fixed list: the same hooks, in the same order, on every render.
  for (const combo of EDITOR_KEY_COMBOS)
    useKeyboardShortcut(combo, onShortcut, options);

  useEffect(() => {
    if (!enabled || IS_WEB || !subscribe) return;
    return subscribe(chord => {
      // A key typed into a field is the field's.
      if (musicServices().textInputFocused?.()) return;
      run(chord, 'host');
    });
  }, [enabled, subscribe, run]);
}
