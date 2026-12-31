/**
 * The shared piano keyboard (`PianoKeyboardView`, `PianoKeyboard`,
 * `KineticViewport`), on the web. The app's own suite
 * (`music_app/src/features/piano-keyboard`) covers the editing rules against
 * the app's services; this holds the wiring the library owns.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, screen } from '@testing-library/react';
import type { ReactElement } from 'react';
import { KEY_TEXTS, renderWithHost } from './render';
import { createAppStore } from '@sudobility/music_lib';
import { twinkleScore } from '@sudobility/music_types/test';
import {
  getMusicPlayerIfInitialized,
  initializeMusicPlayer,
  resetMusicPlayer,
} from '@sudobility/music_player/core';
import { MockMusicPlayer } from '@sudobility/music_player/mocks';
import { keyboardKeys } from '@sudobility/music_drawing';
import { PianoKeyboard, PianoKeyboardView } from '../src/keyboard';

const render = (ui: ReactElement) => renderWithHost(ui, { texts: KEY_TEXTS });

function makeStore() {
  const store = createAppStore({ context: {} });
  store.getState().setScore(twinkleScore());
  return store;
}

/** The scrolling box around the board (the board sits in its centring row). */
function scrollBox(board: HTMLElement): HTMLElement {
  const box = board.closest<HTMLElement>('[data-scrollbar="hidden"]');
  if (!box) throw new Error('no scroll box around the board');
  return box;
}

function key(container: HTMLElement, midi: number): HTMLElement {
  const el = container.querySelector<HTMLElement>(
    `[data-testid="piano-key-${midi}"]`
  );
  if (!el) throw new Error(`no key rendered for midi ${midi}`);
  return el;
}

