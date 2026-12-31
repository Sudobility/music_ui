/**
 * A text field: the contract `Input`, with one platform rule.
 *
 * `min`, `max`, `step` and `readOnly` are the contract's own (a DOM number
 * input bounds its spinner and arrow keys by them; React Native has no
 * spinner and ignores them; the caller bounds what it commits either way).
 *
 * React Native shows a field that is not to be edited as a disabled one
 * (dimmed, announced as disabled), as it always has; the web's stays
 * focusable and selectable.
 */
import type { ComponentProps, ComponentType } from 'react';
import { Input } from '@sudobility/ui/components';
import { IS_WEB } from './bar';

export type FieldInputProps = ComponentProps<typeof Input>;

export const FieldInput: ComponentType<FieldInputProps> = ({
  readOnly,
  disabled,
  ...rest
}) => (
  <Input
    {...rest}
    {...(IS_WEB
      ? {
          ...(readOnly === undefined ? {} : { readOnly }),
          ...(disabled === undefined ? {} : { disabled }),
        }
      : disabled || readOnly
        ? { disabled: true }
        : {})}
  />
);
