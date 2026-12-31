/**
 * The Note tab's fields: the ones with enough logic to be worth their own
 * component rather than a line in the tab body.
 *
 * `BarBeatField` is the interesting one: it reads and writes a position as
 * bar and beat, which is what a musician says, while the model stores ticks.
 * The conversion is music_types' `music-vocabulary`, not here.
 */
import { useEffect, useState } from 'react';
import { Box } from '@sudobility/ui/components';
import { setChordSymbol, setFingering } from '@sudobility/music_editing';
import {
  barBeatCommitTick,
  barBeatForTick,
  findEvent,
  formatBeatForField,
} from '@sudobility/music_types';
import type { NoteEvent, Score } from '@sudobility/music_types';
import { useT } from '../host';
import { IS_WEB } from '../controls';
import { FieldInput } from '../controls/FieldInput';
import { DraftInput } from './controls';
import { Field } from './Field';
import { FIELD_HEIGHT_CLASS, TEXT_INPUT_CLASS } from './shared';
import type { InspectorStore } from './shared';

/**
 * A note's position, as a bar and a beat.
 *
 * Two fields rather than one, because that is how the position is said aloud:
 * "bar 12, beat 3". Beat takes a decimal so an off-beat note can still be
 * stated exactly (a swung eighth is beat 2.5), shown to two places by
 * `formatBeatForField`, and the domain clamps a beat past the end of its bar
 * rather than rejecting it.
 *
 * Two drafts, committed together when either field is left: committing per
 * keystroke would move the note through every intermediate number.
 *
 * **The field always shows what the score holds, and says so when that is not
 * what was typed.** Both fields are re-seeded from the note's tick whatever
 * happened (blank, nonsense, no such bar, a move the store refused) because a
 * position field that kept text the score does not agree with is a field that
 * lies. A refusal is reported instead, through the store's toasts, which is
 * where every other editing refusal arrives; silent, a refused move looked
 * exactly like a typo being snapped back.
 *
 * **Where the note is now is read from the store when `noteId` is given, not
 * from the `tick` prop**, and that is what keeps the refusal honest. On React
 * Native, Return fires the submit *and* (a single-line field blurs on submit)
 * the blur, both before React has re-rendered, so `commit` runs twice against
 * one stale `tick`. The second run recomputed the same target, the move found
 * the note already there and answered false, and the panel announced that a
 * move which had just succeeded could not be made. Against the live tick the
 * second run is `barBeatCommitTick`'s own "the tick it already has is not a
 * move" and does nothing at all.
 */
