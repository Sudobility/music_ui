/**
 * A modal that asks one question with a small set of answers.
 *
 * Cut and paste each have one ("leave silence or close the gap", "replace or
 * insert") and neither is a yes/no, so a confirm dialog cannot ask it. Each
 * caller writes its own question and its own option copy, because the wording
 * is the part that matters; this only owns the layout and the cancel
 * behaviour.
 *
 * The house rule for every caller: **ask only when the answers differ.** A
 * prompt whose options do the same thing is a click the user cannot get wrong
 * and therefore should not be shown.
 *
 * Where the answers sit is the platform's. On the web each is a full-width,
 * two-line button in the body (a footer row of peer actions cannot carry a
 * second line). On React Native they are the sheet's own bottom-bar actions,
 * with what each does spelled out in the body above them.
 */
import { Box, Button, FormModal, Text } from '@sudobility/ui/components';
import { IS_WEB, Region } from '../controls';
import { useT } from '../host';

export type DialogChoice<T extends string> = {
  value: T;
  label: string;
  /**
   * What this answer does, in one line under its label. Optional: a label
   * that is already the whole story carries none.
   */
  detail?: string;
  /** Exactly one option should be primary: the one most people want. */
  primary?: boolean;
  /**
   * Offered but not available. Shown rather than hidden, so the set of
   * answers does not change shape between visits; the `detail` line is what
   * says why.
   */
  disabled?: boolean;
};

export type ChoiceDialogProps<T extends string> = {
  open: boolean;
  title: string;
  /** The situation, in one sentence. Says what is true, not what to do. */
  message: string;
  choices: ReadonlyArray<DialogChoice<T>>;
  onChoose: (value: T) => void;
  onCancel: () => void;
};

export function ChoiceDialog<T extends string>({
  open,
  title,
  message,
  choices,
  onChoose,
  onCancel,
}: ChoiceDialogProps<T>) {
  const t = useT();
  const cancel = {
    label: t('common.cancel'),
    onClick: onCancel,
    variant: 'ghost' as const,
  };
  if (IS_WEB)
    return (
      <FormModal
        open={open}
        title={title}
        onClose={onCancel}
        size='small'
        closeAriaLabel={t('common.closeDialog')}
        // The choices are the content, not the footer.
        actions={[cancel]}
      >
        <Box className='flex flex-col gap-4'>
          <Text as='p' className='text-sm text-muted-foreground'>
            {message}
          </Text>
          <Box className='flex flex-col gap-2'>
            {choices.map(choice => (
              <Button
                key={choice.value}
                type='button'
                variant={choice.primary ? 'primary' : 'outline'}
                aria-label={choice.label}
                disabled={choice.disabled === true}
                onClick={() => onChoose(choice.value)}
                className='w-full justify-start text-left'
              >
                <Text
                  as='span'
                  className='flex flex-col items-start text-sm font-medium text-inherit'
                >
                  <Text as='span' className='text-sm font-medium text-inherit'>
                    {choice.label}
                  </Text>
                  {choice.detail ? (
                    <Text
                      as='span'
                      className='text-xs font-medium text-inherit opacity-80'
                    >
                      {choice.detail}
                    </Text>
                  ) : null}
                </Text>
              </Button>
            ))}
          </Box>
        </Box>
      </FormModal>
    );
  return (
    <FormModal
      open={open}
      title={title}
      onClose={onCancel}
      /*
        `actions`, not the `onSave` shorthand: that renders one full-width CTA
        and this has two answers, neither of which is "save".
      */
      actions={[
        cancel,
        ...choices.map(choice => ({
          label: choice.label,
          onClick: () => onChoose(choice.value),
          variant: choice.primary
            ? ('primary' as const)
            : ('secondary' as const),
          ...(choice.disabled ? { disabled: true } : {}),
        })),
      ]}
      // The × in the top bar is named "Cancel" by default, and two controls
      // with one accessible name are ambiguous read aloud.
      closeAriaLabel={t('common.closeDialog')}
    >
      <Box className='flex flex-col gap-3 p-1'>
        <Text className='text-foreground text-base'>{message}</Text>
        {choices.map(choice =>
          choice.detail ? (
            <Region
              key={choice.value}
              className='flex flex-col gap-0.5'
              {...(choice.disabled ? { style: { opacity: 0.5 } } : {})}
            >
              <Text className='text-foreground text-base font-medium'>
                {choice.label}
              </Text>
              <Text className='text-muted-foreground text-sm'>
                {choice.detail}
              </Text>
            </Region>
          ) : null
        )}
      </Box>
    </FormModal>
  );
}

/** The names the React Native apps know this by. */
export type Choice<T extends string> = DialogChoice<T>;
export type ChoiceSheetProps<T extends string> = ChoiceDialogProps<T>;
export const ChoiceSheet = ChoiceDialog;
