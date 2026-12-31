/**
 * Jump the caret to a bar by number.
 *
 * A long score has no other way to get somewhere specific: the caret is
 * placed by pressing, so reaching bar 180 means scrolling until you find it by
 * eye. Everything the editor aims (insertion, "play from here", a range
 * selection anchor) starts at the caret, so being unable to put it somewhere
 * by name makes all of them slower on exactly the scores where it matters
 * most, and more so under a finger than under a scroll wheel.
 *
 * Bars are numbered as the gutter draws them: not the zero-based index the
 * score stores, and not `index + 1` either, since a pickup has no number. The
 * dialog hands over the text as typed and `goToBarFromInput` (music_editing)
 * decides what it names.
 */
import { useEffect, useState } from 'react';
import { Box, FormModal, Input, Text } from '@sudobility/ui/components';
import { IS_WEB } from '../controls';
import { useT } from '../host';

export type GoToBarDialogProps = {
  open: boolean;
  /** How many bars there are, so the prompt can say the range. */
  barCount: number;
  onClose: () => void;
  /**
   * Given the text as typed. Returns false when it names no bar (blank, not
   * a number, a bar that does not exist), which keeps the dialog open.
   */
  onGo: (text: string) => boolean;
};

const NOTE_CLASS = IS_WEB
  ? 'text-xs text-muted-foreground'
  : 'text-muted-foreground text-sm';
const ERROR_CLASS = IS_WEB
  ? 'text-xs text-destructive'
  : 'text-destructive text-sm';

export function GoToBarDialog({
  open,
  barCount,
  onClose,
  onGo,
}: GoToBarDialogProps) {
  const t = useT();
  const [value, setValue] = useState('');
  const [error, setError] = useState(false);

  useEffect(() => {
    if (open) {
      setValue('');
      setError(false);
    }
  }, [open]);

  const submit = (): void => {
    if (!onGo(value)) {
      setError(true);
      return;
    }
    onClose();
  };

  return (
    <FormModal
      open={open}
      onClose={onClose}
      title={t('editor.goToBar')}
      onSave={submit}
      saveLabel={t('editor.go')}
      closeAriaLabel={t('common.closeDialog')}
    >
      <Box className='flex flex-col gap-1'>
        <Text as='span' className={NOTE_CLASS}>
          {t('editor.barNumberOf', { count: barCount })}
        </Text>
        <Input
          value={value}
          autoFocus
          /*
            A number pad rather than the full keyboard: there is nothing but
            digits to type here, and on a phone the wrong keyboard is the
            difference between one tap and three.
          */
          inputMode='numeric'
          {...(IS_WEB ? {} : { enterKeyHint: 'go' as const })}
          aria-label={t('editor.barNumber')}
          onChange={event => {
            setValue(event.target.value);
            setError(false);
          }}
          onKeyDown={event => {
            if (event.key === 'Enter') submit();
          }}
        />
        {/* Says what is wrong and what would be right, rather than just refusing. */}
        {error ? (
          <Text as='span' className={ERROR_CLASS}>
            {t('editor.noSuchBar', { count: barCount })}
          </Text>
        ) : null}
      </Box>
    </FormModal>
  );
}

/** The name the React Native apps know this by. */
export type GoToBarSheetProps = GoToBarDialogProps;
export const GoToBarSheet = GoToBarDialog;
