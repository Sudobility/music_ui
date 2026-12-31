/**
 * The rows the snapshot dialogs are made of: a labelled field, and a tick
 * with its words. One of each; the platforms differ only in where the tick
 * sits (a checkbox before its words on the web, a switch after them on React
 * Native) and in the size of a hint.
 */
import { useId, type ReactNode } from 'react';
import { Box, Label, Text } from '@sudobility/ui/components';
import { IS_WEB } from '../controls';
import { CheckToggle } from '../controls/CheckToggle';

/** Undoes the theme uppercasing the web's `<input>`: a name is as typed. */
export const AS_TYPED_INPUT_CLASS = IS_WEB
  ? 'normal-case tracking-normal'
  : undefined;

export function Field({
  label,
  hint,
  htmlFor,
  children,
}: {
  label: string;
  hint?: string;
  /** Web: the field's id, so pressing the label focuses it. */
  htmlFor?: string;
  children: ReactNode;
}) {
  return (
    <Box className='flex flex-col gap-1'>
      {IS_WEB && htmlFor ? (
        <Label
          htmlFor={htmlFor}
          className='text-muted-foreground text-sm font-normal'
        >
          {label}
        </Label>
      ) : (
        <Text as='span' className='text-muted-foreground text-sm'>
          {label}
        </Text>
      )}
      {children}
      {hint ? (
        <Text
          as='span'
          className={
            IS_WEB
              ? 'text-muted-foreground text-xs'
              : 'text-muted-foreground text-sm'
          }
        >
          {hint}
        </Text>
      ) : null}
    </Box>
  );
}

export function Toggle({
  label,
  hint,
  checked,
  onChange,
}: {
  /** The tick's accessible name; on React Native also its visible title. */
  label: string;
  /** The words beside the tick: on the web the only ones shown. */
  hint?: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
}) {
  const id = useId();
  if (IS_WEB) {
    return (
      <Box className='flex flex-row items-center gap-2'>
        <CheckToggle
          id={id}
          label={label}
          checked={checked}
          onChange={onChange}
        />
        {/* A label, so pressing the words ticks the box. */}
        <Label htmlFor={id} className='text-muted-foreground text-sm'>
          {hint ?? label}
        </Label>
      </Box>
    );
  }
  return (
    <Box className='flex flex-row items-center justify-between gap-3'>
      <Box className='flex flex-1 flex-col'>
        <Text className='text-foreground text-base'>{label}</Text>
        {hint ? (
          <Text className='text-muted-foreground text-sm'>{hint}</Text>
        ) : null}
      </Box>
      <CheckToggle label={label} checked={checked} onChange={onChange} />
    </Box>
  );
}
