/**
 * The selected bars' properties.
 *
 * Time and key signature answer for the whole selection ("Mixed" where the
 * bars disagree, and setting one applies to all of them). Everything else is
 * one bar at a time (`measure-fields`): a tempo change, a clef change, a
 * barline, a navigation mark and a repeat are boundaries, and applying one
 * across a span would write the same boundary onto every bar in it.
 *
 * The whole tab locks while the transport plays (`selectEditLocked`): every
 * field here writes the score.
 */
import { Box, Text } from '@sudobility/ui/components';
import {
  selectEditLocked,
  setKeySignature,
  setTimeSignature,
} from '@sudobility/music_editing';
import {
  KEY_MODE_OPTIONS,
  MAX_TIME_SIG_NUMERATOR,
  TIME_SIG_DENOMINATOR_OPTIONS,
  barNumberAt,
  findMeasure,
  keySignatureOptions,
} from '@sudobility/music_types';
import type {
  KeySignature,
  KeySignatureOption,
  Measure,
  TimeSignature,
} from '@sudobility/music_types';
import { useT } from '../host';
import type { MusicT } from '../host';
import { IS_WEB } from '../controls';
import { FieldSlot, SLOT_FIELD_CLASS, SLOT_SELECT_CLASS } from '../dialogs';
import { MixedNumberField, MixedSelect, NumberDraftInput } from './controls';
import { EmptyTab, Field } from './Field';
import {
  BarlineField,
  MeasureClefField,
  MeasureTempoField,
  NavigationFields,
  PickupField,
  RepeatFields,
} from './measure-fields';
import { ReplaceButton } from './ReplaceButton';
import type { ReplaceProps } from './ReplaceButton';
import {
  MIXED,
  SELECTION_HEADING_CLASS,
  TAB_CLASS,
  commonValue,
} from './shared';
import type { InspectorStore, MixedOr } from './shared';

