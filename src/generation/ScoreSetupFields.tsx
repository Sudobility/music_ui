/**
 * The New Project form's fields, for the web dialog and the React Native
 * sheet and pane alike.
 *
 * The *rules* of the form are not here. They are music_lib's New Project draft
 * (`reduceNewProjectDraft` and its selectors): what a style fills in, which
 * rows it locks, when a singer is added and taken back, how the duration and
 * the bar count follow each other. This file once held its own copy of all of
 * it as a hook, and the copy had drifted in four ways a reader could hear or
 * see. So the component takes the draft and a `dispatch`, and does nothing
 * but show the one and call the other. Rows are keyed and addressed **by
 * entry id**: two violins is an ordinary ensemble, and "change the second
 * violin" has to mean that row whatever else moved.
 *
 * Off is the default for generation, because this is New Project: a blank
 * score with the right instruments is the ordinary way to start one. Off
 * hides the whole AI half (prompt, presets, style, mood, complexity, model
 * and the credit line), so there is one rule to learn rather than an
 * exception. Instrumentation and everything below it stays in both modes.
 *
 * **The Style picker goes with the AI half, and it costs something.** Choosing
 * a style also *fills* the form (ensemble, tempo, bars, meter), which is the
 * fastest way to start a country project whether or not a model writes the
 * notes. Keeping it visible in blank mode would have been the one exception
 * to "everything above Instrumentation is the AI half", and a rule with one
 * exception is a rule nobody can apply.
 *
 * What each platform draws differently, and why it stays that way:
 *
 * - **Instrumentation.** The web builds the roster with a picker and an Add
 *   button over a numbered list (the order is the point: the first part that
 *   is not percussion carries the melody, and is labelled so). A touch form
 *   has one picker per part, each changed in place, and an Add button under
 *   them.
 * - **Names.** The web names a row's selects for assistive technology only
 *   and a field by the `<label>` wrapped round it; React Native prints every
 *   name above its control.
 * - **Tempo.** The web adds a slider beside the number while a model writes
 *   the music, and bounds the number field with `min` / `max`; React Native
 *   pulls a typed tempo into the style's range when the field is left.
 * - **The AI half** appears through `Reveal` (collapsed and inert on the web,
 *   faded and unmounted on React Native).
 *
 * The caller's own controls come in as slots: the "Generate for me" switch
 * with whatever explains a refusal (`generateToggle`: the credit rules and
 * the link to buy credits are the app's), and the model the app offers
 * (`model`).
 */
import { useState } from 'react';
import type { ReactNode } from 'react';
import {
  Box,
  Button,
  Input,
  LevelSlider,
  Reveal,
  Switch,
  Text,
} from '@sudobility/ui/components';
import {
  useScorePresets,
  useScoreStyleSettings,
} from '@sudobility/music_client';
import {
  DEFAULT_INSTRUMENT_VALUE,
  GENERATE_SCORE_COMPLEXITY_OPTIONS,
  GENERATE_SCORE_KEY_FIFTHS_OPTIONS,
  GENERATE_SCORE_MOOD_OPTIONS,
  GENERATE_SCORE_TIME_SIGNATURE_OPTIONS,
  LYRICS_LANGUAGE_OPTIONS,
  canRemoveNewProjectEntry,
  complexityLabelKey,
  firstMelodyInstrumentEntryId,
  isNewProjectEntryLocked,
  labelledOptions,
  lyricsLanguageLabelKey,
  moodLabelKey,
  newProjectDefaultTitleKey,
  newProjectDurationRefused,
  newProjectTempoRange,
  newProjectTempoRefused,
  optionalFromPicker,
  optionalToPicker,
  showNewProjectDuration,
  showNewProjectLyrics,
  showNewProjectLyricsTheme,
  styleGenerationSettings,
  styleMeterOptions,
} from '@sudobility/music_lib';
import type {
  GenerateScoreComplexity,
  NewProjectDraftAction,
  NewProjectFormDraft,
} from '@sudobility/music_lib';
import { instrumentLabelFor } from '@sudobility/music_types';
import { IS_WEB } from '../controls';
import {
  FieldSlot,
  SLOT_BUTTON_CLASS,
  SLOT_SELECT_CLASS,
} from '../dialogs/field';
import { useT } from '../host';
import { ChoiceMenu } from '../controls/ChoiceMenu';
import { MultilineInput } from '../controls/MultilineInput';
import { OptionSelect } from '../controls/OptionSelect';
import type { OptionItem } from '../controls/OptionSelect';
import { useInstrumentOptions, useStyleOptions } from './options';

