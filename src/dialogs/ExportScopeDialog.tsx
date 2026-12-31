/**
 * Asks whether an export should carry the hidden tracks.
 *
 * Only shown when some are hidden. A file that quietly omits parts is hard to
 * notice until it matters, and silently exporting everything would equally
 * surprise someone who hid tracks precisely to extract a subset, so the
 * question is asked exactly when the two answers differ, and never otherwise.
 * (That rule is music_editing's `exportScopeNeedsPrompt`; the host asks it.)
 */
import { Box, FormModal, Text } from '@sudobility/ui/components';
import type { ExportScope } from '@sudobility/music_types';
import { IS_WEB } from '../controls';
import { useT } from '../host';

// The same two answers music_types names.
export type { ExportScope } from '@sudobility/music_types';

export type ExportScopeDialogProps = {
  open: boolean;
  /** How many tracks would be left out. Never 0 while `open`: see the module doc. */
  hiddenCount: number;
  onChoose: (scope: ExportScope) => void;
  onCancel: () => void;
  /**
   * The scope being exported, while the file is written: that button spins,
   * the other refuses a press, and the dialog stays open until it is done.
   */
  busy?: ExportScope | null;
};

function ignore(): void {}

export function ExportScopeDialog({
  open,
  hiddenCount,
  onChoose,
  onCancel,
  busy = null,
}: ExportScopeDialogProps) {
  const t = useT();
  const working = busy !== null;
  const choose = (scope: ExportScope): void => {
    if (!working) onChoose(scope);
  };
  /*
    The web's button reads "Exporting…" beside its spinner. React Native's
    draws the spinner alone, so the words are its accessible name for the
    wait, where the host carries them.
  */
  const waiting = (scope: ExportScope) =>
    IS_WEB
      ? { disabled: working, loadingLabel: t('common.exporting') }
      : {
          // The spinning button stays at full strength.
          disabled: working && busy !== scope,
          ...(busy === scope && t.exists('common.exporting')
            ? { ariaLabel: t('common.exporting') }
            : {}),
        };
  return (
    <FormModal
      open={open}
      title={t('exportScope.title')}
      // Android's Back reaches `onClose` whatever `saving` says.
      onClose={working ? ignore : onCancel}
      size='small'
      closeAriaLabel={t('common.closeDialog')}
      saving={working}
      actions={[
        {
          label: t('common.cancel'),
          onClick: onCancel,
          variant: 'ghost',
          disabled: working,
        },
        {
          label: t('exportScope.visibleOnly'),
          onClick: () => choose('visible'),
          variant: IS_WEB ? 'outline' : 'secondary',
          loading: busy === 'visible',
          ...waiting('visible'),
        },
        {
          label: t('print.wholeScore'),
          onClick: () => choose('all'),
          variant: 'primary',
          loading: busy === 'all',
          ...waiting('all'),
        },
      ]}
    >
      {IS_WEB ? (
        <Text as='p' className='text-sm text-muted-foreground'>
          {t('exportScope.hiddenCount', { count: hiddenCount })}
        </Text>
      ) : (
        <Box className='p-1'>
          <Text className='text-foreground text-base'>
            {t('exportScope.hiddenCount', { count: hiddenCount })}
          </Text>
        </Box>
      )}
    </FormModal>
  );
}

/** The name the React Native apps know this by. */
export const ExportScopeSheet = ExportScopeDialog;
export type ExportScopeSheetProps = ExportScopeDialogProps;
