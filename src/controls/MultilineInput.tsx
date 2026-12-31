/**
 * A prompt field of several rows, with an accessible name.
 *
 * Web: the contract `TextArea` (`rows`, named on the field itself). React
 * Native: the contract `Input` made multi-line, which is the field the apps
 * have always had there (the library `TextArea` is a differently styled
 * box), with the contract's `multiline` / `numberOfLines`.
 */
import type { ComponentType } from 'react';
import { Input, TextArea } from '@sudobility/ui/components';
import { IS_WEB } from './bar';

export interface MultilineInputProps {
  /** The field's accessible name. */
  label: string;
  value: string;
  onChange: (value: string) => void;
  /** Visible rows. Default 3. */
  rows?: number;
  placeholder?: string;
  disabled?: boolean;
  testID?: string;
}

export const MultilineInput: ComponentType<MultilineInputProps> = ({
  label,
  value,
  onChange,
  rows = 3,
  placeholder,
  disabled,
  testID,
}) =>
  IS_WEB ? (
    <TextArea
      rows={rows}
      value={value}
      onChange={(next: string) => onChange(next)}
      {...(placeholder === undefined ? {} : { placeholder })}
      {...(disabled ? { disabled } : {})}
      aria-label={label}
      {...(testID ? { testID } : {})}
    />
  ) : (
    <Input
      value={value}
      onChange={event => onChange(event.target.value)}
      multiline
      numberOfLines={rows}
      {...(placeholder === undefined ? {} : { placeholder })}
      // Not to be edited: React Native's `editable={false}`.
      {...(disabled ? { disabled: true } : {})}
      {...(testID ? { testID } : {})}
      aria-label={label}
    />
  );
