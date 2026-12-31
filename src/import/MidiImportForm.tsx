/**
 * What to bring in from a MIDI file, and how to read its timing: the form
 * both import flows show (spec §15).
 *
 * **MIDI is the one format that cannot be imported without deciding things.**
 * A performance has no bar lines, no clefs and no key: every one of those is
 * a guess, and a guess nobody was shown is a guess nobody can correct. The
 * form opens pre-filled (`defaultMidiImportOptions` turns the file's own
 * analysis into a complete answer), so somebody who does not want to think
 * about quantization presses Import and is done; the controls are for the
 * person who does.
 *
 * It holds no state of its own beyond a number field's draft: the options
 * come in, and every change goes out as a patch for
 * `patchMidiImportOptions`, which owns the field rules (the split point
 * clamped to MIDI 0-127 with 0 kept as a note, the minimum duration floored
 * at 0).
 *
 * **The track list is drawn per window.** The web has room for a table
 * (include, track, channel, program, notes, clef). A table with six columns
 * does not fit a phone, and the columns that matter for a decision are which
 * track, how many notes and what clef, so React Native draws a row per track
 * with channel, program and note count as one secondary line. The settings
 * follow suit: a wrapping row of compact fields on the web, a stack of
 * full-width rows on React Native.
 */
import { useState, type ReactNode } from 'react';
import { Box, Button, Checkbox, Input, Text } from '@sudobility/ui/components';
import type {
  MidiImportOptions,
  MidiImportPatch,
  MidiSummary,
} from '@sudobility/music_lib';
import type { Clef, DurationName } from '@sudobility/music_types';
import {
  CLEF_OPTIONS,
  MIDI_GRID_OPTIONS,
  NO_MARK,
  parseNumericDraft,
} from '@sudobility/music_types';
import { IS_WEB, PendingButton, Region } from '../controls';
import { useT } from '../host';
import { CheckToggle } from '../controls/CheckToggle';
import { OptionSelect } from '../controls/OptionSelect';

/** What a trial import would produce, in words. */
export type MidiImportPreview = {
  noteCount: number;
  text: string;
  warnings: readonly string[];
};

export type MidiImportFormProps = {
  /** The file's own analysis. */
  summary: MidiSummary;
  options: MidiImportOptions;
  /** A change, for `patchMidiImportOptions`. */
  onPatch: (patch: MidiImportPatch) => void;
  /** Runs a trial import. Left out, the form offers no preview. */
  onPreview?: () => void;
  /** The preview cannot be asked for right now (work under way, nothing to import). */
  previewDisabled?: boolean;
  /** The preview this form's button started is running: the button spins. */
  previewPending?: boolean;
  preview: MidiImportPreview | null;
  /** Why the last preview failed, where the flow reports it here. */
  previewError?: string | null;
};

const SELECT_TRIGGER_CLASS = 'h-auto w-auto min-w-[8rem] px-2 py-1 text-sm';
const TEXT_INPUT_CLASS = 'w-auto px-2 py-1 text-sm';
const CELL = 'table-cell px-2 py-1.5';
const HEAD_CELL = 'table-cell px-2 py-1.5 font-medium';

/** A setting with its name above it. */
function Setting({ label, children }: { label: string; children: ReactNode }) {
  return (
    <Box className='flex flex-col gap-1'>
      <Text
        as='span'
        className={
          IS_WEB
            ? 'text-muted-foreground text-xs'
            : 'text-muted-foreground text-sm'
        }
      >
        {label}
      </Text>
      {children}
    </Box>
  );
}

/** An on/off setting: the library checkbox on the web, a switch row on React Native. */
function Tick({
  label,
  checked,
  onChange,
}: {
  label: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
}) {
  if (IS_WEB)
    return <Checkbox label={label} checked={checked} onChange={onChange} />;
  return (
    <Box className='flex flex-row items-center justify-between gap-2'>
      <Text className='text-foreground flex-1 text-base'>{label}</Text>
      <CheckToggle label={label} checked={checked} onChange={onChange} />
    </Box>
  );
}

/**
 * A number field that holds what was typed until it is left.
 *
 * The options store a number, and what the field may commit is
 * `patchMidiImportOptions`'s rule, but a field bound straight to that number
 * cannot be emptied: clearing the split point to type a new one would snap
 * straight back to the old value and append to it. So the text is a draft,
 * each keystroke commits what `parseNumericDraft` makes of it (`null` while
 * empty, which the patch reads as "no change" rather than as whatever
 * `Number('')` happens to be), and leaving the field shows what was actually
 * stored.
 */
function NumberDraftInput({
  value,
  onCommit,
  label,
  min,
  max,
}: {
  value: number;
  onCommit: (value: number | null) => void;
  label: string;
  min?: number;
  max?: number;
}) {
  const [draft, setDraft] = useState<string | null>(null);
  return (
    <Input
      /*
        The web's number field with its bounds (attributes the contract does
        not state; they only shape the browser's stepper, the patch clamps);
        React Native's number pad.
      */
      {...(IS_WEB
        ? ({ type: 'number', min, max, className: TEXT_INPUT_CLASS } as object)
        : { inputMode: 'numeric' as const })}
      aria-label={label}
      value={draft ?? String(value)}
      onChange={e => {
        setDraft(e.target.value);
        onCommit(parseNumericDraft(e.target.value));
      }}
      onBlur={() => setDraft(null)}
    />
  );
}

