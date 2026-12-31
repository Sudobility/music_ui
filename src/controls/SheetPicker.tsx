/**
 * A picker over a long list, opened as a sheet from a trigger that shows the
 * chosen entry: an instrument, a kit. The contract's `SheetSelector`, with
 * the trigger's accessible name, which is what tells a kit picker from an
 * instrument picker.
 *
 * `size`: the web's dialog width; React Native ignores it.
 */
import type { ComponentType } from 'react';
import { SheetSelector } from '@sudobility/ui/components';

export interface SheetPickerOption {
  value: string;
  label: string;
  disabled?: boolean;
  /** A heading consecutive options sit under. */
  group?: string;
}

export interface SheetPickerProps {
  /** The sheet's heading. */
  title: string;
  /** The trigger's accessible name. */
  'aria-label': string;
  value: string;
  options: readonly SheetPickerOption[];
  /** Called with the chosen value; not called when the reader cancels. */
  onChange: (value: string) => void;
  disabled?: boolean;
  /** Extra classes on the trigger. */
  className?: string;
}

export const SheetPicker: ComponentType<SheetPickerProps> = ({
  title,
  value,
  options,
  onChange,
  disabled,
  className,
  'aria-label': ariaLabel,
}) => (
  <SheetSelector
    title={title}
    value={value}
    options={[...options]}
    {...(disabled === undefined ? {} : { disabled })}
    {...(className ? { className } : {})}
    onChange={onChange}
    aria-label={ariaLabel}
    size='large'
  />
);
