/**
 * A form's select: one answer out of a list, with an accessible name.
 *
 * On the web the contract's `Select` family: a named trigger, the options
 * under their group headings, a placeholder. With `native`, and on React
 * Native, the platform's own select (the contract's `NativeSelect`): the
 * browser's `<select>`, or React Native's `Select` over a flat list (which
 * draws no headings and takes the trigger's classes).
 */
import {
  NativeSelect,
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectTrigger,
  SelectValue,
} from '@sudobility/ui/components';
import { IS_WEB } from './bar';

export interface OptionItem {
  value: string;
  label: string;
  disabled?: boolean;
}

/** A heading with its options. React Native draws the options without it. */
export interface OptionGroup {
  /** Stable key; the label when left out. */
  key?: string;
  label: string;
  options: readonly OptionItem[];
}

export type OptionEntry = OptionItem | OptionGroup;

/**
 * The browser select's look when the caller states none: the contract's
 * default adds an ink of its own (`text-foreground`), where this one has
 * always inherited the form's.
 */
const WEB_NATIVE =
  'w-full rounded border border-border bg-background px-2 py-1';

export interface OptionSelectProps {
  /** The control's accessible name. */
  label: string;
  /**
   * The chosen value. `null` is "nothing chosen" (a mixed selection): the
   * `placeholder` is then shown as the value, on the web as a disabled
   * synthetic item so the trigger reads it and it cannot be picked.
   */
  value: string | null;
  onChange: (value: string) => void;
  options: readonly OptionEntry[];
  /** Shown while `value` matches no option. */
  placeholder?: string;
  disabled?: boolean;
  /** Extra classes on the trigger. */
  className?: string;
  /** Web: the browser's own `<select>` rather than the menu. */
  native?: boolean;
  testID?: string;
}

/** The synthetic item's value: an item cannot carry a symbol, or be empty. */
const PLACEHOLDER_VALUE = '__mixed__';

function isGroup(entry: OptionEntry): entry is OptionGroup {
  return 'options' in entry;
}

export function OptionSelect({
  label,
  value,
  onChange,
  options,
  placeholder,
  disabled = false,
  className,
  native = false,
  testID,
}: OptionSelectProps) {
  if (native || !IS_WEB) {
    return (
      <NativeSelect
        aria-label={label}
        value={value}
        onChange={onChange}
        options={options}
        {...(placeholder === undefined ? {} : { placeholder })}
        disabled={disabled}
        {...(className
          ? { className }
          : IS_WEB
            ? { className: WEB_NATIVE }
            : {})}
        {...(testID ? { testID } : {})}
      />
    );
  }
  const unchosen = value === null && placeholder !== undefined;
  const shown = unchosen ? PLACEHOLDER_VALUE : value;
  return (
    <Select
      {...(shown === null ? {} : { value: shown })}
      onValueChange={next => {
        if (next === PLACEHOLDER_VALUE) return;
        onChange(next);
      }}
      disabled={disabled}
    >
      <SelectTrigger
        aria-label={label}
        {...(testID ? { testID } : {})}
        {...(className ? { className } : {})}
      >
        <SelectValue
          {...(placeholder === undefined || unchosen ? {} : { placeholder })}
        />
      </SelectTrigger>
      <SelectContent>
        {unchosen && (
          <SelectItem value={PLACEHOLDER_VALUE} disabled>
            {placeholder}
          </SelectItem>
        )}
        {options.map(entry =>
          isGroup(entry) ? (
            <SelectGroup key={entry.key ?? entry.label}>
              <SelectLabel>{entry.label}</SelectLabel>
              {entry.options.map(option => (
                <SelectItem
                  key={option.value}
                  value={option.value}
                  {...(option.disabled ? { disabled: true } : {})}
                >
                  {option.label}
                </SelectItem>
              ))}
            </SelectGroup>
          ) : (
            <SelectItem
              key={entry.value}
              value={entry.value}
              {...(entry.disabled ? { disabled: true } : {})}
            >
              {entry.label}
            </SelectItem>
          )
        )}
      </SelectContent>
    </Select>
  );
}
