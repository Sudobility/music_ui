/**
 * A labelled row in the inspector, and the empty state of a tab.
 *
 * The label sits above the control: at the panel's width a label beside its
 * control leaves neither enough room.
 */
import type { ReactNode } from 'react';
import { Box, Text, cn } from '@sudobility/ui/components';
import { IS_WEB } from '../controls';
import { FIELD_LABEL_CLASS } from './shared';

export function Field({
  label,
  hint,
  className,
  children,
}: {
  label: string;
  hint?: string;
  /** Extra classes on the column (a `flex-1` for a field sharing a row). */
  className?: string;
  children: ReactNode;
}) {
  return (
    <Box className={cn('flex flex-col gap-1', className)}>
      <Text as='span' className={FIELD_LABEL_CLASS}>
        {label}
      </Text>
      {children}
      {hint ? (
        <Text as='span' className={FIELD_LABEL_CLASS}>
          {hint}
        </Text>
      ) : null}
    </Box>
  );
}

/**
 * What a tab says when it has nothing to show: no score at all, or nothing of
 * its kind selected. The first is a statement (`tone='foreground'` on the
 * web); the second a prompt.
 */
export function EmptyTab({
  message,
  hint,
  tone = 'muted',
}: {
  message: string;
  hint?: string;
  tone?: 'foreground' | 'muted';
}) {
  if (IS_WEB)
    return (
      <Box className='flex flex-col gap-1 p-2'>
        <Text
          as='p'
          className={
            tone === 'foreground'
              ? 'text-sm text-foreground'
              : 'text-sm text-muted-foreground'
          }
        >
          {message}
        </Text>
        {hint ? (
          <Text as='p' className='text-xs text-muted-foreground'>
            {hint}
          </Text>
        ) : null}
      </Box>
    );
  return (
    <Box className='flex flex-col items-center gap-1 py-6'>
      <Text className='text-muted-foreground text-base'>{message}</Text>
      {hint ? (
        <Text className='text-muted-foreground text-sm'>{hint}</Text>
      ) : null}
    </Box>
  );
}
