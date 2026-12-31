/**
 * The editor's key bindings on the web key source (the contract's
 * `useKeyboardShortcut`: `document` keydown): the bindings are
 * music_editing's; this holds what the hook and its source add: the
 * focused-field and dialog guards, swallowing a claimed key, `enabled`,
 * and unbinding; and that every chord the table claims is heard.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render } from '@testing-library/react';
import { createAppStore, stressScore } from '@sudobility/music_lib';
import { runEditorShortcut } from '@sudobility/music_editing';
import type { ClipboardPrompts } from '@sudobility/music_editing';
import {
  setKeyboardFocusInDialog,
  useEditorShortcuts,
} from '../src/toolbar/useEditorShortcuts';
import {
  EDITOR_KEY_COMBOS,
  createEditorKeyClaims,
} from '../src/toolbar/editorKeys';

// As the web host registers it: a key typed in an open dialog is the dialog's.
setKeyboardFocusInDialog(
  () => !!document.activeElement?.closest('[role="dialog"]')
);

function makeStore() {
  const store = createAppStore({ context: {} });
  store.getState().setScore(stressScore(2, 4));
  return store;
}

function Probe(props: {
  store: ReturnType<typeof makeStore>;
  togglePlay: () => void;
  clipboard?: ClipboardPrompts;
  enabled?: boolean;
}) {
  useEditorShortcuts(
    props.store,
    { togglePlay: props.togglePlay },
    props.clipboard,
    props.enabled
  );
  return null;
}

// A real key press targets the focused element, or the body when there is
// none, and bubbles to `document`, where the shortcuts listen.
function press(init: KeyboardEventInit, target: EventTarget = document.body) {
  const event = new KeyboardEvent('keydown', {
    bubbles: true,
    cancelable: true,
    ...init,
  });
  target.dispatchEvent(event);
  return event;
}

afterEach(() => {
  cleanup();
  document.body.innerHTML = '';
});

describe('useEditorShortcuts (web)', () => {
  it('runs a binding, and swallows the key the editor claimed', () => {
    const store = makeStore();
    const togglePlay = vi.fn();
    render(<Probe store={store} togglePlay={togglePlay} />);

    const n = press({ key: 'n' });
    expect(store.getState().noteInput).toBe(true);
    expect(n.defaultPrevented).toBe(true);

    // `code`, not `key`, says Space on every layout.
    const space = press({ key: 'Unidentified', code: 'Space' });
    expect(togglePlay).toHaveBeenCalledTimes(1);
    expect(space.defaultPrevented).toBe(true);
  });

  it('leaves a key the editor does not bind to the browser', () => {
    render(<Probe store={makeStore()} togglePlay={vi.fn()} />);
    expect(press({ key: 'F5' }).defaultPrevented).toBe(false);
  });

  it('skips keys typed into a field, an editable or an open dialog', () => {
    const store = makeStore();
    const togglePlay = vi.fn();
    render(<Probe store={store} togglePlay={togglePlay} />);

    const input = document.createElement('input');
    const textarea = document.createElement('textarea');
    const dialog = document.createElement('div');
    dialog.setAttribute('role', 'dialog');
    const inDialog = document.createElement('span');
    inDialog.tabIndex = 0;
    dialog.append(inDialog);
    document.body.append(input, textarea, dialog);

    for (const target of [input, textarea, inDialog]) {
      // A key goes to what has the focus.
      target.focus();
      const event = press({ key: ' ', code: 'Space' }, target);
      expect(event.defaultPrevented).toBe(false);
    }
    press({ key: 'n' }, input);
    expect(togglePlay).not.toHaveBeenCalled();
    expect(store.getState().noteInput).toBe(false);

    // Out of the dialog again, the key is the editor's.
    inDialog.blur();
    expect(press({ key: ' ', code: 'Space' }).defaultPrevented).toBe(true);
    expect(togglePlay).toHaveBeenCalledTimes(1);
  });

  it('hears every chord the table claims, and swallows no other', () => {
    // The key source listens per combination, so the combinations are a
    // list beside the table: held to it here, key by key and modifier by
    // modifier, on a twin store given the same presses.
    const store = makeStore();
    const twin = makeStore();
    render(<Probe store={store} togglePlay={vi.fn()} />);
    const keys = [
      ' ',
      'Escape',
      'Delete',
      'Backspace',
      'Enter',
      'Tab',
      'Home',
      'End',
      'PageUp',
      'PageDown',
      'ArrowUp',
      'ArrowDown',
      'ArrowLeft',
      'ArrowRight',
      'F5',
      '.',
      ',',
      '<',
      '>',
      '/',
      '-',
      ...'0123456789',
      ...'abcdefghijklmnopqrstuvwxyz',
    ];
    const differences: string[] = [];
    for (const base of keys)
      for (const ctrlKey of [false, true])
        for (const metaKey of [false, true])
          for (const altKey of [false, true])
            for (const shiftKey of [false, true]) {
              // Shift gives a letter its capital, as a keyboard does.
              const key =
                shiftKey && /^[a-z]$/.test(base) ? base.toUpperCase() : base;
              const claimed = runEditorShortcut(twin, {
                key,
                shift: shiftKey,
                alt: altKey,
                mod: ctrlKey || metaKey,
              });
              const event = press({
                key,
                ...(key === ' ' ? { code: 'Space' } : {}),
                ctrlKey,
                metaKey,
                altKey,
                shiftKey,
              });
              if (event.defaultPrevented !== claimed)
                differences.push(
                  JSON.stringify({ key, ctrlKey, metaKey, altKey, shiftKey })
                );
            }
    expect(differences).toEqual([]);
    // And the two stores were edited alike (ids and stamps are per store).
    const shape = (score: unknown) =>
      JSON.stringify(score, (name, value) =>
        /(^id|Id|Ids|At)$/.test(name) ? undefined : value
      );
    expect(shape(store.getState().score)).toBe(shape(twin.getState().score));
    expect(store.getState().noteInput).toBe(twin.getState().noteInput);
  });

  it('names each combination once', () => {
    expect(new Set(EDITOR_KEY_COMBOS).size).toBe(EDITOR_KEY_COMBOS.length);
  });

  it('handles a press reported by both key sources once', () => {
    // React Native's desktops: the app's shortcut root and the host's native
    // key commands can both report one press, a few milliseconds apart.
    const claims = createEditorKeyClaims();
    const z = { key: 'z', shift: false, alt: false, mod: true };
    expect(claims.claim(z, 'shortcut', 1000)).toBe(true);
    expect(claims.claim(z, 'host', 1003)).toBe(false);
    // A held key repeats from each source: still once per repeat.
    expect(claims.claim(z, 'shortcut', 1033)).toBe(true);
    expect(claims.claim(z, 'host', 1035)).toBe(false);
    // Whichever source reports a repeat first.
    expect(claims.claim(z, 'host', 1066)).toBe(true);
    expect(claims.claim(z, 'shortcut', 1068)).toBe(false);
    // One source alone (a key the menu bar claims) is never dropped.
    expect(claims.claim(z, 'host', 1070)).toBe(true);
    expect(claims.claim(z, 'host', 1071)).toBe(true);
    // Another chord is another press.
    expect(claims.claim({ ...z, shift: true }, 'shortcut', 1072)).toBe(true);
  });

  it('hands cut and paste to the prompts when given them', () => {
    const store = makeStore();
    const clipboard = {
      requestCut: vi.fn(),
      requestPaste: vi.fn(),
      pendingCut: false,
      pendingPaste: false,
      resolveCut: vi.fn(),
      resolvePaste: vi.fn(),
      cancel: vi.fn(),
    } satisfies ClipboardPrompts;
    render(<Probe store={store} togglePlay={vi.fn()} clipboard={clipboard} />);
    press({ key: 'x', ctrlKey: true });
    press({ key: 'v', metaKey: true });
    expect(clipboard.requestCut).toHaveBeenCalledTimes(1);
    expect(clipboard.requestPaste).toHaveBeenCalledTimes(1);
  });

  it('binds nothing when disabled, and unbinds on unmount', () => {
    const store = makeStore();
    const togglePlay = vi.fn();
    const off = render(
      <Probe store={store} togglePlay={togglePlay} enabled={false} />
    );
    press({ key: ' ', code: 'Space' });
    expect(togglePlay).not.toHaveBeenCalled();
    off.unmount();

    const on = render(<Probe store={store} togglePlay={togglePlay} />);
    press({ key: ' ', code: 'Space' });
    expect(togglePlay).toHaveBeenCalledTimes(1);
    on.unmount();
    press({ key: ' ', code: 'Space' });
    expect(togglePlay).toHaveBeenCalledTimes(1);
  });

  it('reads the latest controller without rebinding', () => {
    const store = makeStore();
    const first = vi.fn();
    const second = vi.fn();
    const view = render(<Probe store={store} togglePlay={first} />);
    view.rerender(<Probe store={store} togglePlay={second} />);
    press({ key: ' ', code: 'Space' });
    expect(first).not.toHaveBeenCalled();
    expect(second).toHaveBeenCalledTimes(1);
  });
});
