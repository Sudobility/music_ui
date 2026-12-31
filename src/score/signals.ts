/**
 * Values one small component reads without re-rendering the component that
 * owns them: the score's playback cursor and its scroll offset. Platform-free;
 * the score surface (`./ScoreSurface`) makes them, and a host's own caret
 * (`ScoreSurfaceViewProps.caret`) reads them.
 */
import { useSyncExternalStore } from 'react';
import type { CursorMotion, CursorPath } from '@sudobility/music_drawing';

/** A value one component reads, without re-rendering the one that owns it. */
export type Signal<T> = {
  get: () => T;
  set: (next: T) => void;
  subscribe: (listener: () => void) => () => void;
};

export function createSignal<T>(initial: T): Signal<T> {
  let value = initial;
  const listeners = new Set<() => void>();
  return {
    get: () => value,
    set: next => {
      if (Object.is(next, value)) return;
      value = next;
      listeners.forEach(listener => listener());
    },
    subscribe: listener => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };
}

export function useSignal<T>(signal: Signal<T>): T {
  return useSyncExternalStore(signal.subscribe, signal.get, signal.get);
}

export type CursorState = {
  path: CursorPath | null;
  motion: CursorMotion;
  /** Bumped by every description, so the same motion twice is still news. */
  id: number;
};

/** Content px scrolled. */
export type ScrollOffset = { left: number; top: number };

/** The playback line's width, in CSS pixels / points. */
export const CURSOR_WIDTH = 2;