export function BarBeatField({
  store,
  score,
  noteId,
  tick,
  onCommit,
  disabled,
}: {
  store: InspectorStore;
  score: Score;
  /** Whose position this is: used to re-read the live tick when committing. */
  noteId?: string;
  tick: number;
  /** Whether the move landed: see music_editing's `moveNoteToTick`. */
  onCommit: (tick: number) => boolean;
  disabled?: boolean;
}) {
  const t = useT();
  const position = barBeatForTick(score, tick);
  // Primitives, so the re-seed below runs when the *values* change:
  // `position` is a fresh object every render.
  const bar = position ? String(position.bar) : '';
  const beat = position ? formatBeatForField(position.beat) : '';

  const [barDraft, setBarDraft] = useState(bar);
  const [beatDraft, setBeatDraft] = useState(beat);
  useEffect(() => {
    setBarDraft(bar);
    setBeatDraft(beat);
  }, [bar, beat]);

  if (!position) return null;

  const commit = (): void => {
    // Everything about turning two drafts into a tick (a cleared box is "no
    // change" and never bar 0, a bar the score has not got is nothing to
    // commit, the note's own tick is not a move) is music_types'. Asked
    // against the score as it is *now*, so a second call for the same
    // keypress sees the move already made.
    const live = noteId ? (store.getState().score ?? score) : score;
    const event = noteId ? findEvent(live, noteId) : null;
    const next = barBeatCommitTick(
      live,
      barDraft,
      beatDraft,
      event?.startTick ?? tick
    );
    if (next !== null && !onCommit(next))
      store.getState().pushToast({
        message: t('inspector.moveRefused'),
        severity: 'warning',
      });
    // Back to where the note is, whatever happened: blank, no such bar, or a
    // move the store refused would otherwise leave text on screen the score
    // does not hold. A move that landed re-seeds both from the new tick.
    setBarDraft(bar);
    setBeatDraft(beat);
  };
  // Return commits on React Native, whose keyboard has it as its "done"; the
  // web commits when the field is left.
  const onEnter = IS_WEB
    ? {}
    : {
        onKeyDown: (e: { key: string }) => {
          if (e.key === 'Enter') commit();
        },
      };

  return (
    <Box className='flex flex-row gap-2'>
      <Field label={t('inspector.bar')} className='flex-1'>
        <FieldInput
          value={barDraft}
          inputMode='numeric'
          aria-label={t('inspector.bar')}
          {...(disabled ? { disabled: true } : {})}
          onChange={e => setBarDraft(e.target.value)}
          onBlur={commit}
          {...onEnter}
          {...(TEXT_INPUT_CLASS ? { className: TEXT_INPUT_CLASS } : {})}
        />
      </Field>
      <Field label={t('inspector.beat')} className='flex-1'>
        <FieldInput
          value={beatDraft}
          inputMode='decimal'
          aria-label={t('inspector.beat')}
          {...(disabled ? { disabled: true } : {})}
          onChange={e => setBeatDraft(e.target.value)}
          onBlur={commit}
          {...onEnter}
          {...(TEXT_INPUT_CLASS ? { className: TEXT_INPUT_CLASS } : {})}
        />
      </Field>
    </Box>
  );
}

/**
 * The finger written beside a note.
 *
 * Free text, not a number picker: piano writing uses 1-5, guitar adds `T` for
 * the thumb, and editions write `1-2` for a substitution. A picker would have
 * to refuse two of those.
 *
 * A draft committed on blur, like the track name, or every keystroke would be
 * its own undo entry.
 */
export function FingeringField({
  store,
  note,
  disabled,
}: {
  store: InspectorStore;
  note: NoteEvent;
  disabled?: boolean;
}) {
  const t = useT();
  return (
    <Field label={t('inspector.fingering')}>
      <DraftInput
        value={note.fingering ?? ''}
        resetKey={note.id}
        {...(disabled ? { disabled: true } : {})}
        aria-label={t('inspector.fingering')}
        {...(FIELD_HEIGHT_CLASS ? { className: FIELD_HEIGHT_CLASS } : {})}
        // `setFingering` trims, treats blank as clearing, and skips a value
        // the note already carries, so there is nothing to decide here. The
        // web commits whatever is in the field, on Enter too.
        always={IS_WEB}
        commitOnEnter={IS_WEB}
        onCommit={text => {
          const wrote = setFingering(store, text);
          // React Native puts the field back when nothing was written (text
          // that trims to what the note already carries).
          return IS_WEB ? undefined : wrote;
        }}
      />
    </Field>
  );
}

/**
 * A note's chord symbol, drafted and committed on blur.
 *
 * Stored as typed: `C-7`, `Cmin7` and `Cm7` are one chord written three ways,
 * and only the root is ever parsed. Committing per keystroke would put an
 * undo entry on the history for every character of "Cmaj7(add13)".
 */
export function ChordSymbolField({
  store,
  note,
  disabled,
}: {
  store: InspectorStore;
  note: NoteEvent;
  disabled?: boolean;
}) {
  const t = useT();
  return (
    <Field label={t('inspector.chordSymbol')}>
      <DraftInput
        value={note.chordSymbol ?? ''}
        resetKey={note.id}
        {...(disabled ? { disabled: true } : {})}
        placeholder={t('inspector.chordSymbolPlaceholder')}
        aria-label={t('inspector.chordSymbol')}
        {...(TEXT_INPUT_CLASS ? { className: TEXT_INPUT_CLASS } : {})}
        always={IS_WEB}
        onCommit={text => {
          setChordSymbol(store, note.id, text);
        }}
      />
    </Field>
  );
}
