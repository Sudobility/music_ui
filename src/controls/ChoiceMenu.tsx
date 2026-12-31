/**
 * A button that opens a list and applies the entry chosen. It holds no value:
 * choosing runs `onChoose` and the button reads as before.
 *
 * The two platforms' own controls, from the contract: on the web an outline
 * button that drops a `menu` of `menuitem`s beneath itself; on React Native
 * the platform's picker (`Select`), whose resting row is the button's words,
 * so the control says "Presets" and choosing anything else applies it and
 * leaves the control as it was.
 */
import { useRef, useState } from 'react';
import {
  Box,
  Button,
  Pressable,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Text,
  useOutsidePress,
} from '@sudobility/ui/components';
import type { ElementHandle } from '@sudobility/ui/components';
import { IS_WEB } from './bar';

export interface ChoiceMenuOption {
  value: string;
  label: string;
}

export interface ChoiceMenuProps {
  /** The control's accessible name ("Preset instructions"). */
  label: string;
  /** What the button says ("Presets"). */
  text: string;
  options: readonly ChoiceMenuOption[];
  onChoose: (value: string) => void;
  disabled?: boolean;
  /**
   * Web: which edge of the button the dropped menu lines up with. `'end'` is
   * for a button at the right edge of its container, whose menu would
   * otherwise overhang it. Default `'start'`.
   */
  align?: 'start' | 'end';
  /** Web: a wider, taller menu, for entries that are whole sentences. */
  wide?: boolean;
  /** Web: a press anywhere outside the button and its menu closes the menu. */
  dismissOnOutsidePress?: boolean;
}

/** The dropped menu (web), whole per placement: Tailwind reads source text. */
const MENU_CLASS =
  'bg-card border-border absolute z-10 mt-1 flex max-h-56 w-64 flex-col overflow-y-auto rounded-md border py-1 shadow-lg';
const MENU_END_CLASS =
  'bg-card border-border absolute right-0 top-full z-10 mt-1 flex max-h-56 w-64 flex-col overflow-y-auto rounded-md border py-1 shadow-lg';
const MENU_WIDE_CLASS =
  'bg-card border-border absolute z-10 mt-1 flex max-h-72 w-80 flex-col overflow-y-auto rounded-md border py-1 shadow-lg';
const MENU_END_WIDE_CLASS =
  'bg-card border-border absolute right-0 top-full z-10 mt-1 flex max-h-72 w-80 flex-col overflow-y-auto rounded-md border py-1 shadow-lg';

/** The resting row's value: no option of a caller's is the empty string's twin. */
const RESTING = '__choice-menu-resting__';

export function ChoiceMenu({
  label,
  text,
  options,
  onChoose,
  disabled,
  align = 'start',
  wide = false,
  dismissOnOutsidePress = false,
}: ChoiceMenuProps) {
  const [open, setOpen] = useState(false);
  /*
    A press outside closes the menu (web; the hook does nothing on React
    Native, whose picker dismisses itself). "Inside" is the box that holds
    the button and the menu.
  */
  const inside = useRef<ElementHandle | null>(null);
  useOutsidePress(inside, () => setOpen(false), {
    enabled: IS_WEB && dismissOnOutsidePress && open,
  });
  if (!IS_WEB) {
    return (
      <Select
        value={RESTING}
        {...(disabled ? { disabled } : {})}
        onValueChange={value => {
          if (value !== RESTING) onChoose(value);
        }}
      >
        <SelectTrigger aria-label={label}>
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value={RESTING}>{text}</SelectItem>
          {options.map(option => (
            <SelectItem key={option.value} value={option.value}>
              {option.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    );
  }
  return (
    <Box className='relative' handle={inside}>
      <Button
        type='button'
        variant='outline'
        aria-label={label}
        aria-haspopup='menu'
        aria-expanded={open}
        {...(disabled ? { disabled } : {})}
        onClick={() => setOpen(v => !v)}
        className='px-3 py-1.5 text-sm'
      >
        {text}
      </Button>
      {open && (
        <Box
          role='menu'
          className={
            align === 'end'
              ? wide
                ? MENU_END_WIDE_CLASS
                : MENU_END_CLASS
              : wide
                ? MENU_WIDE_CLASS
                : MENU_CLASS
          }
        >
          {options.map(option => (
            <Pressable
              key={option.value}
              role='menuitem'
              onClick={() => {
                onChoose(option.value);
                setOpen(false);
              }}
              className='hover:bg-accent hover:text-accent-foreground flex min-h-[44px] w-full flex-row items-center justify-start rounded-md px-3 py-1.5 text-left text-sm font-medium'
            >
              <Text
                as='span'
                size='sm'
                weight='medium'
                className='text-inherit'
              >
                {option.label}
              </Text>
            </Pressable>
          ))}
        </Box>
      )}
    </Box>
  );
}
