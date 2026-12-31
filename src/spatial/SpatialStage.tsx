/**
 * The Spatial 3D stage over a store's score: `@sudobility/music_spatial`'s
 * `SpatialView` (web and React Native) wired to the store's arrangement
 * actions. One implementation for both platforms.
 *
 * Reflects and invokes only. Every edit is a store action, because the rules
 * those enforce are rules about a score; the spatial package never touches
 * the store or the player itself.
 *
 * `SpatialSection` (beside this file) is the section a layout mounts: it
 * reads which tracks are sounding and adds what differs per platform (the
 * map's labels and ink colour, whether mounting the stage switches the mix
 * to it).
 */
import { useStore } from 'zustand';
import { SpatialView } from '@sudobility/music_spatial';
import type { MapOverlayLabels } from '@sudobility/music_spatial';
import { controlLocked, selectEditLocked } from '@sudobility/music_editing';
import type {
  Score,
  UnpluggedListener,
  UnpluggedPoint,
} from '@sudobility/music_types';

/** What the stage reads and calls on a store's state. */
export type SpatialStageState = Parameters<typeof selectEditLocked>[0] & {
  readonly score: Score | null;
  setUnpluggedListener(patch: Partial<UnpluggedListener>): void;
  setUnpluggedTrackPosition(trackId: string, point: UnpluggedPoint): void;
  resetUnpluggedArrangement(): void;
  setActiveTrack(trackId: string): void;
};

/** The editor's store, a document's, or a published page's own. */
export type SpatialStageStore<S extends SpatialStageState> = {
  getState(): S;
  getInitialState(): S;
  subscribe(listener: (state: S, previous: S) => void): () => void;
};

export type SpatialStageProps<S extends SpatialStageState> = {
  /** The store whose score is staged and whose arrangement is moved. */
  store: SpatialStageStore<S>;
  /** Track ids with a note sounding right now. */
  soundingTrackIds: ReadonlySet<string>;
  /**
   * Force the stage locked or unlocked, overriding the editor's own rule
   * (the arrangement locks while the score's editing is locked, e.g. during
   * playback). A playback-only host passes `false` so the listener and
   * tracks can always be moved; the editor omits it and takes the rule.
   */
  locked?: boolean;
  /** The map overlay's labels. Left out, the spatial package's own. */
  mapLabels?: MapOverlayLabels;
  /** The host's text colour for the map overlay's listener and buttons. */
  color?: string;
  /** Sizes the stage in its parent (`h-full w-full`, `flex-1`). */
  className?: string;
};

export function SpatialStage<S extends SpatialStageState>({
  store,
  soundingTrackIds,
  locked,
  mapLabels,
  color,
  className,
}: SpatialStageProps<S>) {
  const score = useStore(store, s => s.score);
  const ruleLocked = useStore(
    store,
    s => selectEditLocked(s) && controlLocked(s, 'unpluggedArrangement')
  );

  // `score` is asserted by the caller's layout: the stage has no empty-score
  // affordance of its own.
  if (!score) return null;
  return (
    <SpatialView
      score={score}
      soundingTrackIds={soundingTrackIds}
      locked={locked ?? ruleLocked}
      // Every listener move — a drag, a keyboard nudge, or an auto-mode
      // ("Wander") step — commits to the one source of truth,
      // `score.unplugged.listener`, which the synth mixes from and the stage
      // camera reads. One location, written here and read by both.
      onMoveListener={patch => store.getState().setUnpluggedListener(patch)}
      onMoveTrack={(trackId, point) =>
        store.getState().setUnpluggedTrackPosition(trackId, point)
      }
      onResetArrangement={() => store.getState().resetUnpluggedArrangement()}
      // The active track follows whatever the listener is facing: the
      // inspector, the keyboard and the notation highlight then all show
      // the part being looked at. Turning away from everything keeps the
      // last one rather than clearing it — an inspector with nothing in it
      // is not a better answer than the last instrument looked at.
      onFacingTrackChange={trackId => {
        if (trackId) store.getState().setActiveTrack(trackId);
      }}
      mapLabels={mapLabels}
      color={color}
      className={className}
    />
  );
}
