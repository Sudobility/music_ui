/**
 * A button that turns into a spinner while the work it started is running,
 * and cannot be pressed a second time meanwhile.
 *
 * The contract's `Button`, disabled and `aria-busy` while pending. The wait
 * is drawn per platform: the web draws the spinner and the pending words in
 * the label's place (`Button`'s own `loading` draws a spinner beside the
 * label it keeps); React Native uses `loading` (a spinner at full strength,
 * `busy` reported) and names the wait.
 */
import type { ComponentProps } from 'react';
import { Box, Button } from '@sudobility/ui/components';
import type { UiPointerEvent } from '@sudobility/ui/components';
import { InkSpinner } from './InkSpinner';
import { IS_WEB } from './bar';

export type PendingButtonProps = ComponentProps<typeof Button> & {
  /** True while the work this button started is running. */
  pending?: boolean;
  /**
   * What the button says while pending ("Saving…"): beside the spinner on
   * the web, the accessible name of the wait on React Native. Omit for an
   * icon button.
   */
  pendingLabel?: string;
  /**
   * Takes the button out of (or keeps it in) the keyboard's tab order: a
   * second face of a control that is already reachable elsewhere.
   */
  tabIndex?: 0 | -1;
};

export function PendingButton({
  pending = false,
  pendingLabel,
  disabled,
  onClick,
  children,
  'aria-label': ariaLabel,
  ...rest
}: PendingButtonProps) {
  // `disabled` / `loading` already refuse a press; this also refuses one
  // dispatched in the same tick as the first, before the re-render lands.
  const press = (event: UiPointerEvent): void => {
    if (pending) return;
    onClick?.(event);
  };
  if (!IS_WEB) {
    const label = pending && pendingLabel ? pendingLabel : ariaLabel;
    return (
      <Button
        {...rest}
        {...(disabled === undefined ? {} : { disabled })}
        loading={pending}
        {...(label === undefined ? {} : { 'aria-label': label })}
        onClick={press}
      >
        {children}
      </Button>
    );
  }
  return (
    <Button
      {...rest}
      {...(ariaLabel === undefined ? {} : { 'aria-label': ariaLabel })}
      disabled={disabled || pending}
      {...(pending ? { 'aria-busy': true } : {})}
      onClick={press}
    >
      {pending ? (
        pendingLabel === undefined ? (
          <InkSpinner color='currentColor' />
        ) : (
          <Box as='span' className='inline-flex flex-row items-center gap-2'>
            <InkSpinner color='currentColor' />
            {pendingLabel}
          </Box>
        )
      ) : (
        children
      )}
    </Button>
  );
}
