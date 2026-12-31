/** A generation form's field: its label above the control. */
import type { ReactNode } from 'react';
import { Box, Text } from '@sudobility/ui/components';
import { IS_WEB } from '../controls';

export function FormField({
  label,
  grow = false,
  children,
}: {
  label: string;
  /** Shares a row with its neighbours (web). */
  grow?: boolean;
  children: ReactNode;
}) {
  return (
    <Box
      className={
        IS_WEB
          ? grow
            ? 'flex flex-1 flex-col gap-1 text-sm'
            : 'flex flex-col gap-1 text-sm'
          : 'flex flex-col gap-1 pb-3'
      }
    >
      <Text as='span' className='text-muted-foreground text-sm'>
        {label}
      </Text>
      {children}
    </Box>
  );
}
