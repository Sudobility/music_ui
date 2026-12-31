/**
 * A message, and at most one thing to do about it.
 *
 * `ConfirmSheet` is the general form: a title, a message, an optional second
 * line, Cancel, and a confirm button when the caller names one (left out, it
 * is a notice with only a way out). `ConfirmDialog` is the yes/no question
 * asked before a destructive action (delete project, delete track, reset
 * device data, replace a project with a fresh import): the confirm is always
 * there, "Confirm" unless named, and red unless told otherwise.
 *
 * On `FormModal` like every other dialog here, through its `actions` footer:
 * the single-CTA form cannot render a destructive confirm, and a red button is
 * the whole point of a delete prompt.
 */
import { Box, FormModal, Text } from '@sudobility/ui/components';
import { IS_WEB } from '../controls';
import { useT } from '../host';

export type ConfirmSheetProps = {
  open: boolean;
  title: string;
  message: string;
  /** A second, quieter line: the consequence, or what to do instead. */
  secondaryMessage?: string;
  /** Left out (with `onConfirm`), the sheet has only Cancel. */
  confirmLabel?: string;
  cancelLabel?: string;
  /** Renders the confirm button in the destructive colour. */
  destructive?: boolean;
  /**
   * True while the confirmed work is running. The confirm button spins and
   * refuses a second press, and the dialog cannot be dismissed meanwhile: it
   * stays open until the caller closes it.
   */
  busy?: boolean;
  /** What the confirm button says (web) / is called (React Native) while busy. */
  busyLabel?: string;
  onConfirm?: () => void;
  onCancel: () => void;
};

function ignore(): void {}

export function ConfirmSheet({
  open,
  title,
  message,
  secondaryMessage,
  confirmLabel,
  cancelLabel,
  destructive = false,
  busy = false,
  busyLabel,
  onConfirm,
  onCancel,
}: ConfirmSheetProps) {
  const t = useT();
  const confirmAction =
    confirmLabel && onConfirm
      ? [
          {
            label: confirmLabel,
            onClick: () => {
              if (!busy) onConfirm();
            },
            variant: destructive
              ? ('destructive' as const)
              : ('primary' as const),
            loading: busy,
            ...(IS_WEB
              ? // The web button reads its label beside the spinner.
                {
                  loadingLabel: busyLabel ?? t('common.working'),
                  autoFocus: true,
                }
              : // React Native's draws the spinner alone, so the words are
                // its accessible name for the wait.
                busy && busyLabel
                ? { ariaLabel: busyLabel }
                : {}),
          },
        ]
      : [];
  return (
    <FormModal
      open={open}
      title={title}
      // Android's Back reaches `onClose` whatever `saving` says.
      onClose={busy ? ignore : onCancel}
      {...(IS_WEB ? { size: 'small' as const } : {})}
      // Blocks Escape, the overlay and the × while the work runs.
      saving={busy}
      actions={[
        {
          label: cancelLabel ?? t('common.cancel'),
          onClick: onCancel,
          variant: 'ghost' as const,
          disabled: busy,
        },
        ...confirmAction,
      ]}
      // Not `cancelLabel`: the footer already has a button by that name, and
      // two controls sharing an accessible name is ambiguous to a screen
      // reader and an outright strict-mode failure in tests.
      closeAriaLabel={t('common.closeDialog')}
    >
      {IS_WEB ? (
        <Box className='flex flex-col gap-2'>
          <Text as='p' className='text-sm text-muted-foreground'>
            {message}
          </Text>
          {secondaryMessage ? (
            <Text as='p' className='text-xs text-muted-foreground'>
              {secondaryMessage}
            </Text>
          ) : null}
        </Box>
      ) : (
        <Box className='flex flex-col gap-2 p-1'>
          <Text className='text-foreground text-base'>{message}</Text>
          {secondaryMessage ? (
            <Text className='text-muted-foreground text-sm'>
              {secondaryMessage}
            </Text>
          ) : null}
        </Box>
      )}
    </FormModal>
  );
}

export type ConfirmDialogProps = Omit<
  ConfirmSheetProps,
  'onConfirm' | 'secondaryMessage'
> & {
  onConfirm: () => void;
};

export function ConfirmDialog({
  confirmLabel,
  destructive = true,
  ...rest
}: ConfirmDialogProps) {
  const t = useT();
  // Resolved here rather than as a parameter default: a default is evaluated
  // once at module scope, which would freeze the label in whatever language
  // was active when the module first loaded.
  return (
    <ConfirmSheet
      {...rest}
      confirmLabel={confirmLabel ?? t('common.confirm')}
      destructive={destructive}
    />
  );
}
