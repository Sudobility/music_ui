/**
 * What the layered score surface paints, and when: the performance design
 * as assertions. Every canvas element is given a recording 2D context (jsdom
 * has none), so each layer's drawing calls can be counted.
 *
 * - the `base` layer is painted when the content or the scroll window
 *   changes, and not when only the lit notes do;
 * - the `lit` layer is what a change of lit notes paints;
 * - the caret is a layer painted once, and moved and clipped without paint;
 * - the base is clipped to the right of the gutter the `lit` layer draws.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { act, fireEvent, screen } from '@testing-library/react';
import { createAppStore } from '@sudobility/music_lib';
import { TRACK_INFO_WIDTH } from '@sudobility/music_drawing';
import { createMock2DContext } from '@sudobility/music_drawing/test';
import type { Mock2DContext } from '@sudobility/music_drawing/test';
import {
  getMusicPositionSource,
  type SoundingNote,
} from '@sudobility/music_types';
import { twinkleScore } from '@sudobility/music_types/test';
import { ScoreEditorView } from '../src/score';
import { KEY_TEXTS, renderWithHost } from './render';

const contexts = new WeakMap<HTMLCanvasElement, Mock2DContext>();
const original = Object.getOwnPropertyDescriptor(
  HTMLCanvasElement.prototype,
  'getContext'
);
beforeAll(() => {
  Object.defineProperty(HTMLCanvasElement.prototype, 'getContext', {
    configurable: true,
    writable: true,
    value(this: HTMLCanvasElement) {
      let ctx = contexts.get(this);
      if (!ctx) {
        ctx = createMock2DContext(this.width || 800, this.height || 600);
        contexts.set(this, ctx);
        Object.defineProperty(ctx, 'canvas', {
          value: this,
          configurable: true,
        });
      }
      return ctx;
    },
  });
});
afterAll(() => {
  if (original)
    Object.defineProperty(HTMLCanvasElement.prototype, 'getContext', original);
});

/** Frames run by hand, so a coalesced paint happens when the test says. */
function manualScheduler() {
  let pending: (() => void)[] = [];
  return {
    scheduler: {
      frame: (callback: () => void) => {
        pending.push(callback);
        return () => {
          pending = pending.filter(entry => entry !== callback);
        };
      },
      timeout: () => () => undefined,
      now: () => performance.now(),
    },
    flush: () => {
      const run = pending;
      pending = [];
      for (const callback of run) callback();
    },
  };
}

function setup() {
  const store = createAppStore({ context: {} });
  store.getState().setScore(twinkleScore());
  const frames = manualScheduler();
  let sounding: ((notes: readonly SoundingNote[]) => void) | null = null;
  const controller = {
    bus: {
      onSounding: (listener: (notes: readonly SoundingNote[]) => void) => {
        sounding = listener;
        return () => undefined;
      },
    },
    setSoundingRenderDelay: () => undefined,
  };
  const view = renderWithHost(
    <ScoreEditorView
      store={store}
      chrome={false}
      controller={controller}
      scheduler={frames.scheduler}
    />,
    { texts: KEY_TEXTS }
  );
  const sheet = screen.getByTestId('score-canvas');
  const layer = (name: string) => {
    const box = sheet.querySelector(`[data-layer="${name}"]`) as HTMLElement;
    const canvas = box.querySelector('canvas') as HTMLCanvasElement;
    return { box, canvas, ops: () => contexts.get(canvas)?.ops ?? [] };
  };
  return {
    store,
    frames,
    view,
    base: layer('base'),
    lit: layer('lit'),
    caret: layer('caret'),
    sound: (notes: readonly SoundingNote[]) => sounding?.(notes),
  };
}

const count = (ops: { method: string }[], method: string) =>
  ops.filter(op => op.method === method).length;

describe('the layered score surface paints', () => {
  it('the base and the lit layer at mount, each on its own canvas', () => {
    const { base, lit } = setup();
    // The staves are base ink; the active track's notes and the gutter's
    // labels are the lit layer's.
    expect(base.ops().length).toBeGreaterThan(100);
    expect(lit.ops().length).toBeGreaterThan(10);
    expect(count(lit.ops(), 'fillText')).toBeGreaterThan(0);
  });

  it('clips the base to the right of the gutter the lit layer draws', () => {
    const { base, lit } = setup();
    // A layer's clip is its box: the base begins where the gutter ends.
    expect(base.box.style.left).toBe(`${TRACK_INFO_WIDTH}px`);
    expect(base.box.style.width).toBe(`${900 - TRACK_INFO_WIDTH}px`);
    // The drawing itself stays where it was recorded.
    expect(base.canvas.style.transform).toBe(
      `translate(${-TRACK_INFO_WIDTH}px, 0px)`
    );
    expect(lit.box.style.left).toBe('0px');
    expect(lit.box.style.width).toBe('900px');
  });

  it('only the lit layer when the lit notes change', () => {
    const { store, frames, base, lit, sound } = setup();
    frames.flush();
    const baseOps = base.ops().length;
    const litOps = lit.ops().length;
    const track = store.getState().score!.tracks[0]!;
    const note = track.measures[0]!.voices[0]!.events[0]!;
    act(() => {
      sound([{ noteId: note.id, trackId: track.id, midi: 60 }]);
      frames.flush();
    });
    expect(lit.ops().length).toBeGreaterThan(litOps);
    expect(base.ops().length).toBe(baseOps);
  });

  it('the base again when the window scrolls', () => {
    const { frames, base } = setup();
    frames.flush();
    const baseOps = base.ops().length;
    const box = screen.getByTestId('score-editor-scroll');
    box.scrollTop = 20;
    fireEvent.scroll(box);
    // Painted in the scroll event itself, not a frame later.
    expect(base.ops().length).toBeGreaterThan(baseOps);
  });

  it('the caret once, then moves and clips it without painting', async () => {
    const { store, caret } = setup();
    const painted = count(caret.ops(), 'fillRect');
    expect(painted).toBeGreaterThan(0);
    expect(caret.canvas.style.opacity).toBe('1');
    const before = caret.canvas.style.transform;
    const second = store.getState().score!.tracks[0]!.measures[1]!;
    // The binding decides once the burst of notifications is over.
    await act(async () => {
      getMusicPositionSource().moveTo(
        second.startTick + Math.round(second.durationTicks / 2)
      );
    });
    expect(caret.canvas.style.transform).not.toBe(before);
    // Hidden left of the gutter: the caret's box begins at its right edge.
    expect(caret.box.style.left).toBe(`${TRACK_INFO_WIDTH}px`);
    // A scroll places it again; still no paint.
    const box = screen.getByTestId('score-editor-scroll');
    const top = caret.box.style.top;
    box.scrollTop = 12;
    fireEvent.scroll(box);
    expect(Number.parseFloat(caret.box.style.top)).toBe(
      Number.parseFloat(top) - 12
    );
    expect(count(caret.ops(), 'fillRect')).toBe(painted);
    await act(async () => getMusicPositionSource().moveTo(0));
  });
});
