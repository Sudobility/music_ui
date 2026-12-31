/**
 * The inspector's shared controls.
 *
 * Every panel field is one of a handful of shapes (a select, a number, a text
 * draft, an on/off, a slider) and each has to answer the same awkward
 * question: what does it show when the selection holds *several* notes with
 * different values? `MIXED` is that answer, and these are the only components
 * that know it.
 */
import { useEffect, useState } from 'react';
import { Box, Checkbox, Text } from '@sudobility/ui/components';
import {
  clampPan,
  clampVolume,
  parseNumericDraft,
} from '@sudobility/music_types';
import type { NumericDraftOptions } from '@sudobility/music_types';
import { useT } from '../host';
import { IS_WEB } from '../controls';
import { CheckToggle } from '../controls/CheckToggle';
import { FieldInput } from '../controls/FieldInput';
import { OptionSelect } from '../controls/OptionSelect';
import { PanSlider, VolumeSlider } from '../tracks';
import { Field } from './Field';
import { MIXED, SELECT_CLASS, TEXT_INPUT_CLASS } from './shared';
import type { MixedOr } from './shared';

/**
 * A select over a selection's common value.
 *
 * `MIXED` reads "Mixed" (or `placeholder`) and is never a choice: selecting a
 * real option always calls `onChange` with that option's own value. `null` is
 * "nothing to show", which disables the field.
 */
export function MixedSelect<T extends string>({
  value,
  options,
  ariaLabel,
  onChange,
  disabled,
  placeholder,
  className,
}: {
  value: MixedOr<T> | null;
  options: Array<{ value: T; label: string }>;
  ariaLabel: string;
  onChange: (value: T) => void;
  disabled?: boolean;
  /** What a disagreeing selection reads; defaults to the host's "Mixed". */
  placeholder?: string;
  /** Replaces the field's own classes (a row that states its height). */
  className?: string;
}) {
  const t = useT();
  const unchosen = value === MIXED || value === null;
  const classes = className ?? SELECT_CLASS;
  return (
    <OptionSelect
      label={ariaLabel}
      value={unchosen ? null : value}
      /*
        The web names a disagreement and leaves "nothing to show" blank; React
        Native's select shows its placeholder whenever it holds no value.
      */
      {...(value === MIXED || !IS_WEB
        ? { placeholder: placeholder ?? t('inspector.mixed') }
        : {})}
      disabled={disabled === true || (IS_WEB && value === null)}
      options={options}
      onChange={next => onChange(next as T)}
      {...(classes ? { className: classes } : {})}
    />
  );
}

/**
 * A commit that answers `false` wrote nothing (a refusal, or text the store
 * trimmed to what it already held) and the field goes back to `value`.
 * Answering nothing (`void`) keeps the draft, for callers with no answer.
 */
export type DraftCommit<T> = (value: T) => boolean | void;

export type DraftInputProps = {
  value: string;
  onCommit: DraftCommit<string>;
  placeholder?: string;
  disabled?: boolean;
  'aria-label'?: string;
  /** For a caller that states the field's height. */
  className?: string;
  /** Re-seeds the draft when it changes, as well as when `value` does: whose value this is. */
  resetKey?: string;
  /**
   * Commit on every blur, changed or not, leaving it to the command to skip
   * what the score already holds (the web fields' rule). Left out, an
   * unchanged draft dispatches nothing.
   */
  always?: boolean;
  /** Commit on Enter as well as on blur. */
  commitOnEnter?: boolean;
};

/**
 * A text field that commits on blur.
 *
 * Every text property in the inspector wants this: dispatching per keystroke
 * makes each letter its own undo entry, so a typed chord symbol would take
 * eight presses of undo to remove. The draft is re-seeded when `value`
 * changes so switching selection does not carry a half-typed entry across.
 */
export function DraftInput({
  value,
  onCommit,
  placeholder,
  disabled,
  className,
  resetKey,
  always = false,
  commitOnEnter = false,
  'aria-label': ariaLabel,
}: DraftInputProps) {
  const [draft, setDraft] = useState(value);
  useEffect(() => setDraft(value), [value, resetKey]);

  const commit = (): void => {
    // Nothing to dispatch when it has not changed: an unchanged commit
    // would still push an undo entry.
    if ((always || draft !== value) && onCommit(draft) === false)
      setDraft(value);
  };

  return (
    <FieldInput
      value={draft}
      onChange={e => setDraft(e.target.value)}
      onBlur={commit}
      {...(commitOnEnter
        ? {
            onKeyDown: e => {
              if (e.key === 'Enter') commit();
            },
          }
        : {})}
      {...(disabled ? { disabled: true } : {})}
      {...(placeholder ? { placeholder } : {})}
      {...(ariaLabel ? { 'aria-label': ariaLabel } : {})}
      {...(className ? { className } : {})}
    />
  );
}