export function MeasureTab({
  store,
  onReplace,
  onOpenReplace,
}: ReplaceProps & { store: InspectorStore }) {
  const t = useT();
  const score = store(s => s.score);
  const selection = store(s => s.selection);
  const locked = store(selectEditLocked);

  if (!score)
    return <EmptyTab message={t('inspector.noScore')} tone='foreground' />;
  const measures = selection.measureIds
    .map(id => findMeasure(score, id))
    .filter((m): m is Measure => m !== null);
  const first = measures[0];

  if (!first)
    return (
      <EmptyTab
        message={t('inspector.selectMeasure')}
        /*
          The second line says how a bar is selected. It is the host's to word
          ("click" on the web, a tap on a phone), so it is shown where the
          host carries the key and left out, rather than printed as a key,
          where it does not.
        */
        {...(IS_WEB || t.exists('inspector.selectMeasureHint')
          ? { hint: t('inspector.selectMeasureHint') }
          : {})}
      />
    );

  const measureIds = selection.measureIds;
  const timeSig = commonValue(measures.map(m => m.timeSignature));
  // A bar that states no key reads as C major, which is what it plays in.
  const keySig = commonValue(
    measures.map(
      (m): KeySignature =>
        m.keySignature ?? { fifths: 0, mode: 'major' as const }
    )
  );
  const keyMode = keySig !== MIXED ? (keySig?.mode ?? 'major') : 'major';

  /*
    The number a player reads, not `index + 1`: a pickup is not counted, so on
    a score that opens with one every bar after it is one lower than its
    position. The canvas gutter, "go to bar" and MusicXML export all go
    through `barNumberAt`. A pickup has no number and is named as what it is.

    A bar selected across every track is one bar with several ids, so the
    numbers are made distinct before deciding between "Bar 3" and a range.
  */
  const grid = score.tracks[0]?.measures ?? [];
  const numbers = [
    ...new Set(
      measures
        .map(m => barNumberAt(grid, m.index))
        .filter((n): n is number => n !== null)
    ),
  ];
  const heading =
    numbers.length === 0
      ? t('inspector.pickup')
      : numbers.length > 1
        ? t('inspector.measureRange', {
            from: Math.min(...numbers),
            to: Math.max(...numbers),
          })
        : t('inspector.measureNumber', { number: numbers[0] });

  const applyTimeSignature = (timeSignature: TimeSignature): boolean | void =>
    setTimeSignature(store, measureIds, timeSignature);
  const applyKeySignature = (keySignature: KeySignature): void => {
    setKeySignature(store, measureIds, keySignature);
  };

  const numerator: MixedOr<number> | null =
    timeSig === MIXED ? MIXED : (timeSig?.numerator ?? null);
  const commitNumerator = (v: number): boolean | void =>
    applyTimeSignature({
      numerator: Math.min(MAX_TIME_SIG_NUMERATOR, Math.max(1, Math.round(v))),
      denominator: timeSig !== MIXED ? (timeSig?.denominator ?? 4) : 4,
    });
  /*
    A picker, not a number: a denominator is one of a handful of note values,
    and there is no nearest one to snap a typed 3 to. `setTimeSignature`
    refuses it, so a free field would look live and then do nothing.
  */
  const denominatorSelect = (className?: string) => (
    <MixedSelect
      value={
        timeSig === MIXED ? MIXED : timeSig ? String(timeSig.denominator) : null
      }
      ariaLabel={t('inspector.timeSigDenominator')}
      disabled={locked}
      {...(className ? { className } : {})}
      options={TIME_SIG_DENOMINATOR_OPTIONS.map(d => ({
        value: String(d),
        label: String(d),
      }))}
      onChange={value =>
        applyTimeSignature({
          numerator: timeSig !== MIXED ? (timeSig?.numerator ?? 4) : 4,
          denominator: Number(value),
        })
      }
    />
  );

  /*
    A key, named. "Key (fifths) 2" is the storage format; the reader is
    looking at D major. The options follow the chosen mode, because two sharps
    is D major or B minor depending on it, which is why the mode picker sits
    beside the key rather than under it.
  */
  const keySelects = (
    <Box className='flex flex-row gap-2'>
      <Box className={IS_WEB ? 'min-w-0' : 'flex-1'}>
        <MixedSelect
          value={
            keySig === MIXED ? MIXED : keySig ? String(keySig.fifths) : null
          }
          ariaLabel={t('inspector.key')}
          disabled={locked}
          options={keySignatureOptions(keyMode).map(option => ({
            value: String(option.fifths),
            label: keyOptionLabel(t, option, keyMode),
          }))}
          onChange={value =>
            applyKeySignature({ fifths: Number(value), mode: keyMode })
          }
        />
      </Box>
      <Box className={IS_WEB ? 'min-w-0' : 'flex-1'}>
        <MixedSelect
          value={keySig === MIXED ? MIXED : (keySig?.mode ?? null)}
          ariaLabel={t('inspector.keyMode')}
          disabled={locked}
          options={KEY_MODE_OPTIONS.map(option => ({
            value: option.value as string,
            label: t(option.labelKey),
          }))}
          onChange={value =>
            applyKeySignature({
              fifths: keySig !== MIXED ? (keySig?.fifths ?? 0) : 0,
              mode: value as KeySignature['mode'],
            })
          }
        />
      </Box>
    </Box>
  );

  const single = measures.length === 1;

  return (
    <Box className={TAB_CLASS}>
      <Text as='p' className={SELECTION_HEADING_CLASS}>
        {heading}
      </Text>

      {IS_WEB ? (
        // The web names each half over its own control.
        <Box className='flex flex-row gap-2'>
          <MixedNumberField
            label={t('inspector.timeSigNumerator')}
            value={numerator}
            min={1}
            max={MAX_TIME_SIG_NUMERATOR}
            disabled={locked}
            onCommit={commitNumerator}
          />
          <Field label={t('inspector.timeSigDenominator')} className='flex-1'>
            {denominatorSelect()}
          </Field>
        </Box>
      ) : (
        <Field label={t('inspector.timeSignature')}>
          {/*
            One height for the two halves of one value, written as the
            fraction it is. The field and the picker size themselves a few
            points apart, so the fraction read as two controls that happened
            to be neighbours.
          */}
          <Box className='flex flex-row items-center gap-2'>
            <FieldSlot grow>
              <NumberDraftInput
                className={SLOT_FIELD_CLASS}
                value={numerator === MIXED ? null : numerator}
                min={1}
                max={MAX_TIME_SIG_NUMERATOR}
                integer
                {...(locked ? { disabled: true } : {})}
                mixedPlaceholder={t('inspector.mixed')}
                aria-label={t('inspector.timeSigNumerator')}
                onCommit={commitNumerator}
              />
            </FieldSlot>
            <Text className='text-muted-foreground text-base'>/</Text>
            <Box className='flex-1'>{denominatorSelect(SLOT_SELECT_CLASS)}</Box>
          </Box>
        </Field>
      )}

      {IS_WEB ? (
        keySelects
      ) : (
        <Field label={t('inspector.key')}>{keySelects}</Field>
      )}

      {/*
        A tempo change at this bar. The transport's own BPM field always edits
        the score's starting tempo; this is how to say "faster from bar 33".
      */}
      {single ? (
        <MeasureTempoField store={store} score={score} measure={first} />
      ) : null}
      {single ? <MeasureClefField store={store} measure={first} /> : null}
      {single ? <BarlineField store={store} measure={first} /> : null}
      {single ? <NavigationFields store={store} measure={first} /> : null}
      {/* The pickup, on bar 1 only: an anacrusis is the run-up to bar 1, and
          a short bar elsewhere is an irregular bar that keeps its number. */}
      {single && first.index === 0 ? (
        <PickupField store={store} measure={first} />
      ) : null}
      {single ? <RepeatFields store={store} measure={first} /> : null}

      <ReplaceButton
        store={store}
        scope='measures'
        label={t('inspector.replaceMeasures')}
        {...(onReplace ? { onReplace } : {})}
        {...(onOpenReplace ? { onOpenReplace } : {})}
      />
    </Box>
  );
}

/**
 * A key picker entry, in the reader's language.
 *
 * `keySignatureOptions` answers the tonic and the count apart because
 * "major", "minor" and "2 sharps" are words a translator owns; its own
 * `label` is an English sentence. The tonic is a note name and reads the same
 * everywhere.
 */
function keyOptionLabel(
  t: MusicT,
  option: KeySignatureOption,
  mode: KeySignature['mode']
): string {
  const accidentals =
    option.accidentalKind === 'none'
      ? t('inspector.keyNoAccidentals')
      : t(
          option.accidentalKind === 'sharp'
            ? 'inspector.keySharps'
            : 'inspector.keyFlats',
          { count: option.accidentalCount }
        );
  return t(
    mode === 'minor' ? 'inspector.keyOptionMinor' : 'inspector.keyOptionMajor',
    { tonic: option.tonic, accidentals }
  );
}