export type ScoreSetupFieldsProps = {
  /**
   * The draft as the form treats it: a caller whose generation switch can
   * become unavailable hands over the draft with `generating` already
   * following that (the AI half, the title's placeholder and the lyrics all
   * follow the draft).
   */
  draft: NewProjectFormDraft;
  dispatch: (action: NewProjectDraftAction) => void;
  /**
   * The caller's "Generate for me" control, with whatever it says about a
   * refusal: under the title, above everything it reveals.
   */
  generateToggle?: ReactNode;
  /**
   * The server context its preset/style queries read, handed in by the host.
   * The briefs and style settings are `music_client`'s; the library holds no
   * composition root of its own.
   */
  serverContext: Parameters<typeof useScorePresets>[0];
  /**
   * What the generation is quoted at (bars times instruments), said above
   * the form while a model writes the music. Left out or zero, nothing is
   * said.
   */
  estimatedCredits?: number;
  /**
   * The models the app offers, as a fourth select beside style, mood and
   * complexity. The draft's `variant` is the one chosen; `onChange` is told
   * as well, for a host that remembers the choice. Left out, no model is
   * offered.
   */
  model?: {
    options: readonly OptionItem[];
    onChange: (variant: string) => void;
  };
};

/** A select in a row of the web form: sized to its row, named by `aria-label`. */
const WEB_ROW_SELECT_CLASS =
  'h-auto w-full justify-between px-2 py-1.5 text-sm flex-1';
/** A select under its own label in the web form. */
const WEB_SELECT_CLASS = 'h-auto w-full justify-between px-2 py-1.5 text-sm';
const WEB_TEXT_INPUT_CLASS = 'w-full px-2 py-1.5 text-sm';
/**
 * The AI half's block. Web: a column with the form's gap, and while collapsed
 * a negative margin that cancels one of the parent's `gap-4`s (a zero-height
 * child still sits between two gaps, which leaves a hole where the block
 * was). React Native unmounts the block and stacks its children as they are.
 */
const REVEAL = IS_WEB
  ? { contentClassName: 'flex flex-col gap-4', closedClassName: '-mb-4' }
  : {};

