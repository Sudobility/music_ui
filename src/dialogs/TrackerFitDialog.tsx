/**
 * What an export to this format will lose, and a chance to back out.
 *
 * Shown **only** when something was actually lost: a clean fit writes the
 * file with no click, which is the common case for XM and IT. The numbers are
 * named rather than summarised: "some notes were changed" is not something a
 * user can act on, where "12 notes outside ProTracker's range were moved"
 * tells them to try XM instead.
 *
 * Which kinds of loss exist, and the order a reader meets them in, is
 * `trackerFitLosses` in music_codecs: a fact about the format rather than
 * about this dialog. A host passes the fit `report`, or the `losses` it has
 * already read from one. The counts pluralise through the host's texts rather
 * than by appending an "s", which is an English-only rule.
 */
import { Box, FormModal, Text } from '@sudobility/ui/components';
import { trackerFitLosses } from '@sudobility/music_codecs';
import type { TrackerFitLoss, TrackerFitReport } from '@sudobility/music_types';
import { IS_WEB, Region } from '../controls';
import { useT } from '../host';

export type TrackerFitLosses = ReadonlyArray<{
  kind: TrackerFitLoss;
  count: number;
}>;

export type TrackerFitDialogProps = {
  open: boolean;
  format: string;
  onConfirm: () => void;
  onCancel: () => void;
  /** True while the module is being written: Export anyway spins, the dialog stays. */
  busy?: boolean;
} & (
  | { report: TrackerFitReport; losses?: undefined }
  | { losses: TrackerFitLosses; report?: undefined }
);

export function TrackerFitDialog({
  open,
  format,
  report,
  losses,
  onConfirm,
  onCancel,
  busy = false,
}: TrackerFitDialogProps) {
  const t = useT();
  const lost: TrackerFitLosses = losses ?? trackerFitLosses(report);
  const lines = lost.map(({ kind, count }) => ({
    kind,
    text: t(`trackerFit.${kind}`, { count, format }),
  }));
  return (
    <FormModal
      open={open}
      title={t('trackerFit.title', { format })}
      onClose={() => {
        if (!busy) onCancel();
      }}
      closeAriaLabel={t('common.closeDialog')}
      saving={busy}
      actions={[
        {
          label: t('common.cancel'),
          onClick: onCancel,
          ...(IS_WEB ? {} : { variant: 'ghost' as const }),
          disabled: busy,
        },
        {
          label: t('trackerFit.exportAnyway'),
          onClick: () => {
            if (!busy) onConfirm();
          },
          loading: busy,
          ...(IS_WEB ? { loadingLabel: t('common.exporting') } : {}),
        },
      ]}
    >
      {IS_WEB ? (
        <Box className='flex flex-col gap-3'>
          <Text as='p' className='text-sm text-foreground'>
            {t('trackerFit.doesNotFit', { format })}
          </Text>
          <Region role='list' className='flex list-disc flex-col gap-1 pl-5'>
            {lines.map(line => (
              <Region key={line.kind} role='listitem' className='list-item'>
                <Text as='span' className='text-sm text-foreground'>
                  {line.text}
                </Text>
              </Region>
            ))}
          </Region>
          <Text as='p' className='text-sm text-muted-foreground'>
            {t('trackerFit.notesOnly')}
          </Text>
        </Box>
      ) : (
        <Box className='flex flex-col gap-2'>
          {lines.map(line => (
            <Text key={line.kind} className='text-foreground text-base'>
              {line.text}
            </Text>
          ))}
        </Box>
      )}
    </FormModal>
  );
}