export type NumberDraftInputProps = NumericDraftOptions & {
  /**
   * The value every selected object agrees on, or `null` where they disagree,
   * which shows an empty field with `mixedPlaceholder` rather than the first
   * object's value presented as everyone's.
   */
  value: number | null;
  onCommit: DraftCommit<number>;
  mixedPlaceholder?: string;
  disabled?: boolean;
  'aria-label'?: string;
  /** The web number input's step. */
  step?: number;
  /** For a row that states its height. */
  className?: string;
  /**
   * The web panel's rule: whatever parses is committed as typed, bounded by
   * the command rather than here, and the draft is left as typed. Left out,
   * the field bounds the text to `min`/`max`/`integer`, dispatches nothing
   * for the value already held, and goes back to what the store holds
   * whenever nothing was written.
   */
  lenient?: boolean;
};

/**
 * A number field that commits on blur or Enter, never per keystroke: typing
 * `100` into velocity would otherwise write 1, then 10, then 100.
 *
 * Not the library `NumberInput`, whose value is a real `number`: it has no
 * way to say "these notes disagree", so a Mixed selection read as whatever
 * the fallback happened to be.
 *
 * The text goes through music_types' `parseNumericDraft`, never `Number()`.
 * Blank is "no change" rather than 0: an emptied velocity field once wrote
 * silence that way.
 */
export function NumberDraftInput({
  value,
  onCommit,
  mixedPlaceholder,
  disabled,
  min,
  max,
  integer,
  step,
  className,
  lenient = false,
  'aria-label': ariaLabel,
}: NumberDraftInputProps) {
  const shown = value === null ? '' : String(value);
  const [draft, setDraft] = useState(shown);
  useEffect(() => setDraft(shown), [shown]);

  const commit = (): void => {
    if (lenient) {
      const typed = parseNumericDraft(draft);
      if (typed !== null) onCommit(typed);
      return;
    }
    const parsed = parseNumericDraft(draft, {
      ...(min === undefined ? {} : { min }),
      ...(max === undefined ? {} : { max }),
      ...(integer === undefined ? {} : { integer }),
    });
    if (parsed === null || parsed === value) {
      setDraft(shown);
      return;
    }
    if (onCommit(parsed) === false) setDraft(shown);
  };

  return (
    <FieldInput
      // A number input on the web (spinner, bounds); the numbers keyboard on
      // React Native.
      {...(IS_WEB
        ? { type: 'number' as const }
        : { inputMode: 'numeric' as const })}
      value={draft}
      onChange={e => setDraft(e.target.value)}
      onBlur={commit}
      onKeyDown={e => {
        if (e.key === 'Enter') commit();
      }}
      {...(disabled ? { disabled: true } : {})}
      {...(value === null && mixedPlaceholder
        ? { placeholder: mixedPlaceholder }
        : {})}
      {...(ariaLabel ? { 'aria-label': ariaLabel } : {})}
      {...(min === undefined ? {} : { min })}
      {...(max === undefined ? {} : { max })}
      {...(step === undefined ? {} : { step })}
      {...(className ? { className } : {})}
    />
  );
}

/**
 * A labelled number field over a selection's common value: empty, with a
 * "Mixed" placeholder, where the selection disagrees. `null` is "nothing to
 * show", which disables it.
 */
