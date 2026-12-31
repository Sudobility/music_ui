/**
 * The Measure tab's fields.
 *
 * Each one edits a property of a single bar: its clef, its barline, the
 * navigation marks on it, whether it is a pickup, the tempo in force at it.
 * They are grouped by the tab they serve rather than by shape, because that is
 * how anyone looks for them: "where is the pickup control" has an obvious
 * answer and "where are the selects" does not.
 *
 * All of them are one-bar-at-a-time. A clef change, a barline and a repeat are
 * boundaries; applying one across a span would write the same boundary onto
 * every bar in it.
 *
 * **Reflects and invokes, and decides nothing.** The pickers' lists and
 * sentinels are music_types', and what each field does with a value (the clef
 * options a bar offers, what a typed tempo commits, the pickup lengths, how
 * "1, 2" becomes a volta) is music_editing's and music_types'. Every per-bar
 * field finds the bar on its **own** track (`measureIndexOf`,
 * `trackOfMeasure`), never the first or the active one.
 *
 * The jump labels are not translated on purpose: `D.S. al Coda` is Italian on
 * every edition in every country.
 */
import { Fragment, useEffect, useState } from 'react';
import type { ReactNode } from 'react';
import { Box, Button, Text } from '@sudobility/ui/components';
import {
  commitBarTempo,
  measureClefOptions,
  removeTempoAt,
  selectEditLocked,
  setBarline,
  setClefAtMeasure,
  setNavigation,
  setPickup,
  setRepeats,
} from '@sudobility/music_editing';
import {
  BARLINE_OPTIONS,
  CLEF_LABEL_KEY,
  INHERIT_CLEF,
  NO_JUMP,
  NO_PICKUP,
  REPEAT_JUMPS,
  REPEAT_JUMP_LABEL,
  SINGLE_BARLINE,
  formatEndingNumbers,
  measureIndexOf,
  parseEndingNumbers,
  pickupBeatOptions,
  tempoAtBar,
  trackOfMeasure,
} from '@sudobility/music_types';
import type {
  BarlineStyle,
  Clef,
  Measure,
  RepeatJump,
  Score,
} from '@sudobility/music_types';
import { useT } from '../host';
import { IS_WEB } from '../controls';
import { FieldInput } from '../controls/FieldInput';
import { DraftInput, MixedCheckbox, MixedSelect } from './controls';
import { Field } from './Field';
import { FIELD_LABEL_CLASS, TEXT_INPUT_CLASS } from './shared';
import type { InspectorStore } from './shared';

type NavigationPatch = Parameters<typeof setNavigation>[2];
type RepeatPatch = Parameters<typeof setRepeats>[2];

/**
 * A group of fields under one heading: the navigation marks, the repeats.
 * The web draws it as a block of its own, its ticks side by side; React
 * Native's switches are a row each, in the tab's own column.
 */
function FieldGroup({
  label,
  toggles,
  wrap = false,
  children,
}: {
  label: string;
  toggles: ReactNode;
  /** Web: the ticks wrap onto a second line (four do not fit the panel). */
  wrap?: boolean;
  children: ReactNode;
}) {
  if (IS_WEB)
    return (
      <Box className='flex flex-col gap-2'>
        <Text as='span' className={FIELD_LABEL_CLASS}>
          {label}
        </Text>
        <Box
          className={
            wrap ? 'flex flex-row flex-wrap gap-4' : 'flex flex-row gap-4'
          }
        >
          {toggles}
        </Box>
        {children}
      </Box>
    );
  return (
    <Fragment>
      <Text className={FIELD_LABEL_CLASS}>{label}</Text>
      {toggles}
      {children}
    </Fragment>
  );
}

/**
 * Whether the score opens with a pickup, and how long it is.
 *
 * Offered only on the first bar, because that is what an anacrusis is: the
 * run-up to bar 1. A short bar anywhere else is an irregular bar, which keeps
 * its number and is a different thing.
 *
 * A length, not a switch, measured in beats rather than ticks: "a one-beat
 * pickup" is how a musician describes it, and the tick length follows from
 * the time signature. `pickupBeatOptions` answers the current length and
 * every length shorter than the bar.
 */
export function PickupField({
  store,
  measure,
}: {
  store: InspectorStore;
  measure: Measure;
}) {
  const t = useT();
  const locked = store(selectEditLocked);
  const score = store(s => s.score);
  if (!score) return null;

  const { current, beats } = pickupBeatOptions(measure, score.ppq);

  return (
    <Field label={t('inspector.pickup')}>
      <MixedSelect
        value={current}
        ariaLabel={t('inspector.pickup')}
        disabled={locked}
        options={[
          { value: NO_PICKUP, label: t('inspector.pickupNone') },
          // A pickup shorter than the bar; a full-length one is just a bar.
          ...beats.map(count => ({
            value: String(count),
            label: t('inspector.pickupBeats', { count }),
          })),
        ]}
        onChange={value =>
          setPickup(store, value === NO_PICKUP ? null : Number(value))
        }
      />
    </Field>
  );
}

