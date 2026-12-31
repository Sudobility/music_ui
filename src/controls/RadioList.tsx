/**
 * A short, labelled list of mutually exclusive answers, one per line.
 *
 * The contract's `RadioGroup`. On the web its `options` form under a
 * `<fieldset>` legend (native radio inputs, arrow keys and all); on React
 * Native its compound form, a row per answer drawn here (a ring that fills
 * when chosen), each a `radio` that answers an assistive press on macOS.
 */
import { Box, Radio, RadioGroup, Text } from '@sudobility/ui/components';
import { IS_WEB } from './bar';

export interface RadioListOption<T extends string = string> {
  value: T;
  label: string;
}

export interface RadioListProps {
  /** What is being chosen; drawn above the answers. */
  label: string;
  /** The web radio group's `name`. */
  name: string;
  options: readonly RadioListOption[];
  value: string;
  onChange: (value: string) => void;
}

export function RadioList({
  label,
  name,
  options,
  value,
  onChange,
}: RadioListProps) {
  if (!IS_WEB) {
    return (
      <RadioGroup
        label={label}
        hideLabel
        value={value}
        onChange={onChange}
        className='flex flex-col gap-2'
      >
        <Text className='text-muted-foreground text-sm'>{label}</Text>
        {options.map(option => (
          <Radio
            key={option.value}
            value={option.value}
            label={option.label}
            className='flex flex-row items-center gap-2'
          >
            <Box
              className={
                value === option.value
                  ? 'border-primary h-4 w-4 rounded-full border-4'
                  : 'border-muted-foreground h-4 w-4 rounded-full border'
              }
            >
              {null}
            </Box>
            <Text className='text-foreground'>{option.label}</Text>
          </Radio>
        ))}
      </RadioGroup>
    );
  }
  return (
    <Box as='fieldset' className='flex flex-col gap-2'>
      <Text as='legend' size='xs' color='muted'>
        {label}
      </Text>
      <RadioGroup
        name={name}
        size='sm'
        value={value}
        onChange={onChange}
        options={options.map(option => ({
          value: option.value,
          label: option.label,
        }))}
      />
    </Box>
  );
}