export function MixedNumberField({
  label,
  value,
  onCommit,
  disabled,
  min,
  max,
  step,
  integer,
  className,
}: {
  label: string;
  value: MixedOr<number> | null;
  onCommit: DraftCommit<number>;
  disabled?: boolean;
  min?: number;
  max?: number;
  step?: number;
  /** React Native: whole numbers only. */
  integer?: boolean;
  /** Extra classes on the labelled column. */
  className?: string;
}) {
  const t = useT();
  return (
    <Field label={label} {...(className ? { className } : {})}>
      <NumberDraftInput
        value={value === MIXED ? null : value}
        {...(value === MIXED ? { mixedPlaceholder: t('inspector.mixed') } : {})}
        onCommit={onCommit}
        disabled={disabled === true || value === null}
        aria-label={label}
        {...(min === undefined ? {} : { min })}
        {...(max === undefined ? {} : { max })}
        {...(step === undefined ? {} : { step })}
        {...(integer === undefined ? {} : { integer })}
        lenient={IS_WEB}
        {...(TEXT_INPUT_CLASS ? { className: TEXT_INPUT_CLASS } : {})}
      />
    </Field>
  );
}

/**
 * An on/off property, with the third state a selection can be in.
 *
 * The web draws it as the library `Checkbox`, whose `indeterminate` is the
 * part-checked box. React Native draws a row with a `Switch`; a switch has no
 * such position, and drawn simply as "off" a mixed selection read as "none of
 * these", so the row says "Mixed" in the word every other field uses for it.
 */
export function MixedCheckbox({
  label,
  checked,
  indeterminate = false,
  onChange,
  disabled,
  truncate = false,
}: {
  label: string;
  checked: boolean;
  /** Only a multi-selection can be part-checked, so this defaults to off. */
  indeterminate?: boolean;
  onChange: (checked: boolean) => void;
  disabled?: boolean;
  /** React Native: keep a long label (a track's name) to one line. */
  truncate?: boolean;
}) {
  const t = useT();
  if (IS_WEB)
    return (
      <Checkbox
        label={label}
        checked={checked}
        indeterminate={indeterminate}
        onChange={onChange}
        {...(disabled === undefined ? {} : { disabled })}
      />
    );
  const mixedLabel = t('inspector.mixed');
  return (
    <Box className='flex flex-row items-center justify-between'>
      <Text
        className={
          truncate
            ? 'text-foreground flex-1 text-base'
            : 'text-foreground text-base'
        }
        {...(truncate ? { numberOfLines: 1 } : {})}
      >
        {label}
      </Text>
      <Box className='flex flex-row items-center gap-2'>
        {indeterminate ? (
          <Text className='text-muted-foreground text-sm'>{mixedLabel}</Text>
        ) : null}
        {/* The shared toggle: the web's checkbox, React Native's switch. */}
        <CheckToggle
          label={indeterminate ? `${label}, ${mixedLabel}` : label}
          checked={checked}
          disabled={disabled ?? false}
          onChange={onChange}
        />
      </Box>
    </Box>
  );
}

/**
 * A mixer control that reports once, on release.
 *
 * Every commit is an undo entry, so committing per pointer-move would bury the
 * history under a drag; and drawn from the store's value the fill would wait
 * for it to come back and lag the pointer. So the slider is drawn from a
 * local draft (clamped with music_types' `clampVolume` / `clampPan`) and
 * `onCommit` is the release. `kind` picks the control rather than a min/max,
 * because volume and pan are different *shapes*: see `tracks/mixer-controls`.
 */
export function CommitSlider({
  label,
  rowLabel,
  value,
  onCommit,
  kind,
  disabled,
}: {
  /** The accessible name, which says which track property this is. */
  label: string;
  /** The visible text in the row's label column. */
  rowLabel: string;
  value: number;
  onCommit: (value: number) => void;
  kind: 'volume' | 'pan';
  disabled?: boolean;
}) {
  const t = useT();
  const [draft, setDraft] = useState(value);
  useEffect(() => setDraft(value), [value]);

  if (kind === 'volume')
    return (
      <VolumeSlider
        label={label}
        rowLabel={rowLabel}
        value={draft}
        {...(disabled === undefined ? {} : { disabled })}
        onChange={next => setDraft(clampVolume(next))}
        onCommit={onCommit}
      />
    );
  return (
    <PanSlider
      label={label}
      rowLabel={rowLabel}
      value={draft}
      {...(disabled === undefined ? {} : { disabled })}
      onChange={next => setDraft(clampPan(next))}
      onCommit={onCommit}
      resetLabel={t('inspector.centerPan')}
      onReset={() => {
        // Straight to the store rather than through the drag's commit: the
        // button is not the slider, and centring is a decision rather than
        // the end of a gesture.
        setDraft(0);
        onCommit(0);
      }}
    />
  );
}