export function ScoreSetupFields({
  draft,
  dispatch,
  generateToggle,
  serverContext,
  estimatedCredits = 0,
  model,
}: ScoreSetupFieldsProps) {
  const t = useT();
  const { style } = draft;
  const generating = draft.generating;
  /*
    The briefs the server offers for the style in hand.

    Keyed on the style, so choosing Reggae asks for reggae's briefs.
    `t.exists` filters what arrives: a server one version ahead of this app
    would otherwise offer a brief's id as its own label, which is worse than
    showing one fewer brief. The value carried is the *text*, because that
    text is the prompt.
  */
  const { data: presetKeys } = useScorePresets(
    serverContext,
    style || undefined
  );
  const { data: styleSettings } = useScoreStyleSettings(serverContext);
  const localTempoRange = newProjectTempoRange(draft);
  const styleSetting = style
    ? (styleSettings?.[style] ?? styleGenerationSettings(style))
    : null;
  const tempoMin = styleSetting?.minBpm ?? localTempoRange?.[0] ?? 40;
  const tempoMax = styleSetting?.maxBpm ?? localTempoRange?.[1] ?? 240;
  const keyOptions = GENERATE_SCORE_KEY_FIFTHS_OPTIONS.filter(
    option => !styleSetting || styleSetting.keys.includes(option.fifths)
  ).map(option => ({ value: String(option.fifths), label: option.label }));
  // Named through the locale: "major" is a word, not a code.
  const modeOptions = (['major', 'minor'] as const)
    .filter(mode => !styleSetting?.mode || styleSetting.mode === mode)
    .map(mode => ({ value: mode as string, label: t(`key.${mode}`) }));
  const meterOptions = Object.keys(GENERATE_SCORE_TIME_SIGNATURE_OPTIONS)
    .filter(
      meter =>
        !styleSetting ||
        styleMeterOptions(style, styleSetting.timeSignature).includes(meter)
    )
    .map(value => ({ value, label: value }));
  const presets = (presetKeys ?? [])
    .filter(key => t.exists(`generateScore.preset.${key}`))
    .map(key => ({
      value: t(`generateScore.preset.${key}`),
      label: t(`generateScore.preset.${key}`),
    }));

  /*
    The vocabularies in the order they are read, not the order they were
    written. Thirty-three styles in declaration order is a list nobody can
    find "reggae" in. Sorted on the translated label under the language on
    screen, with the "none" entry pinned above rather than filed between "New
    Age" and "Pop"; styles under their family headings on the web, each
    prefixed with its family on React Native, whose select draws no headings
    (`useStyleOptions`). The draft holds `''` for none; the picker holds
    `NO_MARK`, and `optionalToPicker`/`optionalFromPicker` are the two
    directions.
  */
  const styleOptions = useStyleOptions();
  const moodOptions = labelledOptions(
    GENERATE_SCORE_MOOD_OPTIONS,
    value => t(moodLabelKey(value)),
    t.language,
    t('generateScore.noMood')
  );
  // Declaration order, not sorted: simple, moderate, complex is a scale, and
  // alphabetising it would put "complex" first.
  const complexityOptions = GENERATE_SCORE_COMPLEXITY_OPTIONS.map(value => ({
    value: value as string,
    label: t(complexityLabelKey(value)),
  }));
  const languageOptions = LYRICS_LANGUAGE_OPTIONS.map(value => ({
    value: value as string,
    label: t(lyricsLanguageLabelKey(value)),
  }));

  // The placeholder *and* the fallback name: see `newProjectDefaultTitleKey`.
  const defaultTitle = t(newProjectDefaultTitleKey(draft));
  const tempoRefused = newProjectTempoRefused(draft);
  const showLyrics = showNewProjectLyrics(draft);
  const showLyricsTheme = showNewProjectLyricsTheme(draft);

  /** React Native: a typed tempo is pulled into the style's range on leaving the field. */
  const clampTempo = (): void => {
    if (!styleSetting) return;
    const tempo = Number(draft.tempoText);
    if (!Number.isInteger(tempo) || tempo <= 0) return;
    dispatch({
      type: 'setTempo',
      text: String(Math.min(tempoMax, Math.max(tempoMin, tempo))),
    });
  };

  const fields = (
    <>
      {estimatedCredits > 0 || IS_WEB ? (
        <Reveal open={generating} {...REVEAL}>
          {estimatedCredits > 0 && (
            <Text as='p' className='text-muted-foreground text-xs'>
              {t('generate.estimate', { count: estimatedCredits })}
            </Text>
          )}
        </Reveal>
      ) : null}

      {/* Named up front: every generated project would otherwise be called
          "Generated score", which is useless the moment you have two. */}
      <Field label={t('generateScore.titleField')}>
        <Input
          value={draft.title}
          onChange={event =>
            dispatch({ type: 'setTitle', title: event.target.value })
          }
          placeholder={defaultTitle}
          aria-label={t('generateScore.titleField')}
          {...(IS_WEB ? { className: 'px-2 py-1.5 text-sm' } : {})}
        />
      </Field>

      {/* Under the Title, because it is the next thing you decide: whether
          anything is written for you, or you get the staves and write it
          yourself. Everything above Instrumentation belongs to the AI half
          and appears with it; everything below stays in both modes. */}
      {generateToggle ?? null}

      <Reveal
        open={generating}
        {...REVEAL}
        role='group'
        aria-label={t('newProject.aiSettings')}
      >
        {IS_WEB ? (
          /* The caption sits above the whole row rather than above the prompt
             alone, so the Presets button starts at the top of the prompt box
             instead of a caption's height above it. Its accessible name comes
             from `aria-label`, not from a wrapping `<label>`. */
          <Box className='flex flex-col gap-1'>
            <Text as='span' className='text-muted-foreground text-xs'>
              {t('generate.prompt')}
            </Text>
            <Box className='flex flex-row items-start gap-2'>
              <Box className='flex-1'>
                <MultilineInput
                  label={t('generate.prompt')}
                  value={draft.prompt}
                  onChange={prompt => dispatch({ type: 'setPrompt', prompt })}
                  rows={3}
                />
              </Box>
              {/* No briefs, no button. The list is the server's, so an
                  unreachable API means a control that would open an empty
                  menu, which reads worse than one that is simply not there.
                  Not rendered rather than hidden: a button that is merely
                  invisible is still in the tab order and still announced. */}
              {presets.length > 0 && (
                <Box className='shrink-0'>
                  <ChoiceMenu
                    label={t('generateScore.presetPrompts')}
                    text={t('generate.presets')}
                    options={presets}
                    onChoose={prompt => dispatch({ type: 'setPrompt', prompt })}
                    align='end'
                    wide
                    dismissOnOutsidePress
                  />
                </Box>
              )}
            </Box>
          </Box>
        ) : (
          <>
            <Field label={t('generate.prompt')}>
              <MultilineInput
                label={t('generate.prompt')}
                value={draft.prompt}
                onChange={prompt => dispatch({ type: 'setPrompt', prompt })}
                rows={3}
              />
            </Field>
            {/* A starting point, chosen from the briefs the server offers for
                the style in hand. Rendered only when a list has arrived. */}
            {presets.length > 0 ? (
              <Field label={t('generateScore.presetPrompts')}>
                <OptionSelect
                  label={t('generateScore.presetPrompts')}
                  value={null}
                  placeholder={t('generate.presets')}
                  options={presets}
                  onChange={prompt => dispatch({ type: 'setPrompt', prompt })}
                />
              </Field>
            ) : null}
          </>
        )}

        <Row>
          <RowField label={t('generateScore.style')}>
            <OptionSelect
              label={t('generateScore.style')}
              value={optionalToPicker(style)}
              options={styleOptions}
              onChange={value =>
                dispatch({
                  type: 'applyStyle',
                  style: optionalFromPicker(value),
                })
              }
              {...ROW_SELECT}
            />
          </RowField>
          <RowField label={t('generateScore.mood')}>
            <OptionSelect
              label={t('generateScore.mood')}
              value={optionalToPicker(draft.mood)}
              options={moodOptions}
              onChange={value =>
                dispatch({ type: 'setMood', mood: optionalFromPicker(value) })
              }
              {...ROW_SELECT}
            />
          </RowField>
          <RowField label={t('generateScore.complexity')}>
            <OptionSelect
              label={t('generateScore.complexity')}
              value={draft.complexity}
              options={complexityOptions}
              onChange={value =>
                dispatch({
                  type: 'setComplexity',
                  complexity: value as GenerateScoreComplexity,
                })
              }
              {...ROW_SELECT}
            />
          </RowField>
          {model ? (
            <RowField label={t('generateScore.model')}>
              <OptionSelect
                label={t('generateScore.model')}
                value={draft.variant}
                options={model.options}
                onChange={variant => {
                  dispatch({ type: 'setVariant', variant });
                  model.onChange(variant);
                }}
                {...ROW_SELECT}
              />
            </RowField>
          ) : null}
        </Row>

        {/* Only where somebody can sing them: syllables under a bass line are
            not a lyric. music_lib drops the field from the request otherwise,
            rather than trusting this to stay in step with the roster. */}
        {showLyrics ? (
          <Box
            as='label'
            className={
              IS_WEB
                ? 'flex flex-row items-center gap-3'
                : 'flex flex-row items-center gap-3 pb-3'
            }
          >
            <Switch
              checked={draft.lyrics}
              onCheckedChange={lyrics =>
                dispatch({ type: 'setLyrics', lyrics })
              }
              aria-label={t('newProject.writeLyrics')}
            />
            <Box
              as='span'
              className={IS_WEB ? 'flex flex-col' : 'flex flex-1 flex-col'}
            >
              <Text
                as='span'
                className={
                  IS_WEB
                    ? 'text-foreground text-sm'
                    : 'text-foreground text-base'
                }
              >
                {t('newProject.writeLyrics')}
              </Text>
              <Text
                as='span'
                className={
                  IS_WEB
                    ? 'text-muted-foreground text-xs'
                    : 'text-muted-foreground text-sm'
                }
              >
                {t('newProject.writeLyricsHint')}
              </Text>
            </Box>
          </Box>
        ) : null}

        {/* Only where words are actually being written: a subject for a lyric
            nobody asked for is the disagreement this field was once left out
            to avoid, and music_lib drops it from the request on the same
            rule rather than trusting this to stay in step. */}
        {showLyricsTheme ? (
          <Field label={t('newProject.lyricsTheme')}>
            <Input
              value={draft.lyricsTheme}
              onChange={event =>
                dispatch({
                  type: 'setLyricsTheme',
                  lyricsTheme: event.target.value,
                })
              }
              placeholder={t('newProject.lyricsThemePlaceholder')}
              aria-label={t('newProject.lyricsTheme')}
              {...(IS_WEB ? { className: WEB_TEXT_INPUT_CLASS } : {})}
            />
          </Field>
        ) : null}

        {/* The language the words are written in. Undefined means English
            (the generation prompt's own default), so the picker shows English
            until the reader picks otherwise; the form seeds it from the
            working language, so a Chinese UI opens on 中文. */}
        {showLyricsTheme ? (
          <Field label={t('newProject.lyricsLanguage')}>
            <OptionSelect
              label={t('newProject.lyricsLanguage')}
              value={draft.lyricsLanguage ?? 'en'}
              options={languageOptions}
              onChange={value =>
                dispatch({
                  type: 'setLyricsLanguage',
                  lyricsLanguage: value as 'en' | 'zh',
                })
              }
              {...(IS_WEB ? { className: WEB_SELECT_CLASS } : {})}
            />
          </Field>
        ) : null}
      </Reveal>

      {IS_WEB ? (
        <RosterList draft={draft} dispatch={dispatch} />
      ) : (
        <RosterPickers draft={draft} dispatch={dispatch} />
      )}

      <Row>
        <NumberField
          label={t('generateScore.measures')}
          value={draft.measuresText}
          onChange={text => dispatch({ type: 'setBars', text })}
          min={1}
        />
        {/* Not while words are being written: a song's length is its form,
            and the lyric follows verses and choruses rather than a clock. */}
        {showNewProjectDuration(draft) ? (
          <NumberField
            label={t('generateScore.duration')}
            text
            value={draft.durationText}
            onChange={text => dispatch({ type: 'setDuration', text })}
            // Tidy what was typed ("45" -> "0:45") to what the bars now play.
            onBlur={() => dispatch({ type: 'tidyDuration' })}
            {...(newProjectDurationRefused(draft)
              ? { hint: t('generateScore.durationInvalid') }
              : {})}
          />
        ) : null}
        {IS_WEB && generating ? (
          <Box className='flex min-w-0 flex-[2.4] flex-row items-start gap-2'>
            <TempoSlider
              label={t('generateScore.tempo')}
              value={draft.tempoText}
              onChange={text => dispatch({ type: 'setTempo', text })}
              min={tempoMin}
              max={tempoMax}
            />
            <NumberField
              label={t('generateScore.tempo')}
              value={draft.tempoText}
              onChange={text => dispatch({ type: 'setTempo', text })}
              min={tempoMin}
              max={tempoMax}
              narrow
              {...(tempoRefused
                ? { hint: t('generateScore.tempoInvalid') }
                : {})}
            />
          </Box>
        ) : (
          <NumberField
            label={t('generateScore.tempo')}
            value={draft.tempoText}
            onChange={text => dispatch({ type: 'setTempo', text })}
            min={tempoMin}
            max={tempoMax}
            {...(IS_WEB ? {} : { onBlur: clampTempo })}
            {...(tempoRefused ? { hint: t('generateScore.tempoInvalid') } : {})}
          />
        )}
      </Row>

      <Row>
        <RowField label={t('generateScore.key')}>
          <OptionSelect
            label={t('generateScore.key')}
            value={String(draft.keySignature.fifths)}
            options={keyOptions}
            onChange={value =>
              dispatch({ type: 'setKey', fifths: Number(value) })
            }
            {...ROW_SELECT}
          />
        </RowField>
        <RowField label={t('generateScore.mode')}>
          <OptionSelect
            label={t('generateScore.mode')}
            value={draft.keySignature.mode}
            options={modeOptions}
            onChange={value =>
              dispatch({ type: 'setMode', mode: value as 'major' | 'minor' })
            }
            {...ROW_SELECT}
          />
        </RowField>
        <RowField label={t('generateScore.timeSignature')}>
          <OptionSelect
            label={t('generateScore.timeSignature')}
            value={draft.meter}
            options={meterOptions}
            onChange={meter => dispatch({ type: 'setMeter', meter })}
            {...ROW_SELECT}
          />
        </RowField>
      </Row>
    </>
  );

  // The web form spaces its blocks itself; a React Native caller lays the
  // fields into its own scrolling body, each carrying its own bottom space.
  return IS_WEB ? <Box className='flex flex-col gap-4'>{fields}</Box> : fields;
}

