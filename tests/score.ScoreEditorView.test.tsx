/**
 * The editor's sheet over the layered score surface: a smoke test of the
 * wiring (the full behaviour suite runs in `music_app`, against a mocked 2D
 * context).
 */
import { describe, expect, it, vi } from 'vitest';
import { act, fireEvent, screen } from '@testing-library/react';
import { createAppStore } from '@sudobility/music_lib';
import { twinkleScore } from '@sudobility/music_types/test';
import type { LibraryCopy } from '@sudobility/music_types';
import { ScoreEditorView } from '../src/score';
import { KEY_TEXTS, renderWithHost } from './render';

const controller = {
  bus: { onSounding: () => () => undefined } as never,
  setSoundingRenderDelay: () => undefined,
};
const libraryCopy = {
  selection: () => ({}) as never,
} as unknown as LibraryCopy;

function setup(props: Partial<Parameters<typeof ScoreEditorView>[0]> = {}) {
  const store = createAppStore({ context: {} });
  store.getState().setScore(twinkleScore());
  const utils = renderWithHost(
    <ScoreEditorView
      store={store}
      readOnly
      controller={controller}
      {...(props.chrome === false ? {} : { libraryCopy })}
      {...props}
    />,
    { texts: KEY_TEXTS }
  );
  return { store, ...utils };
}

describe('ScoreEditorView', () => {
  it('draws the sheet through the layered surface', () => {
    setup();
    const box = screen.getByTestId('score-editor-scroll');
    const spacer = screen.getByTestId('score-editor-canvas');
    const content = spacer.parentElement as HTMLElement;
    const canvas = screen.getByTestId('score-canvas');
    expect(box).toContainElement(canvas);
    // The caret is a layer of the canvas, not an element of its own.
    expect(box).toContainElement(
      canvas.querySelector('[data-layer="caret"]') as HTMLElement
    );
    expect(content).toHaveAttribute('role', 'application');
    expect(Number.parseFloat(content.style.height)).toBeGreaterThanOrEqual(400);
  });

  it('uses a host scheduler when given, tells the canvas of a scroll, and lets go at unmount', () => {
    const cancel = vi.fn();
    const scheduler = {
      frame: vi.fn(() => cancel),
      timeout: vi.fn(() => () => undefined),
      now: () => 0,
    };
    const { store, unmount } = setup({
      scheduler,
      readOnly: false,
      chrome: false,
    });
    // A colour change is coalesced to the host's next frame.
    const note =
      store.getState().score!.tracks[0]!.measures[0]!.voices[0]!.events[0]!;
    act(() =>
      store
        .getState()
        .setSelection({ eventIds: [note.id], measureIds: [], trackIds: [] })
    );
    expect(scheduler.frame).toHaveBeenCalled();
    const box = screen.getByTestId('score-editor-scroll');
    box.scrollTop = 30;
    fireEvent.scroll(box);
    unmount();
    // The frame still pending is cancelled with the canvas.
    expect(cancel).toHaveBeenCalled();
  });

  it('read-only: a click selects nothing', () => {
    const { store } = setup();
    const before = store.getState().selection;
    fireEvent.click(screen.getByTestId('score-editor-canvas'), {
      clientX: 200,
      clientY: 80,
    });
    expect(store.getState().selection).toBe(before);
  });

  it('read-only: no editing chrome, and the browser keeps its context menu', () => {
    setup();
    expect(screen.queryByRole('toolbar')).toBeNull();
    expect(
      fireEvent.contextMenu(screen.getByTestId('score-editor-canvas'), {
        clientX: 200,
        clientY: 80,
      })
    ).toBe(true);
  });

  it('the host owns the layout mode when it passes one', () => {
    setup({ layoutMode: 'continuous' });
    expect(screen.getByTestId('score-editor-scroll').style.overflowX).toBe(
      'auto'
    );
  });
});
