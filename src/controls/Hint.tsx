/**
 * A hover hint around a control or a readout.
 *
 * Only the web has a pointer to hover with: there it is the contract's
 * `Tooltip`. React Native has no hover, so the children are rendered as they
 * are and the hint is the control's own accessibility hint.
 */
import type { ReactNode } from 'react';
import { Box, Tooltip } from '@sudobility/ui/components';
import { IS_WEB } from './bar';

export interface HintProps {
  /** What the tooltip says. */
  content: string;
  placement?: 'top' | 'bottom';
  /**
   * The wrapped control fills its parent's width. The tooltip's own wrapper
   * is `inline-block`, which collapses a full-width slider to its intrinsic
   * size, and the contract's `Tooltip` takes no class for it; a column
   * around it stretches it instead.
   */
  fill?: boolean;
  children: ReactNode;
}

export function Hint({
  content,
  placement,
  fill = false,
  children,
}: HintProps) {
  if (!IS_WEB) return <>{children}</>;
  const tooltip = (
    <Tooltip content={content} {...(placement ? { placement } : {})}>
      {children}
    </Tooltip>
  );
  return fill ? <Box className='flex w-full flex-col'>{tooltip}</Box> : tooltip;
}
