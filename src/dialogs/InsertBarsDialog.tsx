/**
 * Insert empty bars before or after the caret, and optionally have them
 * generated.
 */
import { useEffect, useState } from 'react';
import { Box, FormModal, Input, Switch, Text } from '@sudobility/ui/components';
import type { InsertBarsPosition } from '@sudobility/music_editing';
import { IS_WEB } from '../controls';
import { useT } from '../host';
import { RadioList } from '../controls/RadioList';

export type InsertBarsDialogResult = {
  count: number;
  position: InsertBarsPosition;
  generate: boolean;
};

export type InsertBarsDialogProps = {
  open: boolean;
  onClose: () => void;
  onSubmit: (result: InsertBarsDialogResult) => void;
  /**
   * True while the generation asked for here is being started: Insert spins
   * and the dialog stays open, every way out refused, until the job is
   * accepted.
   */
  submitting?: boolean;
};

function ignore(): void {}

const NOTE_CLASS = IS_WEB
  ? 'text-xs text-muted-foreground'
  : 'text-muted-foreground text-sm';

export function InsertBarsDialog({
  open,
  onClose,
  onSubmit,
  submitting = false,
}: InsertBarsDialogProps) {
  const t = useT();
  const [count, setCount] = useState('4');
  const [position, setPosition] = useState<InsertBarsPosition>('after');
  const [generate, setGenerate] = useState(false);

  useEffect(() => {
    if (!open) return;
    setCount('4');
    setPosition('after');
    setGenerate(false);
  }, [open]);

  const submit = (): void => {
    if (submitting) return;
    const parsed = Number(count);
    if (!Number.isInteger(parsed) || parsed < 1 || parsed > 999) return;
    onSubmit({ count: parsed, position, generate });
  };

  return (
    <FormModal
      open={open}
      // Android's Back reaches `onClose` whatever `saving` says.
      onClose={submitting ? ignore : onClose}
      title={t('editor.insertBarsTitle')}
      onSave={submit}
      saveLabel={t('editor.insertBars')}
      saving={submitting}
      {...(IS_WEB ? { savingLabel: t('common.starting') } : {})}
      closeAriaLabel={t('common.closeDialog')}
    >
      <Box className='flex flex-col gap-4'>
        <Box className='flex flex-col gap-1'>
          <Text as='span' className={NOTE_CLASS}>
            {t('editor.barCount')}
          </Text>
          <Input
            value={count}
            autoFocus
            inputMode='numeric'
            aria-label={t('editor.barCount')}
            onChange={event => setCount(event.target.value)}
          />
        </Box>

        <RadioList
          label={t('editor.insertBarsPosition')}
          name='insert-bars-position'
          value={position}
          onChange={value =>
            setPosition(value === 'before' ? 'before' : 'after')
          }
          options={[
            { value: 'before', label: t('editor.insertBarsBefore') },
            { value: 'after', label: t('editor.insertBarsAfter') },
          ]}
        />

        <Box className='flex flex-row items-center gap-3'>
          <Switch
            checked={generate}
            onCheckedChange={setGenerate}
            aria-label={t('editor.generateInsertedBars')}
          />
          <Box className='flex flex-1 flex-col'>
            <Text
              as='span'
              className={
                IS_WEB ? 'text-sm text-foreground' : 'text-foreground text-base'
              }
            >
              {t('editor.generateInsertedBars')}
            </Text>
            <Text as='span' className={NOTE_CLASS}>
              {t('editor.generateInsertedBarsHint')}
            </Text>
          </Box>
        </Box>
      </Box>
    </FormModal>
  );
}

/** The names the React Native apps know this by. */
export type InsertBarsSheetResult = InsertBarsDialogResult;
export type InsertBarsSheetProps = InsertBarsDialogProps;
export const InsertBarsSheet = InsertBarsDialog;
