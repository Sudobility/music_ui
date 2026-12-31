/**
 * A sheet that holds the controls a bar could not fit.
 *
 * Unlike `OverflowMenu`, whose rows just *run* an action, these rows each
 * hold a live control (a toggle, a select, a slider, a field), so the sheet is
 * a small settings panel: the label on the left, the control on the right. A
 * bar hands it the controls it moves off itself in a compact window; with
 * room, the bar shows them inline and this is not used.
 */
import type { ReactNode } from 'react';
import { Box, FormModal, Text } from '@sudobility/ui/components';
import { useT } from '../host';

export type ControlRow = {
  /** Stable key for the row. */
  key: string;
  /** The control's name, already localized. */
  label: string;
  /** The live control: a toggle, select, slider or field. */
  control: ReactNode;
};

export type ControlsSheetProps = {
  open: boolean;
  title: string;
  onClose: () => void;
  rows: readonly ControlRow[];
};

export function ControlsSheet({
  open,
  title,
  onClose,
  rows,
}: ControlsSheetProps) {
  const t = useT();
  return (
    <FormModal
      open={open}
      title={title}
      onClose={onClose}
      actions={[]}
      closeAriaLabel={t('common.closeDialog')}
    >
      <Box className='flex flex-col gap-3 p-1'>
        {rows.map(row => (
          <Box
            key={row.key}
            className='flex min-h-11 flex-row items-center justify-between gap-3'
          >
            <Text className='text-foreground text-base'>{row.label}</Text>
            <Box className='flex shrink-0 flex-row items-center'>
              {row.control}
            </Box>
          </Box>
        ))}
      </Box>
    </FormModal>
  );
}
