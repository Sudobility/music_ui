/**
 * A text field with the button that acts on it, on one line and one height.
 *
 * The two come from the library at different heights (a field of 33 points
 * beside a button of 44), and side by side that reads as two controls that
 * happen to be neighbours rather than one form. Both are drawn at
 * `MIN_TOUCH_TARGET` here: the taller of the two, and the least either
 * platform asks a control to be.
 *
 * The heights are stated as a style, not left to a class: `className` merges
 * with the library's own, and which of two heights wins a merge is not
 * something a caller can see from here.
 */
import type { ComponentProps } from 'react';
import { Box, Button, Input } from '@sudobility/ui/components';
import { MIN_TOUCH_TARGET } from './touch-target';

export type FieldRowProps = {
  /** The field's accessible name, and its placeholder unless one is given. */
  label: string;
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  /** The button's words, and its accessible name. */
  action: string;
  onAction: () => void;
  /** The button is drawn but refuses: nothing to act on, or already acting. */
  actionDisabled?: boolean;
  /** The button's work is under way: it spins and refuses a second press. */
  actionLoading?: boolean;
  /** Passed to the field: keyboard, capitalisation, length. */
  input?: Omit<
    ComponentProps<typeof Input>,
    'value' | 'onChange' | 'placeholder' | 'aria-label' | 'className'
  >;
};

export function FieldRow({
  label,
  value,
  onChange,
  placeholder,
  action,
  onAction,
  actionDisabled = false,
  actionLoading = false,
  input,
}: FieldRowProps) {
  return (
    <Box className='flex flex-row items-center gap-2'>
      <Box className='flex-1' dynamicStyle={{ height: MIN_TOUCH_TARGET }}>
        <Input
          {...input}
          value={value}
          onChange={event => onChange(event.target.value)}
          placeholder={placeholder ?? label}
          aria-label={label}
          className='border-border h-full rounded-md border py-0'
        />
      </Box>
      <Box dynamicStyle={{ height: MIN_TOUCH_TARGET }}>
        <Button
          onClick={onAction}
          disabled={actionDisabled}
          loading={actionLoading}
          aria-label={action}
          className='h-full'
        >
          {action}
        </Button>
      </Box>
    </Box>
  );
}