/**
 * The line at the end of this bar.
 *
 * A section break or the end of the piece; anything else is the ordinary
 * single barline, which is why "Single" is the absence of a value rather than
 * a style of its own. The repeat barlines live in `RepeatFields` and are not
 * offered here: they are independent flags, and a bar can both close a repeat
 * and end the piece.
 */
export function BarlineField({
  store,
  measure,
}: {
  store: InspectorStore;
  measure: Measure;
}) {
  const t = useT();
  const locked = store(selectEditLocked);
  const score = store(s => s.score);
  if (!score) return null;

  const index = measureIndexOf(score, measure.id);
  if (index === null) return null;

  return (
    <Field label={t('inspector.barline')}>
      <MixedSelect
        value={measure.barline ?? SINGLE_BARLINE}
        ariaLabel={t('inspector.barline')}
        disabled={locked}
        options={BARLINE_OPTIONS.map(option => ({
          value: option.value,
          label: t(option.labelKey),
        }))}
        onChange={value =>
          setBarline(
            store,
            index,
            value === SINGLE_BARLINE ? undefined : (value as BarlineStyle)
          )
        }
      />
    </Field>
  );
}

/**
 * The navigation marks on this bar: the sign, the coda, `To Coda`, `Fine` and
 * the jump instruction.
 *
 * On/off for the places and a select for the instruction, because that is
 * what they are: a bar either carries the segno or it does not, while the
 * jump is one choice among six. They are independent (a bar can carry the
 * coda sign and a `Fine`), so setting one never clears another; `toCoda` and
 * `coda` are separate on purpose, since the bar you *leave* from is not the
 * bar the coda begins at.
 */
export function NavigationFields({
  store,
  measure,
}: {
  store: InspectorStore;
  measure: Measure;
}) {
  const t = useT();
  const locked = store(selectEditLocked);
  const score = store(s => s.score);
  if (!score) return null;

  const index = measureIndexOf(score, measure.id);
  if (index === null) return null;

  const patch = (next: NavigationPatch): void => {
    setNavigation(store, index, next);
  };

  return (
    <FieldGroup
      label={t('inspector.navigation')}
      wrap
      toggles={
        <>
          <MixedCheckbox
            label={t('inspector.segno')}
            checked={measure.segno === true}
            disabled={locked}
            onChange={checked => patch({ segno: checked })}
          />
          <MixedCheckbox
            label={t('inspector.coda')}
            checked={measure.coda === true}
            disabled={locked}
            onChange={checked => patch({ coda: checked })}
          />
          <MixedCheckbox
            label={t('inspector.toCoda')}
            checked={measure.toCoda === true}
            disabled={locked}
            onChange={checked => patch({ toCoda: checked })}
          />
          <MixedCheckbox
            label={t('inspector.fine')}
            checked={measure.fine === true}
            disabled={locked}
            onChange={checked => patch({ fine: checked })}
          />
        </>
      }
    >
      <Field label={t('inspector.jump')}>
        <MixedSelect
          value={measure.jump ?? NO_JUMP}
          ariaLabel={t('inspector.jump')}
          disabled={locked}
          options={[
            { value: NO_JUMP, label: t('inspector.jumpNone') },
            ...REPEAT_JUMPS.map(value => ({
              value: value as string,
              label: REPEAT_JUMP_LABEL[value],
            })),
          ]}
          onChange={value =>
            patch({
              jump: value === NO_JUMP ? undefined : (value as RepeatJump),
            })
          }
        />
      </Field>
    </FieldGroup>
  );
}

/**
 * The clef this bar reads in, and whether the bar itself changes it.
 *
 * Shows the clef **in force** rather than `measure.clef`, so it is never blank
 * and never lies: the same rule `MeasureTempoField` follows for an inherited
 * tempo. "Inherit" is offered as its own option and is what clears a change;
 * picking the clef already in force clears it too, since the command refuses
 * to store a marking that would print nothing.
 *
 * Offered on bar 1 as well, where it edits the **part's** clef: that is where a
 * clef is established rather than changed (so it offers no Inherit), and
 * hiding the control there would leave the only way to set a part's clef in
 * the Track tab, a different tab from the one the reader is looking at the
 * bar in.
 */
export function MeasureClefField({
  store,
  measure,
}: {
  store: InspectorStore;
  measure: Measure;
}) {
  const t = useT();
  const locked = store(selectEditLocked);
  const score = store(s => s.score);

  const track = score ? trackOfMeasure(score, measure.id) : null;
  if (!track) return null;

  const index = score ? (measureIndexOf(score, measure.id) ?? 0) : 0;
  const { value, inForce, options } = measureClefOptions(track, index);

  return (
    <Field label={t('inspector.measureClef')}>
      <MixedSelect
        value={value as string}
        ariaLabel={t('inspector.measureClef')}
        disabled={locked}
        options={options.map(option => ({
          value: option as string,
          label:
            option === INHERIT_CLEF
              ? t('inspector.clefInherit', { clef: t(CLEF_LABEL_KEY[inForce]) })
              : t(CLEF_LABEL_KEY[option]),
        }))}
        onChange={next =>
          setClefAtMeasure(
            store,
            measure.id,
            next === INHERIT_CLEF ? undefined : (next as Clef)
          )
        }
      />
    </Field>
  );
}

