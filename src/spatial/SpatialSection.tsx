/**
 * The Spatial 3D view over a store's score: the editor's, a document's, or a
 * published page's own.
 *
 * Its own subscriber, not part of the editor layout's render:
 * `useSoundingTrackIds` updates on every note of every track, and reading it
 * at the layout's top level would re-render the whole editor (the inspector,
 * the bars, every dialog) on every note-on and note-off while playing. Here
 * it touches only the stage.
 *
 * Reflects and invokes only (`SpatialStage`): every edit is a store action,
 * and `music_spatial` never touches the store or the player itself.
 *
 * What the two platforms do differently, each for its own reason:
 *
 * - **Who switches the mix to the stage.** On React Native this does, for
 *   exactly as long as it is mounted (`setUnpluggedActive(true)` on mount,
 *   false on unmount; `bindPlayer`'s shadow score does the rest). On the web
 *   the host does (`AppLayout`, a published page), since it also decides it
 *   from places this section is not mounted in.
 * - **The map overlay's labels and ink.** React Native passes the host's
 *   texts and the theme's foreground as a colour value, which a native
 *   drawing needs; the web overlay keeps its own labels and inherits the
 *   page's ink.
 */
import { useEffect, useMemo } from 'react';
import type { PlaybackBus } from '@sudobility/music_types';
import { IS_WEB } from '../controls';
import { useT } from '../host';
import { useSoundingTrackIds } from '../hooks/usePlayback';
import { useInk } from '../theme';
import { SpatialStage } from './SpatialStage';
import type { SpatialStageState, SpatialStageStore } from './SpatialStage';

/** What the section reads and calls on a store's state. */
export type SpatialSectionState = SpatialStageState & {
  setUnpluggedActive(active: boolean): void;
};

export type SpatialSectionProps<S extends SpatialSectionState> = {
  /**
   * The store whose score is staged and whose arrangement is moved. The
   * editor's or a document's; a published page's own on that page, where a
   * visitor listens in 3D to a score nobody there edits.
   */
  store: SpatialStageStore<S>;
  /**
   * Force the stage locked or unlocked, overriding the editor's own rule
   * (the arrangement locks while the score's editing is locked, e.g. during
   * playback). A playback-only host passes `false` so the listener and
   * tracks can always be moved; the editor omits it and takes the rule.
   */
  locked?: boolean;
  /**
   * The player's bus, for the sounding notes. The editor leaves it to the
   * default, the registered player; a page with a player of its own passes
   * that player's bus, so the stage lights up to *that* page's playback
   * rather than to an app-wide player nobody started.
   */
  bus?: PlaybackBus;
};

export function SpatialSection<S extends SpatialSectionState>({
  store,
  locked,
  bus,
}: SpatialSectionProps<S>) {
  const t = useT();
  const ink = useInk();
  const soundingTrackIds = useSoundingTrackIds(bus);

  useEffect(() => {
    if (IS_WEB) return;
    store.getState().setUnpluggedActive(true);
    return () => store.getState().setUnpluggedActive(false);
  }, [store]);

  const mapLabels = useMemo(
    () =>
      IS_WEB
        ? undefined
        : {
            stage: t('inspector.unpluggedStage'),
            listener: t('inspector.unpluggedListener'),
            turnHandle: t('inspector.unpluggedTurnHandle'),
            reset: t('inspector.unpluggedReset'),
            wander: t('inspector.unpluggedWander'),
          },
    [t]
  );

  return (
    <SpatialStage
      store={store}
      soundingTrackIds={soundingTrackIds}
      {...(locked === undefined ? {} : { locked })}
      {...(mapLabels ? { mapLabels } : {})}
      {...(IS_WEB ? {} : { color: ink.foreground })}
      className={IS_WEB ? 'h-full w-full' : 'flex-1'}
    />
  );
}