describe('PianoKeyboardView', () => {
  const noteOn = vi.spyOn(MockMusicPlayer.prototype, 'noteOn');
  const noteOff = vi.spyOn(MockMusicPlayer.prototype, 'noteOff');
  beforeEach(() => {
    initializeMusicPlayer(new MockMusicPlayer());
    noteOn.mockClear();
    noteOff.mockClear();
  });
  afterEach(() => {
    cleanup();
    resetMusicPlayer();
  });

  it('draws the keys on a named board, each a button named for what it sounds', () => {
    const { container } = render(<PianoKeyboardView store={makeStore()} />);
    expect(
      container.querySelectorAll('[data-testid^="piano-key-"]')
    ).toHaveLength(88);
    expect(
      screen.getByRole('img', { name: 'editor.pianoKeyboard' })
    ).toHaveAttribute('data-testid', 'piano-keyboard-board');
    expect(key(container, 60)).toHaveAttribute('role', 'button');
    expect(key(container, 60).getAttribute('aria-label')).toBeTruthy();
  });

  it('auditions a pressed key, draws it held, and writes it on release', () => {
    const store = makeStore();
    const { container } = render(<PianoKeyboardView store={store} />);

    fireEvent.pointerDown(key(container, 60), { pointerId: 1 });
    expect(noteOn).toHaveBeenCalledWith(60, expect.any(Number), false);
    expect(key(container, 60)).toHaveAttribute('data-playing', 'true');

    fireEvent.pointerUp(key(container, 60), { pointerId: 1 });
    expect(noteOff).toHaveBeenCalledWith(60);
    expect(key(container, 60)).toHaveAttribute('data-playing', 'false');
    expect(store.getState().canUndo).toBe(true);
  });

  it('releases a key whose pointer is cancelled', () => {
    const { container } = render(<PianoKeyboardView store={makeStore()} />);
    fireEvent.pointerDown(key(container, 62), { pointerId: 1 });
    fireEvent.pointerCancel(key(container, 62), { pointerId: 1 });
    expect(noteOff).toHaveBeenCalledWith(62);
    expect(key(container, 62)).toHaveAttribute('data-playing', 'false');
  });

  it('lights the active track`s sounding keys only while playing', () => {
    const store = makeStore();
    const { container } = render(<PianoKeyboardView store={store} />);
    const trackId = store.getState().score!.tracks[0]!.id;
    act(() => {
      store.getState().setPlaybackState('playing');
      getMusicPlayerIfInitialized()!.bus.publishSounding([
        { noteId: 'n', trackId, midi: 64 },
      ]);
    });
    expect(key(container, 64)).toHaveAttribute('data-playing', 'true');
    act(() => store.getState().setPlaybackState('paused'));
    expect(key(container, 64)).toHaveAttribute('data-playing', 'false');
  });

  it('renders nothing when collapsed', () => {
    const { container } = render(
      <PianoKeyboardView store={makeStore()} collapsed />
    );
    expect(container.querySelector('[data-testid^="piano-key-"]')).toBeNull();
    expect(screen.queryByTestId('piano-keyboard-board')).toBeNull();
  });

  it('starts a drag from the strip under the keys, never from a key', () => {
    const { container } = render(<PianoKeyboardView store={makeStore()} />);
    const board = screen.getByTestId('piano-keyboard-board');
    // The strip lies in the board, over its bottom edge, as tall as the
    // label gutter; the grab cursor is its own.
    const strip = screen.getByTestId('piano-keyboard-scroll-strip');
    const grip = strip;
    expect(strip.parentElement).toBe(board);
    expect((strip.firstElementChild as HTMLElement).style.height).toBe('24px');
    fireEvent.pointerDown(strip, { pointerId: 7, clientX: 100 });
    expect(grip.className).toContain('cursor-grabbing');
    fireEvent.pointerUp(strip, { pointerId: 7, clientX: 60 });
    expect(grip.className).toContain('cursor-grab');
    expect(grip.className).not.toContain('cursor-grabbing');

    fireEvent.pointerDown(key(container, 60), { pointerId: 8 });
    expect(grip.className).not.toContain('cursor-grabbing');
  });

  it('scrolls the box by a drag of the strip, and plays nothing doing it', () => {
    const { container } = render(<PianoKeyboardView store={makeStore()} />);
    const board = screen.getByTestId('piano-keyboard-board');
    const box = scrollBox(board);
    const strip = screen.getByTestId('piano-keyboard-scroll-strip');
    box.scrollLeft = 300;
    // As a wheel or trackpad leaves it: the drag starts from there.
    fireEvent.scroll(box);

    fireEvent.pointerDown(strip, { pointerId: 7, clientX: 500 });
    fireEvent.pointerMove(strip, { pointerId: 7, clientX: 380 });
    expect(box.scrollLeft).toBe(420);
    // A cancelled pointer lets go as a lifted one does.
    fireEvent.pointerCancel(strip, { pointerId: 7, clientX: 380 });
    fireEvent.pointerMove(strip, { pointerId: 7, clientX: 100 });
    expect(box.scrollLeft).toBe(420);
    expect(noteOn).not.toHaveBeenCalled();

    // A press on a key is the key's: moving it scrolls nothing.
    box.scrollLeft = 300;
    fireEvent.pointerDown(key(container, 60), { pointerId: 1, clientX: 500 });
    fireEvent.pointerMove(board, { pointerId: 1, clientX: 100 });
    expect(box.scrollLeft).toBe(300);
    expect(noteOn).toHaveBeenCalled();
  });

  it('hides the scrollbar and centres the board', () => {
    render(<PianoKeyboardView store={makeStore()} />);
    const board = screen.getByTestId('piano-keyboard-board');
    // The contract's `ScrollArea centerContent`: one row between the box
    // and the board, at least the box's width, that centres a narrower
    // board and grows with a wider one (which scrolls).
    const row = board.parentElement as HTMLElement;
    expect(row).toHaveAttribute('data-slot', 'scroll-area-content');
    expect(row.style.justifyContent).toBe('center');
    expect(row.style.minWidth).toBe('100%');
    expect(row.style.width).toBe('max-content');
    expect(board.className).not.toContain('mx-auto');
    expect(board).toHaveClass('relative');
    // The contract's `ScrollArea hideScrollbar`: the standard property as a
    // style, and the WebKit rule by the attribute it marks the box with.
    const box = row.parentElement as HTMLElement;
    expect(box).toBe(scrollBox(board));
    expect(box.style.scrollbarWidth).toBe('none');
    expect(box).toHaveAttribute('data-scrollbar', 'hidden');
    expect(box.className).not.toContain('webkit-scrollbar');
    expect(
      document.getElementById('sudobility-scroll-area-hide-scrollbar')
        ?.textContent
    ).toContain('[data-scrollbar="hidden"]::-webkit-scrollbar');
  });
});