/** The trigger of a select in a row: the web sizes it to the row. */
const ROW_SELECT = IS_WEB ? { className: WEB_ROW_SELECT_CLASS } : {};

/** Controls side by side: one per row wasted the width. */
function Row({ children }: { children: ReactNode }) {
  return <Box className='flex flex-row gap-2'>{children}</Box>;
}

/**
 * A field under its name. On the web the name is a `<label>` wrapped round
 * the control, so a press on it focuses the control; on React Native it is
 * printed above it.
 */
function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <Box
      as='label'
      className={IS_WEB ? 'flex flex-col gap-1' : 'flex flex-col gap-1 pb-3'}
    >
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

/**
 * A select in a row. The web's is named for assistive technology only (the
 * row has no room for three captions); React Native prints the name above
 * it, each sharing the row's width.
 */
function RowField({ label, children }: { label: string; children: ReactNode }) {
  if (IS_WEB) return <>{children}</>;
  return (
    <Box className='flex min-w-0 flex-1 flex-col gap-1 pb-3'>
      <Text className='text-muted-foreground text-sm'>{label}</Text>
      {children}
    </Box>
  );
}

/**
 * A field of a row, under its name: a number (the web's own number field,
 * bounded; the digits keyboard on React Native) or, with `text`, what a
 * length is typed as.
 */
