/**
 * The three choices a printout takes: what to print (the whole score, or one
 * track's part), the paper, and its orientation. One set of fields, laid out
 * by whoever holds them: stacked under their names in a sheet, or side by
 * side in a bar (where each select names itself).
 *
 * The values and their setters are `usePrintOptions` of
 * `@sudobility/printing`, which both platforms' print flows hold.
 */
import { Box } from '@sudobility/ui/components';
import { ORIENTATION_OPTIONS, PAPER_OPTIONS } from '@sudobility/music_types';
import type {
  PaperOrientation,
  PaperSize,
  Score,
} from '@sudobility/music_types';
import { WHOLE_SCORE } from '@sudobility/music_drawing';
import { useT } from '../host';
import { Field } from '../inspector/Field';
import { OptionSelect } from '../controls/OptionSelect';

export type PrintOptionFieldsProps = {
  /** The score whose tracks are the parts on offer; none yet offers only the whole score. */
  score: Score | null;
  scope: string;
  onScopeChange: (scope: string) => void;
  paper: PaperSize;
  onPaperChange: (paper: PaperSize) => void;
  orientation: PaperOrientation;
  onOrientationChange: (orientation: PaperOrientation) => void;
  /**
   * `stacked` (default): each select under its name, full width. `inline`:
   * the three side by side, sized to their content, named for assistive
   * technology only.
   */
  layout?: 'stacked' | 'inline';
};

/** A select in a bar is as wide as what it says. */
const INLINE_TRIGGER_CLASS = 'h-auto w-auto px-3 py-1.5';

/**
 * The scope to show and print: a part whose track has since been deleted
 * falls back to the whole score rather than to nothing.
 */
export function effectivePrintScope(score: Score | null, scope: string) {
  return score?.tracks.some(track => track.id === scope) ? scope : WHOLE_SCORE;
}

export function PrintOptionFields({
  score,
  scope,
  onScopeChange,
  paper,
  onPaperChange,
  orientation,
  onOrientationChange,
  layout = 'stacked',
}: PrintOptionFieldsProps) {
  const t = useT();
  const inline = layout === 'inline';
  const trigger = inline ? { className: INLINE_TRIGGER_CLASS } : {};

  const scopeSelect = (
    <OptionSelect
      label={t('print.whatToPrint')}
      value={effectivePrintScope(score, scope)}
      options={[
        { value: WHOLE_SCORE, label: t('print.wholeScore') },
        ...(score?.tracks ?? []).map(track => ({
          value: track.id,
          label: track.name,
        })),
      ]}
      onChange={onScopeChange}
      {...trigger}
    />
  );
  const paperSelect = (
    <OptionSelect
      label={t('print.paper')}
      value={paper}
      options={PAPER_OPTIONS.map(option => ({
        value: option.value,
        label: t(option.labelKey),
      }))}
      onChange={value => onPaperChange(value as PaperSize)}
      {...trigger}
    />
  );
  const orientationSelect = (
    <OptionSelect
      label={t('print.orientation')}
      value={orientation}
      options={ORIENTATION_OPTIONS.map(option => ({
        value: option.value,
        label: t(option.labelKey),
      }))}
      onChange={value => onOrientationChange(value as PaperOrientation)}
      {...trigger}
    />
  );

  if (inline)
    return (
      <>
        {scopeSelect}
        {paperSelect}
        {orientationSelect}
      </>
    );
  return (
    <Box className='flex flex-col gap-3'>
      <Field label={t('print.whatToPrint')}>{scopeSelect}</Field>
      <Field label={t('print.paper')}>{paperSelect}</Field>
      <Field label={t('print.orientation')}>{orientationSelect}</Field>
    </Box>
  );
}
