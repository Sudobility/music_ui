/**
 * React bindings for playback position and sounding notes.
 *
 * Position and sounding notes are not in the store (see music_player's
 * `shared/bus.ts`), so this is how a component reads them. Each hook follows
 * one channel, which is the point: a readout that wants the playhead must not
 * re-render when a note starts, and the piano keyboard must not re-render
 * thirty times a second.
 *
 * **Still isolate these.** `usePlaybackPosition()` at a large component's top
 * level costs that whole subtree a render per engine report while playing.
 *
 * The library reads the player directly (the host's directive: the player is
 * not business logic, so UI may reach it). `bus` defaults to the registered
 * player's, or is passed explicitly by a host with its own player and binding
 * (the published-snapshot page). Before any player is registered every hook
 * here rests at its empty value rather than throwing, so a component renders
 * either way.
 *
 * The two position hooks sit on `useOnPositionFrame`
 * (`transport/usePositionReadout.ts`), which says when a report is delivered
 * on each platform and why. `usePositionReadout(source, format)` is the same
 * readout over any position source (a player binding), and what the
 * transport bar's own readouts use.
 */
import { useEffect, useState } from 'react';
import {
  playingPitchesForTrack,
  samePitchSet,
} from '@sudobility/music_drawing';
import { getMusicPlayerIfInitialized } from '@sudobility/music_player/core';
import type { PlaybackBus, SoundingNote } from '@sudobility/music_types';
import { IS_WEB } from '../controls';
import {
  PLAYER_POSITION,
  useOnPositionFrame,
  usePositionReadout,
} from '../transport/usePositionReadout';
import type { PositionSource } from '../transport/usePositionReadout';
import { useSounding } from './useSounding';

/**
 * The bus a hook follows when it is handed none.
 *
 * The web resolves the registered player's bus at every render, so a player
 * registered after a component mounted is picked up at its next render.
 * React Native leaves it to the subscription, which follows the player
 * itself (`player.onPosition` / `player.onSounding`): a recording double
 * with no bus still drives the view there.
 */
function busOrLive(bus: PlaybackBus | undefined): PlaybackBus | undefined {
  if (bus || !IS_WEB) return bus;
  return getMusicPlayerIfInitialized()?.bus ?? undefined;
}

/** A `PlaybackBus` is a position source as it stands; none means the player's. */
function positionSource(bus: PlaybackBus | undefined): PositionSource {
  return busOrLive(bus) ?? PLAYER_POSITION;
}

/**
 * The playhead, as the engine last reported it. ~30Hz while playing (once per
 * frame on React Native), silent otherwise. `0` while no player is
 * registered.
 */
export function usePlaybackPosition(bus?: PlaybackBus): number {
  const source = positionSource(bus);
  const [tick, setTick] = useState(() => source.positionTick ?? 0);
  /*
    A different bus is a different playhead: start from where that one is. Set
    during render, which is React's own pattern for state derived from a prop
    changing: an effect would paint the old bus's tick once first.
  */
  const [seenSource, setSeenSource] = useState(source);
  if (seenSource !== source) {
    setSeenSource(source);
    setTick(source.positionTick ?? 0);
  }
  useOnPositionFrame(source, setTick);
  // A report that landed between the first render and the subscription.
  useEffect(() => {
    if (source.positionTick !== undefined) setTick(source.positionTick);
  }, [source]);
  return tick;
}

/**
 * Text derived from the playhead, re-rendering only when the text changes.
 *
 * Position reports arrive thirty times a second, and a readout shows far less
 * than that: a bar and beat changes a few times a second and a timecode ten.
 * `format` is read at render, so a new score or tempo applies at once.
 */
export function usePlaybackReadout(
  format: (tick: number) => string,
  bus?: PlaybackBus
): string {
  return usePositionReadout(positionSource(bus), format);
}

const NO_PITCHES: ReadonlySet<number> = new Set();

/**
 * The keys the active track is sounding, kept as the same set until one of
 * them changes.
 *
 * The player reports on every note of every track, and a keyboard shows one:
 * read as the raw sounding notes, the whole row of keys re-rendered for notes
 * it does not show (on a dense multi-track score, most of them).
 * `samePitchSet` decides whether anything this keyboard draws moved.
 *
 * The notes arrive with their track and pitch already resolved by the
 * scheduler, so this is a filter rather than a search of the score, and it is
 * re-run against what is sounding *now* when `activeTrackId` changes, so the
 * keys follow the reader to another part at once rather than at its next
 * note.
 */
export function usePlayingPitches(
  activeTrackId: string | null,
  bus?: PlaybackBus
): ReadonlySet<number> {
  return useSounding(
    busOrLive(bus),
    notes => playingPitchesForTrack(notes, activeTrackId),
    samePitchSet,
    NO_PITCHES
  );
}

const NO_TRACK_IDS: ReadonlySet<string> = new Set();

function sameIdSet(a: ReadonlySet<string>, b: ReadonlySet<string>): boolean {
  if (a === b) return true;
  if (a.size !== b.size) return false;
  for (const id of a) if (!b.has(id)) return false;
  return true;
}

function trackIdsOf(notes: readonly SoundingNote[]): ReadonlySet<string> {
  if (notes.length === 0) return NO_TRACK_IDS;
  return new Set(notes.map(note => note.trackId));
}

/**
 * Which tracks have a note sounding right now, as a set that keeps its
 * identity until the answer changes.
 *
 * What the Spatial 3D view lights up: every track with an active note, rather
 * than the active track's pitches the way the piano keyboard reads them (the
 * stage is meant to be looked at with everything visible). The identity guard
 * is what keeps the view from re-rendering on a note that changed nothing it
 * draws: a second note starting on a track already lit.
 *
 * `@sudobility/music_spatial` never reads the player itself; this is that
 * boundary's caller-side half.
 */
export function useSoundingTrackIds(bus?: PlaybackBus): ReadonlySet<string> {
  return useSounding(busOrLive(bus), trackIdsOf, sameIdSet, NO_TRACK_IDS);
}
