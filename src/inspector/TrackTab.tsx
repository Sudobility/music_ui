/**
 * The selected track's properties.
 *
 * Reflects and invokes only. The track it shows comes from
 * `selectSelectedTrack`, and every edit is a track-slice action. The rules
 * the actions enforce (carrying notes into a new instrument's compass,
 * refusing to delete the last track, resolving a drum kit from a catalogue
 * value, trimming a name and refusing a blank one, snapping a mix value onto
 * the mixer's step) are rules about a score, which is why they live in
 * `music_editing`; and the track slice picks each edit's undo label itself
 * from `commandLabel`, so this tab passes none.
 *
 * The name is a **draft committed on blur** (dispatching per keystroke makes
 * every letter its own undo entry) and it is re-seeded when the track
 * changes. When `renameTrack` declines (blank, or unchanged) the field goes
 * back to the name the track has.
 */
import { useMemo, useState } from 'react';
import { Box, Button, Text } from '@sudobility/ui/components';
import {
  controlLocked,
  selectEditLocked,
  selectSelectedTrack,
} from '@sudobility/music_editing';
import {
  CLEF_OPTIONS,
  instrumentPickerFor,
  isPercussionTrack,
  midiToPitch,
  outOfRangeNoteIds,
  pitchToString,
} from '@sudobility/music_types';
import type { Clef, TrackMixPatch } from '@sudobility/music_types';
import { useT } from '../host';
import { IS_WEB } from '../controls';
import { ConfirmDialog } from '../dialogs';
import { InstrumentIcon } from '../icons/index';
import { SheetPicker } from '../controls/SheetPicker';
import {
  CommitSlider,
  DraftInput,
  MixedCheckbox,
  MixedSelect,
} from './controls';
import { EmptyTab, Field } from './Field';
import { ReplaceButton } from './ReplaceButton';
import type { ReplaceProps } from './ReplaceButton';
import {
  FIELD_LABEL_CLASS,
  HEADING_CLASS,
  SELECT_CLASS,
  TAB_CLASS,
  TEXT_INPUT_CLASS,
  hostKey,
} from './shared';
import type { InspectorStore } from './shared';
import { VisibleTracksField } from './VisibleTracksField';

