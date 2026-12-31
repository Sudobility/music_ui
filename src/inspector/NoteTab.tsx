/**
 * The selected notes' properties.
 *
 * **It says note values, bar numbers and pitch names, never ticks.**
 * `Duration 480` states the storage format; the reader is looking at a
 * quarter note. The conversions are music_types' `music-vocabulary` (music
 * theory, not panel code) and `durationFieldState` answers "custom" for a
 * length no single notehead spells, rather than relabelling it as the nearest
 * name.
 *
 * **Pitch is edited through the display lens, never round-tripped.** The step,
 * accidental and octave a reader sees on a transposing instrument or inside
 * an `8va` are not what is stored, so a patch is applied to what is *shown*
 * and converted once by `setNotePitch`.
 *
 * **Every field answers for the whole selection.** Where the selected notes
 * agree the value is shown; where they do not it reads "Mixed" and setting it
 * applies to all of them.
 *
 * **The whole tab locks while the transport plays** (`selectEditLocked`):
 * every field on it writes notes. The store refuses the edits regardless; a
 * field that looks live and then does nothing is the worse half of that.
 *
 * Scope: a note's *track* is not editable here (no cross-track "move note"
 * command exists) and the position is editable for one note only (a position
 * typed over several would stack them).
 */
import type { ReactNode } from 'react';
import { Box, Button, Text } from '@sudobility/ui/components';
import {
  changeAccidental,
  changeArticulation,
  changeDuration,
  changeVelocity,
  clearGraceNotes,
  displayedPitchForNote,
  moveNoteToTick,
  noteTextFieldsVisible,
  resizeNotes,
  selectEditLocked,
  selectedNoteIds,
  setDynamic,
  setNotePitch,
  setVoice,
  toGraceNote,
  toggleGlissando,
  toggleOttava,
  toggleTie,
} from '@sudobility/music_editing';
import {
  ACCIDENTAL_OPTIONS,
  ARTICULATION_OPTIONS,
  CUSTOM_DURATION,
  DURATION_NAMES,
  DYNAMIC_OPTIONS,
  MAX_OCTAVE,
  MIN_OCTAVE,
  NO_MARK,
  OTTAVAS,
  PITCH_STEPS,
  durationFieldState,
  durationLabel,
  findEvent,
  findTrack,
  isNoteEvent,
  voiceNumberOf,
} from '@sudobility/music_types';
import type {
  Accidental,
  Articulation,
  DurationName,
  Dynamic,
  NoteEvent,
  Pitch,
} from '@sudobility/music_types';
import { useT } from '../host';
import { IS_WEB } from '../controls';
import { FieldInput } from '../controls/FieldInput';
import { MixedCheckbox, MixedNumberField, MixedSelect } from './controls';
import { EmptyTab, Field } from './Field';
import { BarBeatField, ChordSymbolField, FingeringField } from './note-fields';
import { ReplaceButton } from './ReplaceButton';
import type { ReplaceProps } from './ReplaceButton';
import {
  ACCIDENTAL_PICKER,
  FIELD_LABEL_CLASS,
  MIXED,
  SELECTION_HEADING_CLASS,
  TAB_CLASS,
  TEXT_INPUT_CLASS,
  commonValue,
  hostKey,
} from './shared';
import type { InspectorStore } from './shared';

/**
 * A control of the pitch row. The web's three sit bare in the row, named for
 * assistive technology only; React Native's each carry their word above them,
 * since a sheet's picker shows nothing of what it is for until opened.
 */
function PitchSlot({
  label,
  children,
}: {
  label: string;
  children: ReactNode;
}) {
  if (IS_WEB) return <>{children}</>;
  return (
    <Field label={label} className='flex-1'>
      {children}
    </Field>
  );
}

