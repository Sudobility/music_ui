/**
 * One modal for all three Replace actions, parameterised by scope.
 *
 * Settings only. Submitting starts a background job and closes: there is no
 * candidate list and no accept step, because the result lands minutes later
 * when the person who asked for it is very likely elsewhere. That follows
 * from the job model rather than being a simplification of it.
 *
 * Absent on purpose: instrumentation, measure count, tempo, key and time
 * signature. All of those are fixed by the region being replaced, and a
 * disabled control that can never apply is worse than no control.
 *
 * The scopes differ in one way worth knowing: **Replace Notes is the region
 * deliberately not snapped to measures**. `prepareReplacement` handles that;
 * nothing here decides what a region is.
 *
 * **What will be overwritten is said first.** Handed the `region`
 * (music_types' `replacementRegion`), the form opens on a summary line (how
 * many notes, on which track) and a warning when a non-contiguous selection
 * is about to be replaced as its bounding span, and Replace is live exactly
 * when there is a region. `canSubmit` is the older, blunter form of the same
 * gate, for a host that has no region to hand over: it says nothing about
 * what is replaced.
 */
import { useEffect, useMemo, useState } from 'react';
import { Box, Checkbox, FormModal, Text } from '@sudobility/ui/components';
import {
  GENERATE_SCORE_COMPLEXITY_OPTIONS,
  GENERATE_SCORE_MOOD_OPTIONS,
  REPLACE_PRESET_KEYS,
  buildReplaceSubmission,
  complexityLabelKey,
  defaultReplaceSubmission,
  labelledOptions,
  moodLabelKey,
  optionalFromPicker,
  optionalToPicker,
  replacePresetLabelKey,
  type GenerateScoreComplexity,
  type ReplaceDraft,
} from '@sudobility/music_lib';
import type {
  ReplaceScope,
  ReplaceSubmission,
  ReplacementRegion,
} from '@sudobility/music_types';
import { IS_WEB } from '../controls';
import { useT } from '../host';
import type { MusicT } from '../host';
import { CheckToggle } from '../controls/CheckToggle';
import { ChoiceMenu } from '../controls/ChoiceMenu';
import { MultilineInput } from '../controls/MultilineInput';
import { OptionSelect } from '../controls/OptionSelect';
import { FormField } from './FormField';
import { useStyleOptions } from './options';
import { useGenerationModel } from './useGenerationModel';
import type { GenerationModelStore } from './useGenerationModel';

// `ReplaceSubmission` lives in music_types beside `prepareReplacement`,
// which turns it into a request: the shape of what is asked for is part of
// asking, not part of the dialog that collects it.
export type { ReplaceSubmission } from '@sudobility/music_types';

export type ReplaceMusicDialogProps = {
  open: boolean;
  scope: ReplaceScope;
  /**
   * What will be overwritten. `null` disables submission; a region is
   * summarised above the form. Omit it (rather than passing `null`) only
   * when gating on `canSubmit` instead.
   */
  region?: ReplacementRegion | null;
  /** Name of the track being replaced, for the summary line. */
  trackLabel?: string;
  /**
   * False when there is nothing to replace; disables submission. For a host
   * with no `region` to hand over; ignored when `region` is given.
   */
  canSubmit?: boolean;
  onClose: () => void;
  onSubmit: (submission: ReplaceSubmission) => void;
  /** The bars the region touches times its tracks: what the server bills. */
  estimatedCredits?: number;
  /**
   * True while the job is being submitted: Replace spins and the dialog
   * stays open, every way out refused, until the server has answered.
   */
  submitting?: boolean;
  /**
   * Where the model preference (`generationVariant`) lives: the web's editor
   * store (defaults to the app-wide one), or a React Native app's
   * device-prefs store. Without one on React Native there is no Model picker
   * and the request carries the default backend.
   */
  store?: GenerationModelStore;
};

/**
 * The locale key naming each scope.
 *
 * Keys rather than the words: a `Record` of literal English strings renders
 * as English in the Chinese build.
 */
const TITLE_KEYS: Record<ReplaceScope, string> = {
  notes: 'replace.notesTitle',
  measures: 'replace.measuresTitle',
  track: 'replace.trackTitle',
};

const SELECT_CLASS = IS_WEB
  ? 'h-auto w-full justify-between px-2 py-1.5 text-sm'
  : undefined;

function ignore(): void {}

/**
 * What is about to be overwritten.
 *
 * Takes `t` rather than calling a hook: this is a plain function, and the
 * counts pluralise through the host rather than by appending an "s", which
 * only works in English.
 */
function summarise(
  region: ReplacementRegion,
  trackLabel: string | undefined,
  t: MusicT
): string {
  const tracks = region.range.trackIds.length;
  const where =
    trackLabel && tracks === 1
      ? t('replace.onTrack', { name: trackLabel })
      : t('replace.onTracks', { count: tracks });
  return t('replace.summary', { count: region.noteCount, where });
}