export function TrackTab({
  store,
  onReplace,
  onOpenReplace,
}: ReplaceProps & { store: InspectorStore }) {
  const t = useT();
  const score = store(s => s.score);
  const track = store(selectSelectedTrack);
  /*
    Content controls lock while the transport plays (name, instrument, kit,
    clef and delete say so rather than looking live and doing nothing); mixing
    does not. Mute, solo, volume and pan reach the engine live, and mixing
    while listening is the point. The exemption is music_editing's
    `MIX_ONLY_CONTROLS`, asked through `controlLocked` by name, so the list of
    what stays live is one decision written down rather than a missing
    `disabled` on four controls.
  */
  const locked = store(selectEditLocked);
  const mixLocked = store(
    s =>
      controlLocked(s, 'trackVolume') ||
      controlLocked(s, 'trackPan') ||
      controlLocked(s, 'trackMute') ||
      controlLocked(s, 'trackSolo')
  );
  // Subscribed, not read once with `getState()`: a read during render goes
  // stale the moment a track is added or removed elsewhere.
  const canDelete = store(s => s.canDeleteTrack());
  const [pendingDelete, setPendingDelete] = useState(false);

  /**
   * What this track holds that its instrument cannot play.
   *
   * Scanned from the score on the score's identity, like the notation's own
   * marks, so the panel and the page agree by construction rather than by two
   * lookups that could drift.
   */
  const trackId = track?.id;
  const outOfRange = useMemo(
    () =>
      outOfRangeNoteIds(score).byTrack.find(
        entry => entry.trackId === trackId
      ) ?? null,
    [score, trackId]
  );

  // Two different nothings: no score at all, and a score with no track
  // selected.
  if (!score)
    return <EmptyTab message={t('inspector.noScore')} tone='foreground' />;
  if (!track) return <EmptyTab message={t('inspector.selectTrack')} />;

  /**
   * Changing the instrument, and the one refusal that has words.
   *
   * `setTrackInstrument` carries the notes into the new instrument's compass
   * by whole octaves, and reports `outOfRange` rather than half-applying when
   * the part is wider than the instrument can play. That is an error toast,
   * through the store's `pushToast`: the queue every other editing refusal
   * reaches.
   */
  const chooseInstrument = (value: string): void => {
    const result = store.getState().setTrackInstrument(track.id, value);
    if (!result.ok && result.reason === 'outOfRange')
      store.getState().pushToast({
        message: t('inspector.instrumentRangeError', {
          instrument: result.instrumentName,
        }),
        severity: 'error',
      });
  };

  /*
    Which list, which value and which title, from music_types'
    `instrumentPickerFor`. **Two lists, not one**: on a percussion track
    `midiProgram` addresses a *kit*, so the melodic catalogue names the wrong
    thing outright (Brush is kit 40 and program 40 is Violin).
    `setTrackInstrument` takes the value either list produces and resolves it.
  */
  const picker = instrumentPickerFor(track);
  const pickerTitle = t(picker.titleKey);
  // The web's field always reads "Instrument"; React Native's reads the
  // list's own title ("Drum kit" on a percussion track).
  const instrumentLabel = IS_WEB ? t('generate.instrument') : pickerTitle;

  // `setTrackMix` clamps and snaps onto the mixer's step itself, and
  // normalizes mute/solo exclusivity.
  const mix = (patch: TrackMixPatch): void => {
    store.getState().setTrackMix(track.id, patch);
  };

  const instrumentPicker = (
    <SheetPicker
      title={pickerTitle}
      aria-label={
        isPercussionTrack(track)
          ? t('inspector.kitOf', { name: track.name })
          : instrumentLabel
      }
      disabled={locked}
      options={picker.options}
      value={picker.value}
      onChange={chooseInstrument}
      {...(SELECT_CLASS ? { className: SELECT_CLASS } : {})}
    />
  );

  return (
    <Box className={TAB_CLASS}>
      <Text as='p' className={HEADING_CLASS}>
        {t('inspector.track')}
      </Text>

      <Field label={t('inspector.name')}>
        <DraftInput
          value={track.name}
          resetKey={track.id}
          // `renameTrack` trims, refuses a blank name and skips an unchanged
          // one; whatever it declines, the field goes back to the name held.
          always
          {...(locked ? { disabled: true } : {})}
          aria-label={t('inspector.name')}
          {...(TEXT_INPUT_CLASS ? { className: TEXT_INPUT_CLASS } : {})}
          onCommit={name => store.getState().renameTrack(track.id, name)}
        />
      </Field>

      <Field label={instrumentLabel}>
        {/*
          The icon beside the picker: a row of instrument names is a wall of
          text, and the shape is what a reader finds a part by. The art is
          music_types', the same drawing the canvas gutter strokes into the
          score.
        */}
        {IS_WEB ? (
          <Box className='flex flex-row items-center gap-1'>
            <InstrumentIcon track={track} className='size-4 shrink-0' />
            {instrumentPicker}
          </Box>
        ) : (
          <Box className='flex flex-row items-center gap-2'>
            <InstrumentIcon track={track} tone='foreground' />
            <Box className='flex-1'>{instrumentPicker}</Box>
          </Box>
        )}
      </Field>

      {/*
        Notes this instrument cannot play, said in words. The notation marks
        them in its own colour, which says *that* something is wrong; this
        says what, beside the instrument picker: the other half of the fix,
        since choosing an instrument that can play the part is as good an
        answer as moving the notes.
      */}
      {outOfRange ? (
        <Text as='p' className={FIELD_LABEL_CLASS}>
          {t('inspector.outOfRange', {
            count: outOfRange.count,
            low: pitchToString(midiToPitch(outOfRange.compass.min)),
            high: pitchToString(midiToPitch(outOfRange.compass.max)),
          })}
        </Text>
      ) : null}

      {/*
        The clef the part *opens* in (`Track.clef`); mid-score changes live on
        the bar, in the Bar tab. "Clef" over the control and "Track clef" as
        its accessible name, which is what tells it from the Bar tab's clef.
      */}
      <Field label={t('importMidi.colClef')}>
        <MixedSelect
          value={track.clef as string}
          ariaLabel={t(hostKey(t, 'inspector.trackClef', 'inspector.clef'))}
          disabled={locked}
          options={CLEF_OPTIONS.map(c => ({
            value: c.value as string,
            label: t(c.labelKey),
          }))}
          onChange={value =>
            store.getState().setTrackClef(track.id, value as Clef)
          }
        />
      </Field>

      {/*
        Each owns its whole row (label, control, readout) so the two line up
        by construction. `Field` is for a label above a control; these carry
        their own label column.
      */}
      <CommitSlider
        label={t('inspector.trackVolume')}
        rowLabel={t('inspector.volume')}
        value={track.volume}
        disabled={mixLocked}
        onCommit={v => mix({ volume: v })}
        kind='volume'
      />
      {/* -1 hard left, 0 centre, 1 hard right: the model's own range. */}
      <CommitSlider
        label={t('inspector.trackPan')}
        rowLabel={t('inspector.pan')}
        value={track.pan}
        disabled={mixLocked}
        onCommit={v => mix({ pan: v })}
        kind='pan'
      />

      <Box className={IS_WEB ? 'flex flex-row gap-4' : 'flex flex-col gap-3'}>
        <MixedCheckbox
          label={t('inspector.mute')}
          checked={track.muted === true}
          disabled={mixLocked}
          onChange={checked => mix({ muted: checked })}
        />
        <MixedCheckbox
          label={t('inspector.solo')}
          checked={track.solo === true}
          disabled={mixLocked}
          onChange={checked => mix({ solo: checked })}
        />
      </Box>

      <VisibleTracksField store={store} />

      {/* Above Delete: rewrite the part, then remove it. */}
      <ReplaceButton
        store={store}
        scope='track'
        label={t('inspector.replaceTrack')}
        {...(onReplace ? { onReplace } : {})}
        {...(onOpenReplace ? { onOpenReplace } : {})}
      />

      {/*
        Destructive, and confirmed: deleting a track takes its music with it,
        and unlike a note there is no visible remnant to hint at what was
        lost. `canDeleteTrack` is the store's own rule, asked rather than
        restated.
      */}
      <Button
        type='button'
        variant='destructive'
        onClick={() => setPendingDelete(true)}
        disabled={!canDelete || locked}
        aria-label={t('inspector.deleteTrack')}
      >
        {t('inspector.deleteTrack')}
      </Button>

      <ConfirmDialog
        open={pendingDelete}
        title={t('inspector.deleteTrack')}
        message={t('inspector.deleteTrackConfirm', { name: track.name })}
        confirmLabel={t('inspector.deleteTrack')}
        destructive
        onConfirm={() => {
          setPendingDelete(false);
          store.getState().removeTrack(track.id);
        }}
        onCancel={() => setPendingDelete(false)}
      />
    </Box>
  );
}
