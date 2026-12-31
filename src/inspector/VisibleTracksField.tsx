/**
 * Which tracks the page shows: a row per track, the last one showing held on.
 *
 * Offered only where there is something to choose (`trackPickerVisible`: more
 * than one track). The last visible track cannot be hidden: a page showing no
 * staves at all has nothing to bring them back from.
 */
import { Text } from '@sudobility/ui/components';
import {
  selectVisibleTrackIds,
  trackPickerVisible,
} from '@sudobility/music_editing';
import { useT } from '../host';
import { IS_WEB, Region } from '../controls';
import { MixedCheckbox } from './controls';
import { FIELD_LABEL_CLASS } from './shared';
import type { InspectorStore } from './shared';

export function VisibleTracksField({ store }: { store: InspectorStore }) {
  const t = useT();
  const tracks = store(s => s.score?.tracks);
  const visibleTrackIds = store(selectVisibleTrackIds);
  const visible = store(trackPickerVisible);
  if (!visible || !tracks) return null;

  const shown = new Set(visibleTrackIds);
  const toggle = (trackId: string, checked: boolean) => {
    // In score order whatever order they were ticked in, so the stored list
    // reads the way the page does.
    const next = tracks
      .map(track => track.id)
      .filter(id => (id === trackId ? checked : shown.has(id)));
    if (next.length > 0) store.getState().setVisibleTracks(next);
  };

  return (
    <Region
      role='group'
      aria-label={t('inspector.visibleTracks')}
      className={IS_WEB ? 'flex flex-col gap-1' : 'flex flex-col gap-2'}
    >
      <Text as='span' className={FIELD_LABEL_CLASS}>
        {t('inspector.visibleTracks')}
      </Text>
      {tracks.map(track => (
        <MixedCheckbox
          key={track.id}
          label={track.name}
          truncate
          checked={shown.has(track.id)}
          // The last one showing stays: see the file comment.
          disabled={shown.has(track.id) && shown.size === 1}
          onChange={checked => toggle(track.id, checked)}
        />
      ))}
    </Region>
  );
}