/** One "keep this" constraint: a tick in the web's grid, a switch row on a touch screen. */
function Constraint({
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
    <Box className='flex flex-row items-center justify-between py-1'>
      <Text className='text-foreground flex-1 text-base'>{label}</Text>
      {/* React Native's side of the shared toggle: the platform switch. */}
      <CheckToggle label={label} checked={checked} onChange={onChange} />
    </Box>
  );
}

export function ReplaceMusicDialog({
  open,
  scope,
  region,
  trackLabel,
  canSubmit,
  onClose,
  onSubmit,
  estimatedCredits = 0,
  submitting = false,
  store,
}: ReplaceMusicDialogProps) {
  const t = useT();
  const model = useGenerationModel(store);
  const { selected } = model;
  // `region !== null` when the host hands the region over; the older boolean
  // otherwise.
  const replaceable =
    region !== undefined ? region !== null : canSubmit !== false;
  // An older React Native host carries the field's name under its earlier key.
  const instructionLabel = t(
    IS_WEB || t.exists('replace.instruction')
      ? 'replace.instruction'
      : 'generate.prompt'
  );
  /*
    The form's defaults and what it submits are music_lib's
    (`defaultReplaceSubmission`/`buildReplaceSubmission`): nothing preserved,
    `moderate` complexity, the remembered backend, so the same instruction
    over the same bars sends the same request from either device.
  */
  const [draft, setDraft] = useState<ReplaceDraft>(defaultReplaceSubmission);
  // Bumped per opening: the presets menu starts closed each time.
  const [opening, setOpening] = useState(0);
  const patch = (next: Partial<ReplaceDraft>): void =>
    setDraft(d => ({ ...d, ...next }));
  const setConstraint =
    (key: keyof ReplaceDraft['constraints']) =>
    (checked: boolean): void =>
      setDraft(d => ({
        ...d,
        constraints: { ...d.constraints, [key]: checked },
      }));

  /*
    Reopening for a different selection must not inherit the last one's
    instruction, which would silently apply to music it was not written for.

    The web keeps the rest of the form between openings (and follows the
    model preference as it changes). A React Native sheet starts over, per
    opening and per scope ("simplify this passage" carried from a Replace
    Notes into a Replace Track is a different request than it looks like),
    and reads the remembered model at open only: choosing a model in the open
    sheet writes the pref, and that must not reset the form under the
    reader's hands.
  */
  const followed = IS_WEB ? selected : null;
  useEffect(() => {
    if (!open) return;
    if (IS_WEB) setDraft(d => ({ ...d, instruction: '', variant: selected }));
    else setDraft({ ...defaultReplaceSubmission(), variant: selected });
    setOpening(count => count + 1);
  }, [open, scope, followed]);

  /*
    The whole style and mood vocabularies, translated and sorted, as New
    Project offers them. Styles sit under their families on the web; a native
    select draws no headings, so each style names its family.
  */
  const styleOptions = useStyleOptions();
  const moodOptions = useMemo(
    () =>
      labelledOptions(
        GENERATE_SCORE_MOOD_OPTIONS,
        value => t(moodLabelKey(value)),
        t.language,
        t('generateScore.noMood')
      ),
    [t, t.language]
  );

  /*
    Null while the instruction is blank, which is also the rule for disabling
    Replace, so the button and the submission cannot disagree.
  */
  const submission = buildReplaceSubmission(draft);
  const submit = (): void => {
    if (submitting || !submission || !replaceable) return;
    onSubmit(submission);
  };

  const presets = (
    /*
      Choosing a preset fills the instruction with its text in the reader's
      language, which is then what the model is asked. A button that reads
      "Presets" and is named "Preset instructions" to assistive technology.
    */
    <ChoiceMenu
      key={opening}
      label={t('replace.presetInstructions')}
      text={t('generate.presets')}
      options={REPLACE_PRESET_KEYS.map(key => ({
        value: key,
        label: t(replacePresetLabelKey(key)),
      }))}
      onChoose={value => {
        const key = REPLACE_PRESET_KEYS.find(k => k === value);
        if (key) patch({ instruction: t(replacePresetLabelKey(key)) });
      }}
    />
  );

  const style = (
    <FormField label={t('generateScore.style')} grow>
      <OptionSelect
        label={t('generateScore.style')}
        value={optionalToPicker(draft.style)}
        options={styleOptions}
        onChange={value => patch({ style: optionalFromPicker(value) })}
        {...(SELECT_CLASS ? { className: SELECT_CLASS } : {})}
      />
    </FormField>
  );
  const mood = (
    <FormField label={t('generateScore.mood')} grow>
      <OptionSelect
        label={t('generateScore.mood')}
        value={optionalToPicker(draft.mood)}
        options={moodOptions}
        onChange={value => patch({ mood: optionalFromPicker(value) })}
        {...(SELECT_CLASS ? { className: SELECT_CLASS } : {})}
      />
    </FormField>
  );

  return (
    <FormModal
      open={open}
      title={t(TITLE_KEYS[scope])}
      onClose={!IS_WEB && submitting ? ignore : onClose}
      size={IS_WEB ? 'small' : 'large'}
      closeAriaLabel={t('common.closeDialog')}
      saving={submitting}
      actions={[
        {
          label: t('common.cancel'),
          onClick: onClose,
          variant: 'ghost',
          disabled: submitting,
        },
        {
          label: t('replace.action'),
          onClick: submit,
          ...(IS_WEB
            ? {
                variant: 'primary' as const,
                loadingLabel: t('common.starting'),
              }
            : {}),
          disabled: !replaceable || !submission,
          loading: submitting,
        },
      ]}
    >
      <Box className={IS_WEB ? 'flex flex-col gap-4' : 'flex flex-col'}>
        {region ? (
          <Text
            as='p'
            className={
              IS_WEB
                ? 'text-sm text-foreground'
                : 'text-foreground pb-3 text-base'
            }
          >
            {summarise(region, trackLabel, t)}
            {region.unselectedNoteCount > 0 ? (
              // Said up front rather than discovered afterwards: a
              // non-contiguous selection is replaced as its bounding span.
              <Text
                as='span'
                className={
                  IS_WEB ? 'text-sm text-warning' : 'text-warning text-base'
                }
              >
                {` ${t('replace.unselected', {
                  count: region.unselectedNoteCount,
                })}`}
              </Text>
            ) : null}
          </Text>
        ) : null}
        {(IS_WEB ? region : true) && estimatedCredits > 0 ? (
          <Text
            as='p'
            className={
              IS_WEB
                ? 'text-xs text-muted-foreground'
                : 'text-muted-foreground pb-3 text-sm'
            }
          >
            {t('generate.estimate', { count: estimatedCredits })}
          </Text>
        ) : null}

        <FormField label={instructionLabel}>
          <MultilineInput
            label={instructionLabel}
            value={draft.instruction}
            onChange={instruction => patch({ instruction })}
            rows={3}
          />
        </FormField>

        {IS_WEB ? presets : <Box className='pb-3'>{presets}</Box>}

        {IS_WEB ? (
          <Box className='flex flex-row gap-2'>
            {style}
            {mood}
          </Box>
        ) : (
          <>
            {style}
            {mood}
          </>
        )}

        <FormField label={t('generateScore.complexity')}>
          <OptionSelect
            label={t('generateScore.complexity')}
            value={draft.complexity}
            options={GENERATE_SCORE_COMPLEXITY_OPTIONS.map(value => ({
              value,
              label: t(complexityLabelKey(value)),
            }))}
            onChange={value =>
              patch({ complexity: value as GenerateScoreComplexity })
            }
            {...(SELECT_CLASS ? { className: SELECT_CLASS } : {})}
          />
        </FormField>

        {model.choosable ? (
          <FormField label={t('generateScore.model')}>
            <OptionSelect
              label={t('generateScore.model')}
              value={draft.variant}
              options={model.providers.map(({ value, label }) => ({
                value,
                label,
              }))}
              onChange={variant => {
                patch({ variant });
                model.setSelected(variant);
              }}
              {...(SELECT_CLASS ? { className: SELECT_CLASS } : {})}
            />
          </FormField>
        ) : null}

        {/*
          All four start off, boundary notes included: each constraint
          removes a dimension the model was asked to work in, and a reader
          opting in is clearer than discovering one was on.
        */}
        <Box className={IS_WEB ? 'grid grid-cols-2 gap-2' : 'flex flex-col'}>
          <Constraint
            label={t('replace.preserveBoundary')}
            checked={draft.constraints.preserveBoundaryNotes}
            onChange={setConstraint('preserveBoundaryNotes')}
          />
          <Constraint
            label={t('replace.preserveHarmony')}
            checked={draft.constraints.preserveHarmony}
            onChange={setConstraint('preserveHarmony')}
          />
          <Constraint
            label={t('replace.preserveRhythm')}
            checked={draft.constraints.preserveRhythm}
            onChange={setConstraint('preserveRhythm')}
          />
          <Constraint
            label={t('replace.preserveMelody')}
            checked={draft.constraints.preserveMelody}
            onChange={setConstraint('preserveMelody')}
          />
        </Box>

        {!IS_WEB && !replaceable ? (
          <Text className='text-muted-foreground pt-2 text-sm'>
            {t('replace.nothingSelected')}
          </Text>
        ) : null}
      </Box>
    </FormModal>
  );
}