function NumberField({
  label,
  value,
  onChange,
  min,
  max,
  text = false,
  narrow = false,
  hint,
  onBlur,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  min?: number;
  max?: number;
  /** Plain text rather than a number. */
  text?: boolean;
  /** Web: no wider than a tempo (beside its slider). */
  narrow?: boolean;
  /** Shown under the field when what was typed is refused. */
  hint?: string;
  onBlur?: () => void;
}) {
  return (
    <Box
      as='label'
      className={
        IS_WEB
          ? narrow
            ? 'flex max-w-20 flex-1 flex-col gap-1'
            : 'flex flex-1 flex-col gap-1'
          : 'flex min-w-0 flex-1 flex-col gap-1 pb-3'
      }
    >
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
      <Input
        aria-label={label}
        value={value}
        onChange={event => onChange(event.target.value)}
        {...(IS_WEB
          ? {
              type: text ? 'text' : 'number',
              className: WEB_TEXT_INPUT_CLASS,
              ...(min === undefined ? {} : { min }),
              ...(max === undefined ? {} : { max }),
            }
          : text
            ? {}
            : { inputMode: 'numeric' as const })}
        {...(onBlur ? { onBlur } : {})}
      />
      {hint ? (
        <Text
          as='span'
          className={
            IS_WEB ? 'text-warning text-xs' : 'text-destructive text-sm'
          }
        >
          {hint}
        </Text>
      ) : null}
    </Box>
  );
}