export function NoteTab({
  store,
  onReplace,
  onOpenReplace,
}: ReplaceProps & { store: InspectorStore }) {
  const t = useT();
  const score = store(s => s.score);
  const selection = store(s => s.selection);
  const pitchDisplay = store(s => s.pitchDisplay);
  // Content is immutable while the transport plays; every field here writes
  // notes, so the whole tab locks.
  const locked = store(selectEditLocked);

  if (!score)
    return <EmptyTab message={t('inspector.noScore')} tone='foreground' />;
  const noteIds = selectedNoteIds(score, selection);
  const notes = noteIds
    .map(id => findEvent(score, id))
    .filter((e): e is NoteEvent => e !== null && isNoteEvent(e));
  const first = notes[0];
  if (!first) return <EmptyTab message={t('inspector.selectNote')} />;

  const shown = (note: NoteEvent): Pitch =>
    displayedPitchForNote(score, note, pitchDisplay);

  const step = commonValue(notes.map(n => shown(n).step));
  const accidentalStr = commonValue(
    notes.map(n => String(shown(n).accidental))
  );
  const octave = commonValue(notes.map(n => shown(n).octave));
  const duration = durationFieldState(notes, score.ppq);
  const velocity = commonValue(notes.map(n => n.velocity));
  const articulation = commonValue(notes.map(n => n.articulation ?? NO_MARK));
  const dynamic = commonValue(notes.map(n => n.dynamic ?? NO_MARK));
  const trackName = commonValue(
    notes.map(n => findTrack(score, n.trackId)?.name ?? '?')
  );
  const tieStart = commonValue(notes.map(n => n.tieStart ?? false));
  const tieStop = commonValue(notes.map(n => n.tieStop ?? false));
  const graceCount = first.graceNotes?.length ?? 0;
  const mixed = t('inspector.mixed');

  /**
   * Answers whether any note changed, so a draft the store refused (an octave
   * outside the compass, the playback lock) goes back to what is stored.
   */
  const applyPitchPatch = (patch: Partial<Pitch>): boolean => {
    let changed = false;
    for (const note of notes) {
      // The patch is against what the reader is *seeing*, so apply it there
      // and convert once. Never a round trip: the stored pitch is replaced
      // outright rather than fed back through the lens.
      if (
        setNotePitch(store, note.id, { ...shown(note), ...patch }, pitchDisplay)
      )
        changed = true;
    }
    return changed;
  };

  /*
    A note value, not a tick count. `durationFieldState` keeps a selection
    that agrees on a length no single notehead spells ("custom": a tie join or
    an import can produce one) apart from one that disagrees ("mixed"). The
    web's picker lists the custom length as an entry of its own; React
    Native's says it in the placeholder.
  */
  const customLabel =
    duration?.kind === 'custom'
      ? t('inspector.customDuration', { ticks: duration.ticks })
      : null;
  const durationValue =
    duration === null
      ? null
      : duration.kind === 'name'
        ? duration.name
        : duration.kind === 'custom' && IS_WEB
          ? CUSTOM_DURATION
          : MIXED;

  const spanButtons = (
    <Box className='flex flex-row flex-wrap gap-2'>
      {OTTAVAS.map(kind => (
        <Button
          key={kind}
          type='button'
          variant={IS_WEB ? 'ghost' : 'secondary'}
          {...(IS_WEB ? { size: 'sm' as const } : { 'aria-label': kind })}
          disabled={locked || notes.length < 2}
          onClick={() => toggleOttava(store, kind)}
        >
          {kind}
        </Button>
      ))}
      <Button
        type='button'
        variant={IS_WEB ? 'ghost' : 'secondary'}
        {...(IS_WEB
          ? { size: 'sm' as const }
          : { 'aria-label': t('inspector.glissando') })}
        disabled={locked || notes.length < 2}
        onClick={() => toggleGlissando(store)}
      >
        {t('inspector.glissando')}
      </Button>
    </Box>
  );

  const graceButtons = (
    <>
      <Button
        type='button'
        variant={IS_WEB ? 'outline' : 'secondary'}
        disabled={locked}
        onClick={() => toGraceNote(store, first.id)}
        {...(IS_WEB
          ? { className: 'w-full px-3 py-1.5 text-sm' }
          : { 'aria-label': t('inspector.makeGraceNote') })}
      >
        {t('inspector.makeGraceNote')}
      </Button>
      {graceCount > 0 ? (
        <Button
          type='button'
          variant='ghost'
          disabled={locked}
          onClick={() => clearGraceNotes(store, [first.id])}
          {...(IS_WEB
            ? { className: 'w-full px-3 py-1 text-xs' }
            : {
                'aria-label': t('inspector.clearGraceNotes', {
                  count: graceCount,
                }),
              })}
        >
          {t('inspector.clearGraceNotes', { count: graceCount })}
        </Button>
      ) : null}
    </>
  );

  /*
    Counted from 1, to match the toolbar's Voice 1 / Voice 2. Editable: moving
    a note between voices is how a second line on one stave is built.
  */
  const voiceField = (
    <MixedNumberField
      label={t('inspector.voice')}
      value={commonValue(notes.map(n => voiceNumberOf(score, n)))}
      min={1}
      integer
      disabled={locked}
      {...(IS_WEB ? {} : { className: 'flex-1' })}
      onCommit={v => setVoice(store, noteIds, Math.round(v) - 1)}
    />
  );

  return (
    <Box className={TAB_CLASS}>
      <Text as='p' className={SELECTION_HEADING_CLASS}>
        {notes.length > 1
          ? t('inspector.notesSelected', { count: notes.length })
          : t('inspector.note')}
      </Text>

      {/* Step, accidental and octave on one row: three halves of one answer
          to "which note is this". */}
      <Box className='flex flex-row gap-2'>
        <PitchSlot label={t('inspector.pitch')}>
          <MixedSelect
            value={step}
            // "Pitch step" to assistive technology: of the three controls on
            // this row it is the letter, not the pitch.
            ariaLabel={t(hostKey(t, 'inspector.pitchStep', 'inspector.pitch'))}
            disabled={locked}
            options={PITCH_STEPS.map(s => ({ value: s, label: s }))}
            onChange={value => {
              applyPitchPatch({ step: value });
            }}
          />
        </PitchSlot>
        <PitchSlot label={t('editor.accidental')}>
          <MixedSelect
            value={accidentalStr}
            ariaLabel={t('editor.accidental')}
            disabled={locked}
            // Symbols in the web's narrow picker, words in a sheet's rows:
            // see `ACCIDENTAL_PICKER`.
            options={
              IS_WEB
                ? ACCIDENTAL_PICKER.map(a => ({
                    value: String(a.value),
                    label: a.label,
                  }))
                : ACCIDENTAL_OPTIONS.map(option => ({
                    value: String(option.value),
                    label: t(option.labelKey),
                  }))
            }
            /*
              Through `changeAccidental`, not `applyPitchPatch`: an accidental
              is a respelling of the selection, and the command already knows
              how to apply one to every selected note at once.
            */
            onChange={value =>
              changeAccidental(store, Number(value) as Accidental)
            }
          />
        </PitchSlot>
        <MixedNumberField
          label={t('inspector.octave')}
          value={octave}
          min={MIN_OCTAVE}
          max={MAX_OCTAVE}
          integer
          disabled={locked}
          {...(IS_WEB ? {} : { className: 'flex-1' })}
          onCommit={v => applyPitchPatch({ octave: v })}
        />
      </Box>

      <Field label={t('inspector.duration')}>
        <MixedSelect
          value={durationValue}
          ariaLabel={t('inspector.duration')}
          disabled={locked}
          {...(!IS_WEB && customLabel ? { placeholder: customLabel } : {})}
          options={[
            /*
              React Native: the host's word for a note value where it has one,
              and music_types' `durationLabel` (what the web picker prints)
              where it does not: the locales name the six plain values and
              none of the dotted and triplet ones.
            */
            ...DURATION_NAMES.map(name => ({
              value: name as string,
              label:
                !IS_WEB && t.exists(`duration.${name}`)
                  ? t(`duration.${name}`)
                  : durationLabel(name),
            })),
            ...(IS_WEB && customLabel
              ? [{ value: CUSTOM_DURATION as string, label: customLabel }]
              : []),
          ]}
          onChange={value => {
            if (value === CUSTOM_DURATION) return;
            if (IS_WEB) resizeNotes(store, noteIds, value as DurationName);
            else changeDuration(store, value as DurationName);
          }}
        />
      </Field>

      {/*
        Where the note sits, counted the way a player counts: bar 1 upwards,
        beat 1 upwards. Editable (typing a bar or a beat moves the note)
        because stating a position exactly is the reason to have this field.
      */}
      {notes.length === 1 ? (
        <BarBeatField
          store={store}
          score={score}
          noteId={first.id}
          tick={first.startTick}
          disabled={locked}
          onCommit={tick => moveNoteToTick(store, first.id, tick)}
        />
      ) : null}

      {/*
        The note's own velocity, which a dynamic does not overwrite: it is the
        *deviation* from the level in force, so an accent inside a quiet
        passage stays an accent. `changeVelocity` rounds and clamps to 0-127
        itself, and answers false for a write it refused.
      */}
      <MixedNumberField
        label={t('inspector.velocity')}
        value={velocity}
        min={0}
        max={127}
        integer
        disabled={locked}
        onCommit={v => changeVelocity(store, v)}
      />

      <Field label={t('inspector.articulation')}>
        <MixedSelect
          value={articulation}
          ariaLabel={t('inspector.articulation')}
          disabled={locked}
          options={ARTICULATION_OPTIONS.map(a => ({
            value: a.value as string,
            label: t(a.labelKey),
          }))}
          onChange={value =>
            changeArticulation(
              store,
              value === NO_MARK ? undefined : (value as Articulation)
            )
          }
        />
      </Field>

      {/*
        The dynamic this note *starts*. It governs until the next marking on
        the track, so it is set on the note a level begins at rather than on
        every note in the passage, which is why the hint says "from here".
      */}
      <Field label={t('inspector.dynamic')} hint={t('inspector.dynamicHint')}>
        <MixedSelect
          value={dynamic}
          ariaLabel={t('inspector.dynamic')}
          disabled={locked}
          // A marking is written the same in every language (`pp` is `pp`),
          // so only the "no dynamic" entry is translated.
          options={DYNAMIC_OPTIONS.map(option => ({
            value: option.value as string,
            label: option.value === NO_MARK ? t(option.labelKey) : option.value,
          }))}
          onChange={value =>
            setDynamic(
              store,
              noteIds,
              value === NO_MARK ? undefined : (value as Dynamic)
            )
          }
        />
      </Field>

      {/* Which part this note is in. Read-only: a note is moved between
          tracks by dragging it, not by retyping the track's name here. */}
      {IS_WEB ? (
        <>
          <Field label={t('inspector.track')}>
            <FieldInput
              value={trackName === MIXED ? '' : (trackName ?? '')}
              {...(trackName === MIXED ? { placeholder: mixed } : {})}
              disabled
              readOnly
              aria-label={t('inspector.trackReadOnly')}
              className={TEXT_INPUT_CLASS}
            />
          </Field>
          {voiceField}
        </>
      ) : (
        <Box className='flex flex-row gap-2'>
          <Field label={t('inspector.track')} className='flex-1'>
            <Text className='text-foreground text-base'>
              {trackName === MIXED || trackName === null ? mixed : trackName}
            </Text>
          </Field>
          {voiceField}
        </Box>
      )}

      {/*
        A tie joins two notes of the *same pitch* into one sounding note. Kept
        apart from the slur, which groups different pitches as one phrase and
        joins nothing.
      */}
      <Box className={IS_WEB ? 'flex flex-row gap-4' : 'flex flex-col gap-3'}>
        <MixedCheckbox
          label={t('inspector.tieStart')}
          checked={tieStart === true}
          indeterminate={tieStart === MIXED}
          disabled={locked}
          onChange={() => toggleTie(store, 'tieStart')}
        />
        <MixedCheckbox
          label={t('inspector.tieStop')}
          checked={tieStop === true}
          indeterminate={tieStop === MIXED}
          disabled={locked}
          onChange={() => toggleTie(store, 'tieStop')}
        />
      </Box>

      {/*
        Free text belonging to one notehead each, so shown for exactly one
        note (`noteTextFieldsVisible`): a draft seeded from the first of
        several notes would overwrite the rest with its value on blur. The
        chord symbol printed above the stave from this note is a free text
        box, because a player's vocabulary is wider than any list.
      */}
      {noteTextFieldsVisible(notes) ? (
        <ChordSymbolField store={store} note={first} disabled={locked} />
      ) : null}
      {noteTextFieldsVisible(notes) ? (
        <FingeringField store={store} note={first} disabled={locked} />
      ) : null}

      {/*
        Spans over the selection: an octave bracket and a slide. Both need two
        notes (a bracket over one note has nothing to span and a slide has
        nothing to slide to) so both disable rather than failing silently.
      */}
      {IS_WEB ? (
        <Box className='flex flex-col gap-2'>
          <Text as='span' className={FIELD_LABEL_CLASS}>
            {t('inspector.spans')}
          </Text>
          {spanButtons}
        </Box>
      ) : (
        <Field label={t('inspector.spans')}>{spanButtons}</Field>
      )}

      {/*
        An ornament belongs to the note after it, so this is offered for one
        selected note and the command decides which note that is. A grace note
        takes no time from the bar: `toGraceNote` takes the note *out* of the
        voice and leaves a rest of the same length.
      */}
      {notes.length !== 1 ? null : IS_WEB ? (
        <Box className='flex flex-col gap-1'>{graceButtons}</Box>
      ) : (
        <Field label={t('inspector.ornaments')}>
          <Box className='flex flex-col gap-2'>{graceButtons}</Box>
        </Field>
      )}

      <ReplaceButton
        store={store}
        scope='notes'
        label={t('inspector.replaceNotes')}
        {...(onReplace ? { onReplace } : {})}
        {...(onOpenReplace ? { onOpenReplace } : {})}
      />
    </Box>
  );
}
