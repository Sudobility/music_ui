/**
 * "Add a track, written for this score": a prompt, the instrument the new
 * part is for, and the model that writes it.
 *
 * Settings only: submitting hands the host the three answers, the host
 * builds the request (`buildGenerateTrackRequest` over its score, then
 * `withGenerationVariant`) and starts the job. The dialog stays up, its
 * button spinning, while `pending`.
 */
import { useEffect, useState } from 'react';
import { Box, FormModal, Text } from '@sudobility/ui/components';
import {
  DEFAULT_INSTRUMENT_VALUE,
  instrumentChoiceFor,
  type InstrumentChoice,
} from '@sudobility/music_lib';
import { IS_WEB } from '../controls';
import { useT } from '../host';
import { MultilineInput } from '../controls/MultilineInput';
import { OptionSelect } from '../controls/OptionSelect';
import { FormField } from './FormField';
import { useInstrumentOptions } from './options';
import { useGenerationModel } from './useGenerationModel';
import type { GenerationModelStore } from './useGenerationModel';

export type GenerateTrackDialogProps = {
  open: boolean;
  /** True while the job is being started: Generate spins, the dialog stays open. */
  pending: boolean;
  /** The trimmed prompt, the instrument chosen and the backend to send it to. */
  onGenerate: (
    prompt: string,
    instrument: InstrumentChoice,
    variant: string
  ) => void;
  onClose: () => void;
  /** Every bar of the score, once: what the server bills for a new part. */
  estimatedCredits?: number;
  /**
   * Where the model preference lives (see `useGenerationModel`): the web's
   * editor store (defaults to the app-wide one) or a React Native app's
   * device-prefs store, without which there is no Model picker.
   */
  store?: GenerationModelStore;
};

function ignore(): void {}

export function GenerateTrackDialog({
  open,
  pending,
  estimatedCredits = 0,
  store,
  onGenerate,
  onClose,
}: GenerateTrackDialogProps) {
  const t = useT();
  const [prompt, setPrompt] = useState('');
  const [value, setValue] = useState(DEFAULT_INSTRUMENT_VALUE);
  const model = useGenerationModel(store);
  // A part added to an open score on a touch screen is an instrument: the
  // singers are New Project's.
  const instrumentOptions = useInstrumentOptions({ voices: IS_WEB });

  // Reopening must not inherit the last prompt: it was written for a part
  // that now exists.
  useEffect(() => {
    if (open) setPrompt('');
  }, [open]);

  const trimmed = prompt.trim();
  const generate = (): void => {
    if (!pending)
      onGenerate(trimmed, instrumentChoiceFor(value), model.selected);
  };

  return (
    <FormModal
      open={open}
      title={t('generateTrack.title')}
      {...(IS_WEB
        ? {
            // The single-CTA form: Generate, spinning while the job starts.
            onClose,
            onSave: generate,
            saving: pending,
            savingLabel: t('common.starting'),
            canSave: trimmed.length > 0,
            saveLabel: t('generate.action'),
            size: 'small' as const,
          }
        : {
            onClose: pending ? ignore : onClose,
            saving: pending,
            closeAriaLabel: t('common.closeDialog'),
            actions: [
              {
                label: t('common.cancel'),
                onClick: onClose,
                variant: 'ghost' as const,
                disabled: pending,
              },
              {
                label: t('generate.action'),
                disabled: trimmed === '',
                loading: pending,
                onClick: generate,
              },
            ],
          })}
    >
      <Box className={IS_WEB ? 'flex flex-col gap-4' : 'flex flex-col'}>
        <Text
          as='p'
          className={
            IS_WEB
              ? 'text-sm text-muted-foreground'
              : 'text-muted-foreground pb-3 text-base'
          }
        >
          {t('generateTrack.intro')}
        </Text>

        <FormField label={t('generateTrack.promptLabel')}>
          <MultilineInput
            label={t(IS_WEB ? 'generate.prompt' : 'generateTrack.promptLabel')}
            rows={3}
            value={prompt}
            onChange={setPrompt}
            placeholder={t('generateTrack.promptPlaceholder')}
          />
        </FormField>

        <FormField label={t('generate.instrument')}>
          <OptionSelect
            label={t('generate.instrument')}
            value={value}
            options={instrumentOptions}
            onChange={setValue}
          />
        </FormField>

        {model.choosable ? (
          <FormField label={t('generateScore.model')}>
            <OptionSelect
              label={t('generateScore.model')}
              value={model.selected}
              options={model.providers.map(({ value: variant, label }) => ({
                value: variant,
                label,
              }))}
              onChange={model.setSelected}
            />
          </FormField>
        ) : null}

        {estimatedCredits > 0 ? (
          <Text
            as='p'
            className={
              IS_WEB
                ? 'text-xs text-muted-foreground'
                : 'text-muted-foreground text-sm'
            }
          >
            {t('generate.estimate', { count: estimatedCredits })}
          </Text>
        ) : null}
      </Box>
    </FormModal>
  );
}