/** The tempo as a slider, slow to fast, beside the number it sets (web). */
function TempoSlider({
  value,
  onChange,
  label,
  min,
  max,
}: {
  value: string;
  onChange: (value: string) => void;
  label: string;
  min: number;
  max: number;
}) {
  const bpm = Number(value);
  const sliderValue = Math.min(
    max,
    Math.max(min, Number.isFinite(bpm) && bpm > 0 ? bpm : 120)
  );
  return (
    <Box className='flex min-w-0 flex-[1.4] flex-col gap-1'>
      <Box as='span' className='flex flex-row items-center justify-between'>
        <Text as='span' className='text-muted-foreground text-xs'>
          {label}
        </Text>
        <Text as='span' className='text-muted-foreground text-xs'>
          {`${sliderValue} BPM`}
        </Text>
      </Box>
      <LevelSlider
        label='Fast to slow'
        min={min}
        max={max}
        step={1}
        value={sliderValue}
        onChange={next => onChange(String(next))}
        className='h-6 w-full flex-none'
      />
      <Box as='span' className='flex flex-row justify-between'>
        <Text as='span' className='text-muted-foreground text-[10px]'>
          Slow
        </Text>
        <Text as='span' className='text-muted-foreground text-[10px]'>
          Fast
        </Text>
      </Box>
    </Box>
  );
}