export function MidiImportForm({
  summary,
  options,
  onPatch,
  onPreview,
  previewDisabled = false,
  previewPending = false,
  preview,
  previewError,
}: MidiImportFormProps) {
  const t = useT();

  const setTrack = (
    sourceIndex: number,
    next: Partial<{ include: boolean; clef: Clef }>
  ): void => onPatch({ track: { sourceIndex, ...next } });

  const clefOptions = CLEF_OPTIONS.map(option => ({
    value: option.value,
    label: t(option.labelKey),
  }));
  const selectClass = IS_WEB ? { className: SELECT_TRIGGER_CLASS } : {};

  const summaryLine = (
    <Text
      as='p'
      className={
        IS_WEB
          ? 'text-foreground text-sm font-medium'
          : 'text-muted-foreground text-sm'
      }
    >
      {t('importMidi.summaryLine', {
        count: summary.tracks.length,
        seconds: IS_WEB
          ? summary.durationSeconds.toFixed(1)
          : Math.round(summary.durationSeconds),
        ppq: summary.ppq,
      })}
    </Text>
  );

  const selections = summary.tracks.flatMap(track => {
    const selection = options.trackSelections.find(
      s => s.sourceIndex === track.index
    );
    return selection ? [{ track, selection }] : [];
  });

  const tracks = IS_WEB ? (
    <Box className='border-border overflow-x-auto rounded-md border'>
      <Region
        role='table'
        aria-label={t('importMidi.trackSummary')}
        className='table w-full text-left text-sm'
      >
        <Region role='rowgroup' className='table-header-group'>
          <Region
            role='row'
            className='border-border text-muted-foreground table-row border-b'
          >
            {(
              [
                'importMidi.colInclude',
                'importMidi.colTrack',
                'importMidi.colChannel',
                'importMidi.colProgram',
                'importMidi.colNotes',
                'importMidi.colClef',
              ] as const
            ).map(key => (
              <Region key={key} role='columnheader' className={HEAD_CELL}>
                <Text as='span' className='text-muted-foreground text-sm'>
                  {t(key)}
                </Text>
              </Region>
            ))}
          </Region>
        </Region>
        <Region role='rowgroup' className='table-row-group'>
          {selections.map(({ track, selection }) => (
            <Region
              key={track.index}
              role='row'
              className='border-border text-foreground table-row border-b last:border-b-0'
            >
              <Region role='cell' className={CELL}>
                <Checkbox
                  label={t('importMidi.includeTrack', { name: track.name })}
                  checked={selection.include}
                  onChange={checked =>
                    setTrack(track.index, { include: checked })
                  }
                />
              </Region>
              {[track.name, track.channel, track.program, track.noteCount].map(
                (value, column) => (
                  <Region key={column} role='cell' className={CELL}>
                    <Text as='span' className='text-foreground text-sm'>
                      {String(value)}
                    </Text>
                  </Region>
                )
              )}
              <Region role='cell' className={CELL}>
                <OptionSelect
                  label={t('importMidi.clefOfTrack', { name: track.name })}
                  value={selection.clef}
                  options={clefOptions}
                  onChange={value =>
                    setTrack(track.index, { clef: value as Clef })
                  }
                  className={SELECT_TRIGGER_CLASS}
                />
              </Region>
            </Region>
          ))}
        </Region>
      </Region>
    </Box>
  ) : (
    /* Which tracks to bring, and what stave each lands on. */
    <Region
      aria-label={t('importMidi.trackSummary')}
      className='flex flex-col gap-2'
    >
      {selections.map(({ track, selection }) => {
        const name = track.name || track.instrumentName;
        return (
          <Box
            key={track.index}
            className='border-border flex flex-col gap-2 rounded border p-2'
          >
            <Box className='flex flex-row items-center justify-between gap-2'>
              <Box className='flex flex-1 flex-col'>
                <Text className='text-foreground text-base' numberOfLines={1}>
                  {name}
                </Text>
                {/* Channel, program and note count as one secondary line:
                    they inform the decision without each needing a column
                    of its own on a phone. */}
                <Text className='text-muted-foreground text-sm'>
                  {`${t('importMidi.colChannel')} ${
                    track.channel + 1
                  } · ${t('importMidi.colProgram')} ${track.program} · ${
                    track.noteCount
                  } ${t('importMidi.colNotes')}`}
                </Text>
              </Box>
              <CheckToggle
                label={t('importMidi.includeTrack', { name })}
                checked={selection.include}
                onChange={checked =>
                  setTrack(track.index, { include: checked })
                }
              />
            </Box>
            {selection.include ? (
              <OptionSelect
                label={t('importMidi.clefOfTrack', { name })}
                value={selection.clef}
                options={clefOptions}
                onChange={value =>
                  setTrack(track.index, { clef: value as Clef })
                }
              />
            ) : null}
          </Box>
        );
      })}
    </Region>
  );

  const settings = (
    <>
      <Setting label={t('importMidi.quantizeGrid')}>
        <OptionSelect
          label={t('importMidi.quantizeGrid')}
          value={options.quantizeGrid ?? NO_MARK}
          options={MIDI_GRID_OPTIONS.map(option => ({
            value: option.value,
            label: t(option.labelKey),
          }))}
          onChange={value =>
            onPatch({
              quantizeGrid: value === NO_MARK ? null : (value as DurationName),
            })
          }
          {...selectClass}
        />
      </Setting>

      <Tick
        label={t('importMidi.tripletDetection')}
        checked={options.tripletDetection}
        onChange={checked => onPatch({ tripletDetection: checked })}
      />

      <Setting label={t('importMidi.minDurationShort')}>
        <NumberDraftInput
          min={0}
          label={t('importMidi.minDuration')}
          value={options.minDurationTicks}
          onCommit={minDurationTicks => onPatch({ minDurationTicks })}
        />
      </Setting>

      <Tick
        label={t('importMidi.mergeDuplicates')}
        checked={options.mergeNearDuplicates}
        onChange={checked => onPatch({ mergeNearDuplicates: checked })}
      />

      <Setting label={t('importMidi.sustain')}>
        <OptionSelect
          label={t('importMidi.sustain')}
          value={options.sustainPedal}
          options={[
            { value: 'extend', label: t('importMidi.sustainExtend') },
            { value: 'ignore', label: t('importMidi.sustainIgnore') },
          ]}
          onChange={value =>
            onPatch({ sustainPedal: value as 'extend' | 'ignore' })
          }
          {...selectClass}
        />
      </Setting>

      <Tick
        label={t('importMidi.pianoSplit')}
        checked={options.pianoStaffSplit}
        onChange={checked => onPatch({ pianoStaffSplit: checked })}
      />

      {/* Only meaningful with the split on, so it appears with it rather
          than sitting inert underneath. */}
      {options.pianoStaffSplit ? (
        <Setting label={t('importMidi.splitPoint')}>
          <NumberDraftInput
            min={0}
            max={127}
            label={t('importMidi.splitPointLabel')}
            value={options.splitPointMidi}
            onCommit={splitPointMidi => onPatch({ splitPointMidi })}
          />
        </Setting>
      ) : null}

      <Tick
        label={t('importMidi.detectKey')}
        checked={options.detectKey}
        onChange={checked => onPatch({ detectKey: checked })}
      />
    </>
  );

  const previewButton = onPreview ? (
    IS_WEB ? (
      <PendingButton
        type='button'
        variant='outline'
        aria-label={t('importMidi.previewImport')}
        disabled={previewDisabled}
        pending={previewPending}
        pendingLabel={t('importMidi.preview')}
        onClick={onPreview}
        className='self-start px-3 py-1.5'
      >
        {t('importMidi.preview')}
      </PendingButton>
    ) : (
      <Button
        size='sm'
        variant='secondary'
        aria-label={t('importMidi.previewImport')}
        disabled={previewDisabled}
        onClick={onPreview}
      >
        {t('importMidi.preview')}
      </Button>
    )
  ) : null;

  const previewResult = (
    <>
      {previewError ? <Text>{previewError}</Text> : null}
      {preview ? (
        <Box className={IS_WEB ? 'flex flex-col gap-2' : 'flex flex-col gap-1'}>
          <Text
            as='p'
            {...(IS_WEB ? { className: 'text-foreground text-sm' } : {})}
          >
            {t('importMidi.previewCount', { count: preview.noteCount })}
          </Text>
          <Text
            as='p'
            {...(IS_WEB
              ? { className: 'text-muted-foreground font-mono text-sm' }
              : {})}
          >
            {preview.text}
          </Text>
          {preview.warnings.map((warning, index) =>
            IS_WEB ? (
              <Region
                key={`${index}:${warning}`}
                role='status'
                className='bg-warning/10 rounded-md px-3 py-2'
              >
                <Text as='span' className='text-warning text-sm'>
                  {warning}
                </Text>
              </Region>
            ) : (
              <Text key={index}>{warning}</Text>
            )
          )}
        </Box>
      ) : null}
    </>
  );

  if (IS_WEB) {
    return (
      <>
        {/* Spec §15: MIDI holds performance timing, not notation semantics. */}
        <Region role='status' className='bg-warning/10 rounded-md px-3 py-2'>
          <Text as='span' className='text-warning text-sm'>
            {t('importMidi.performanceTiming')}
          </Text>
        </Region>
        {summaryLine}
        {tracks}
        <Box className='flex flex-row flex-wrap items-end gap-3'>
          {settings}
        </Box>
        {previewButton}
        {previewResult}
      </>
    );
  }
  return (
    <>
      {summaryLine}
      {onPreview ? (
        <Region aria-live='polite' className='flex flex-col gap-2'>
          {previewButton}
          {previewResult}
        </Region>
      ) : null}
      {tracks}
      {settings}
    </>
  );
}
