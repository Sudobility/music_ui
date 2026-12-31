/**
 * A named on/off tick: the control only, the row around it is shared code.
 *
 * One component, and a platform's choice of control inside it: the web's is
 * the browser's own checkbox (the contract's `Checkbox native`: role
 * `checkbox`, the accent colour, an `id` for a `Label htmlFor` beside it, and
 * an input a pointer lands on, which the app's end-to-end `check()` /
 * `uncheck()` need); React Native's is the platform `Switch`.
 */
import { Checkbox, Switch } from '@sudobility/ui/components';
import { IS_WEB } from './bar';

export interface CheckToggleProps {
  /** The accessible name. */
  label: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
  disabled?: boolean;
  /** Web: the input's id, for a `Label htmlFor` beside it. */
  id?: string;
  testID?: string;
}

export function CheckToggle({
  label,
  checked,
  onChange,
  disabled,
  id,
  testID,
}: CheckToggleProps) {
  if (IS_WEB)
    return (
      <Checkbox
        native
        className='size-4'
        aria-label={label}
        {...(id ? { id } : {})}
        {...(testID ? { testID } : {})}
        checked={checked}
        {...(disabled === undefined ? {} : { disabled })}
        onChange={onChange}
      />
    );
  return (
    <Switch
      checked={checked}
      onCheckedChange={onChange}
      aria-label={label}
      {...(disabled ? { disabled } : {})}
      {...(testID ? { testID } : {})}
    />
  );
}
