/**
 * The playback hooks render when what they show changes, not when the engine
 * reports.
 *
 * The library reads the registered player's bus (no app-wide singleton), so the
 * test installs a `MockMusicPlayer` and publishes into its real bus exactly as
 * the engine would.
 */
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { act, renderHook } from '@testing-library/react';
import {
  getMusicPlayerIfInitialized,
  initializeMusicPlayer,
  resetMusicPlayer,
} from '@sudobility/music_player/core';
import { MockMusicPlayer } from '@sudobility/music_player/mocks';
import {
  usePlaybackPosition,
  usePlaybackReadout,
  usePlayingPitches,
  useSoundingTrackIds,
} from '../src/hooks/usePlayback';

beforeEach(() => initializeMusicPlayer(new MockMusicPlayer()));
afterEach(() => resetMusicPlayer());

describe('usePlaybackReadout', () => {
  it('renders once per change of text, however many reports arrive', () => {
    const bus = getMusicPlayerIfInitialized()!.bus;
    const beat = (tick: number) => String(Math.floor(tick / 480) + 1);
    let renders = 0;
    const { result } = renderHook(() => {
      renders += 1;
      return usePlaybackReadout(beat);
    });
    const settled = renders;

    // Thirty reports inside one beat, as the engine sends in a second.
    act(() => {
      for (let tick = 0; tick < 480; tick += 16) bus.publishPosition(tick);
    });
    expect(renders).toBe(settled);
    expect(result.current).toBe('1');

    act(() => bus.publishPosition(480));
    expect(renders).toBe(settled + 1);
    expect(result.current).toBe('2');
  });
});

describe('usePlaybackPosition', () => {
  it('is the playhead: the snapshot on mount, then each report as it lands', () => {
    const bus = getMusicPlayerIfInitialized()!.bus;
    act(() => bus.publishPosition(120));
    const { result } = renderHook(() => usePlaybackPosition());
    expect(result.current).toBe(120);
    // On the web a report is delivered inside the report, not a frame later.
    act(() => bus.publishPosition(360));
    expect(result.current).toBe(360);
  });

  it('rests at zero while no player is registered', () => {
    resetMusicPlayer();
    const { result } = renderHook(() => usePlaybackPosition());
    expect(result.current).toBe(0);
  });

  it('follows the bus it is handed', () => {
    const own = new MockMusicPlayer().bus;
    act(() => own.publishPosition(240));
    const { result } = renderHook(() => usePlaybackPosition(own));
    expect(result.current).toBe(240);
    act(() => own.publishPosition(480));
    expect(result.current).toBe(480);
  });
});

describe('the sounding hooks', () => {
  const note = (trackId: string, midi: number) => ({
    noteId: `${trackId}-${midi}`,
    trackId,
    midi,
  });

  it('keeps one track, as one set, until one of its keys moves', () => {
    const bus = getMusicPlayerIfInitialized()!.bus;
    const { result } = renderHook(() => usePlayingPitches('a'));
    act(() => bus.publishSounding([note('a', 60)]));
    const first = result.current;
    expect([...first]).toEqual([60]);
    act(() => bus.publishSounding([note('a', 60), note('b', 72)]));
    expect(result.current).toBe(first);
    act(() => bus.publishSounding([note('a', 60), note('a', 64)]));
    expect([...result.current].sort()).toEqual([60, 64]);
  });

  it('names every sounding track, keeping its identity until the set changes', () => {
    const bus = getMusicPlayerIfInitialized()!.bus;
    const { result } = renderHook(() => useSoundingTrackIds());
    act(() => bus.publishSounding([note('a', 60)]));
    const lit = result.current;
    expect([...lit]).toEqual(['a']);
    act(() => bus.publishSounding([note('a', 60), note('a', 67)]));
    expect(result.current).toBe(lit);
    act(() => bus.publishSounding([note('a', 60), note('b', 67)]));
    expect([...result.current].sort()).toEqual(['a', 'b']);
  });

  it("follows the bus it is handed rather than the registered player's", () => {
    const own = new MockMusicPlayer().bus;
    const { result } = renderHook(() => useSoundingTrackIds(own));
    act(() =>
      getMusicPlayerIfInitialized()!.bus.publishSounding([note('a', 60)])
    );
    expect(result.current.size).toBe(0);
    act(() => own.publishSounding([note('z', 60)]));
    expect([...result.current]).toEqual(['z']);
  });
});