/**
 * The repeat barlines and volta of one bar.
 *
 * Two independent flags, not one span: a `:|` with no matching `|:` repeats
 * from the start of the piece. The volta is typed as "1, 2" (a bar played on
 * both passes) and parsed by `parseEndingNumbers`, which drops anything that
 * is not a pass number rather than storing a bracket nobody asked for.
 *
 * Says outright that playback ignores repeats. The alternative is a marking
 * that draws and exports correctly and then quietly does nothing when you
 * press play, which is a worse experience than a stated limit; and expanding
 * repeats in playback would break the identity that a playback tick is a score
 * tick, which the caret, the following-scroll and the scrubber all rest on.
 */
export function RepeatFields({
  store,
  measure,
}: {
  store: InspectorStore;
  measure: Measure;
}) {
  const t = useT();
  const locked = store(selectEditLocked);

  const patch = (next: RepeatPatch): void => {
    setRepeats(store, measure.id, next);
  };

  return (
    <FieldGroup
      label={t('editor.repeats')}
      toggles={
        <>
          <MixedCheckbox
            label={t('editor.repeatStart')}
            checked={measure.repeatStart === true}
            disabled={locked}
            onChange={checked => patch({ repeatStart: checked })}
          />
          <MixedCheckbox
            label={t('editor.repeatEnd')}
            checked={measure.repeatEnd === true}
            disabled={locked}
            onChange={checked => patch({ repeatEnd: checked })}
          />
        </>
      }
    >
      <Field label={t('editor.ending')}>
        <DraftInput
          value={formatEndingNumbers(measure.endingNumbers)}
          resetKey={measure.id}
          {...(locked ? { disabled: true } : {})}
          placeholder={t('editor.endingPlaceholder')}
          aria-label={t('editor.ending')}
          {...(TEXT_INPUT_CLASS ? { className: TEXT_INPUT_CLASS } : {})}
          always={IS_WEB}
          onCommit={text =>
            setRepeats(store, measure.id, {
              endingNumbers: parseEndingNumbers(text),
            })
          }
        />
      </Field>
      <Text as='span' className={FIELD_LABEL_CLASS}>
        {t('editor.repeatsPlaybackNote')}
      </Text>
    </FieldGroup>
  );
}

/**
 * The tempo in force at a measure, and whether this measure sets it.
 *
 * Shows the tempo a player would count here (inherited from an earlier event
 * when this bar sets none) so the field is never blank and never lies. Typing
 * a value writes an event at this bar's tick; Remove is offered only when the
 * event is this bar's own, since the starting tempo is not a change and
 * removing it would leave the score with no tempo at all.
 *
 * The draft is held here rather than in `DraftInput`, because it has to go
 * back to what the field showed when the commit is declined.
 */
export function MeasureTempoField({
  store,
  score,
  measure,
}: {
  store: InspectorStore;
  score: Score;
  measure: Measure;
}) {
  const t = useT();
  const locked = store(selectEditLocked);

  const here = tempoAtBar(score, measure);
  const shown = String(Math.round(here.bpm));

  const [draft, setDraft] = useState(shown);
  useEffect(() => {
    setDraft(shown);
  }, [shown, measure.id]);

  /*
    `commitBarTempo` parses, rounds and clamps, edits the bar's own event by id
    when it has one, and writes nothing for blank text or the tempo already in
    force, so blurring an inherited tempo untouched does not turn it into an
    event of this bar's own. When nothing was written the draft goes back to
    what the field showed.
  */
  const commit = (): void => {
    if (!commitBarTempo(store, measure, draft)) setDraft(shown);
  };

  const input = (
    <FieldInput
      value={draft}
      inputMode='numeric'
      {...(locked ? { disabled: true } : {})}
      aria-label={t('inspector.tempoHere')}
      onChange={e => setDraft(e.target.value)}
      onBlur={commit}
      {...(IS_WEB
        ? {}
        : {
            onKeyDown: (e: { key: string }) => {
              if (e.key === 'Enter') commit();
            },
          })}
      {...(TEXT_INPUT_CLASS ? { className: TEXT_INPUT_CLASS } : {})}
    />
  );
  const status =
    here.ownEventId && !here.isStarting ? (
      <Button
        type='button'
        variant='ghost'
        disabled={locked}
        onClick={() => {
          if (here.ownEventId) removeTempoAt(store, here.ownEventId);
        }}
        {...(IS_WEB ? { className: 'self-start px-1 py-0.5 text-xs' } : {})}
      >
        {t('editor.removeTempoChange')}
      </Button>
    ) : (
      <Text as='span' className={FIELD_LABEL_CLASS}>
        {here.ownEventId
          ? t('inspector.tempoStarting')
          : t('inspector.tempoInherited')}
      </Text>
    );

  return (
    <Box className='flex flex-col gap-1'>
      <Field label={t('inspector.tempoHere')}>{input}</Field>
      {status}
    </Box>
  );
}