type RosterProps = Pick<ScoreSetupFieldsProps, 'draft' | 'dispatch'>;

/**
 * The web's roster: a picker and Add over the parts in order. The order is
 * the point: the first track that is not percussion is the one the melody is
 * written for, so it is labelled rather than left to be inferred from
 * position.
 */
function RosterList({ draft, dispatch }: RosterProps) {
  const t = useT();
  const instrumentOptions = useInstrumentOptions();
  const [picker, setPicker] = useState(DEFAULT_INSTRUMENT_VALUE);
  /** The first non-percussion track, which is the one the melody lands on. */
  const melodyEntryId = firstMelodyInstrumentEntryId(draft.ensemble);
  return (
    <Box
      role='group'
      aria-label={t('generateScore.instrumentation')}
      className='flex flex-col gap-2'
    >
      <Text as='span' size='sm'>
        {t('generateScore.instrumentation')}
      </Text>

      <Box className='flex flex-row gap-2'>
        <OptionSelect
          label={t('generateScore.addInstrument')}
          value={picker}
          options={instrumentOptions}
          onChange={setPicker}
          className={WEB_ROW_SELECT_CLASS}
        />
        <Button
          type='button'
          variant='outline'
          onClick={() => dispatch({ type: 'addInstrument', value: picker })}
        >
          {t('common.add')}
        </Button>
      </Box>

      <Box as='ol' className='flex flex-col gap-1'>
        {draft.ensemble.map((entry, index) => {
          const name = instrumentLabelFor(entry.value);
          const melody =
            entry.id === melodyEntryId ? ` ${t('generateScore.melody')}` : '';
          const essential = isNewProjectEntryLocked(draft, entry)
            ? ` ${t('generateScore.essential')}`
            : '';
          return (
            <Box
              as='li'
              key={entry.id}
              className='flex flex-row items-center justify-between gap-2'
            >
              <Text size='sm'>{`${index + 1}. ${name}${melody}${essential}`}</Text>
              <Button
                type='button'
                variant='ghost'
                size='sm'
                aria-label={t('generateScore.removeInstrument', {
                  instrument: name,
                })}
                disabled={!canRemoveNewProjectEntry(draft, entry)}
                onClick={() =>
                  dispatch({ type: 'removeInstrument', id: entry.id })
                }
              >
                {t('common.remove')}
              </Button>
            </Box>
          );
        })}
      </Box>
    </Box>
  );
}

