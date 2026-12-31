/**
 * An overflow "…" button that gathers secondary actions into a sheet.
 *
 * In a compact window a bar holds more full-size controls than fit a row, so
 * the ones that are not the primary few move behind this menu. With room for
 * every control the bars show them all and this is not used.
 *
 * The sheet is `FormModal` with one `Button` per action: a row that names the
 * action and runs it.
 */
import { useState } from 'react';
import { Box, Button, FormModal } from '@sudobility/ui/components';
import { useT } from '../host';
import { ToneIcon } from '../icons/ToneIcon';
import type { InkTone } from '../theme/ink';
import { ToolButton } from './ToolButton';

export type OverflowAction = {
  /** Stable key for the row. */
  key: string;
  /** The action's name, already localized. */
  label: string;
  onClick: () => void;
  /** Offered but unavailable: shown greyed rather than dropped. */
  disabled?: boolean;
};

export type OverflowMenuProps = {
  actions: readonly OverflowAction[];
  /** The "…" glyph's ink; `foreground` unless on a coloured bar. */
  tone?: InkTone;
  /** The sheet's heading; defaults to "More actions". */
  title?: string;
};

export function OverflowMenu({ actions, tone, title }: OverflowMenuProps) {
  const t = useT();
  const [open, setOpen] = useState(false);
  if (actions.length === 0) return null;
  const heading = title ?? t('editor.moreActions');
  return (
    <>
      <ToolButton label={heading} onClick={() => setOpen(true)}>
        <ToneIcon name='more' {...(tone ? { tone } : {})} />
      </ToolButton>
      <FormModal
        open={open}
        title={heading}
        onClose={() => setOpen(false)}
        actions={[]}
        closeAriaLabel={t('common.closeDialog')}
      >
        <Box className='flex flex-col gap-2 p-1'>
          {actions.map(action => (
            <Button
              key={action.key}
              variant='secondary'
              disabled={action.disabled === true}
              onClick={() => {
                setOpen(false);
                action.onClick();
              }}
              aria-label={action.label}
            >
              {action.label}
            </Button>
          ))}
        </Box>
      </FormModal>
    </>
  );
}