describe('PianoKeyboard', () => {
  afterEach(cleanup);

  const board = keyboardKeys({
    height: 120,
    track: null,
    pitchDisplay: 'concert',
  });
  // The lowest octave marked as outside the instrument's compass.
  const keys = board.keys.map(k =>
    k.midi < 33 ? { ...k, outOfRange: true } : k
  );

  it('draws a key outside the compass inert, and reports nothing from it', () => {
    const onKeyDown = vi.fn();
    const onKeyUp = vi.fn();
    const { container } = render(
      <PianoKeyboard
        keys={keys}
        width={board.width}
        height={120}
        onKeyDown={onKeyDown}
        onKeyUp={onKeyUp}
      />
    );
    const low = key(container, 21);
    expect(low).toHaveAttribute('aria-disabled', 'true');
    expect(low.className).toContain('cursor-default');
    fireEvent.pointerDown(low, { pointerId: 1 });
    fireEvent.pointerUp(low, { pointerId: 1 });
    fireEvent.pointerCancel(low, { pointerId: 1 });
    expect(onKeyDown).not.toHaveBeenCalled();
    expect(onKeyUp).not.toHaveBeenCalled();

    const playable = key(container, 60);
    expect(playable).not.toHaveAttribute('aria-disabled');
    expect(playable.className).toContain('cursor-pointer');
  });

  it('reports the pointer`s shift on both ends, and a slide off as a release', () => {
    const onKeyDown = vi.fn();
    const onKeyUp = vi.fn();
    const { container } = render(
      <PianoKeyboard
        keys={keys}
        width={board.width}
        height={120}
        onKeyDown={onKeyDown}
        onKeyUp={onKeyUp}
      />
    );
    const el = key(container, 60);
    const capture = vi.fn();
    (el as unknown as { setPointerCapture: unknown }).setPointerCapture =
      capture;
    fireEvent.pointerDown(el, { pointerId: 3, shiftKey: true });
    expect(capture).toHaveBeenCalledWith(3);
    expect(onKeyDown).toHaveBeenCalledWith(60, true);
    fireEvent.pointerUp(el, { pointerId: 3, shiftKey: false });
    expect(onKeyUp).toHaveBeenLastCalledWith(60, false);

    // Capture that throws does not swallow the press.
    (el as unknown as { setPointerCapture: unknown }).setPointerCapture =
      () => {
        throw new Error('not active');
      };
    fireEvent.pointerDown(el, { pointerId: 4 });
    expect(onKeyDown).toHaveBeenCalledTimes(2);
    fireEvent.pointerCancel(el, { pointerId: 4 });
    expect(onKeyUp).toHaveBeenCalledTimes(2);
    expect(onKeyUp).toHaveBeenLastCalledWith(60, false);

    // A pointer taken away with Shift held is a release with Shift held.
    fireEvent.pointerDown(el, { pointerId: 5, shiftKey: true });
    fireEvent.pointerCancel(el, { pointerId: 5, shiftKey: true });
    expect(onKeyUp).toHaveBeenLastCalledWith(60, true);
  });

  it('draws a lit key pressed in, and labels overhanging their keys', () => {
    const { container } = render(
      <PianoKeyboard
        keys={keys}
        width={board.width}
        height={120}
        lit={new Set([60])}
        selected={new Set([62])}
      />
    );
    const lit = key(container, 60);
    expect(lit).toHaveAttribute('data-playing', 'true');
    expect(lit.style.transform).toBe('translate(0px, 2px)');
    expect(lit.style.boxShadow).toContain('inset');
    expect(key(container, 62)).toHaveAttribute('data-selected', 'true');
    expect(key(container, 62).style.transform).toBe('');
    expect(key(container, 62).style.backgroundColor).not.toBe(
      key(container, 64).style.backgroundColor
    );
    const label = lit.querySelector('span');
    expect(label?.textContent).toBe('C4');
    expect(label?.className).toContain('whitespace-nowrap');
    // The board itself takes no pointer; a key takes its own.
    expect((lit.parentElement as HTMLElement).className).toContain(
      'pointer-events-none'
    );
    expect(lit.className).toContain('pointer-events-auto');
  });
});