/**
 * React Native's roster: one picker per part, in order. A score has an
 * ordered instrumentation, and the same instrument twice is a perfectly
 * ordinary request. A part can be removed unless it is the last, or the
 * chosen style cannot do without it while a model writes the music.
 */
function RosterPickers({ draft, dispatch }: RosterProps) {
  const t = useT();
  /*
    The instrument menu, flat: the same entries and order the web picker draws
    under headings. A native select has no group heading, so a melodic entry
    carries its family in the label instead.
  */
  const instrumentOptions = useInstrumentOptions();
  const labelOf = (value: string): string => {
    for (const entry of instrumentOptions) {
      const found =
        'options' in entry
          ? entry.options.find(option => option.value === value)
          : entry.value === value
            ? entry
            : undefined;
      if (found) return found.label;
    }
    return value;
  };
  return (
    <Box className='flex flex-col gap-1 pb-3'>
      <Text className='text-muted-foreground text-sm'>
        {t('generateScore.instrumentation')}
      </Text>
      <Box className='flex flex-col gap-2'>
        {draft.ensemble.map(entry => {
          const locked = isNewProjectEntryLocked(draft, entry);
          return (
            // The picker and the button that removes it, at one height:
            // they came at 36 and 32 points.
            <Box key={entry.id} className='flex flex-row items-center gap-2'>
              <Box className='flex-1'>
                <OptionSelect
                  className={SLOT_SELECT_CLASS}
                  label={t('generateScore.instrumentation')}
                  value={entry.value}
                  options={instrumentOptions}
                  disabled={locked}
                  onChange={value =>
                    dispatch({
                      type: 'replaceInstrument',
                      id: entry.id,
                      value,
                    })
                  }
                />
              </Box>
              {locked ? (
                <Text className='text-muted-foreground text-sm'>
                  {t('generateScore.essential')}
                </Text>
              ) : (
                <FieldSlot>
                  <Button
                    variant='ghost'
                    className={SLOT_BUTTON_CLASS}
                    disabled={!canRemoveNewProjectEntry(draft, entry)}
                    aria-label={t('generateScore.removeInstrument', {
                      instrument: labelOf(entry.value),
                    })}
                    onClick={() =>
                      dispatch({ type: 'removeInstrument', id: entry.id })
                    }
                  >
                    ✕
                  </Button>
                </FieldSlot>
              )}
            </Box>
          );
        })}
        <Box className='flex flex-row'>
          <Button
            variant='outline'
            size='sm'
            onClick={() =>
              dispatch({
                type: 'addInstrument',
                value: DEFAULT_INSTRUMENT_VALUE,
              })
            }
          >
            {t('generateScore.addInstrument')}
          </Button>
        </Box>
      </Box>
    </Box>
  );
}
