/**
 * A bar control that offers several mutually exclusive answers: a compact
 * trigger, and a menu that spells the choices out in words.
 *
 * The two menus are different things, each from the contract. The web's is
 * the `Select` family: a popup anchored to a named trigger, which opens
 * upward from a bar at the bottom of the window. React Native's is the bar's
 * own `ToolButton` over a sheet of full-width rows (`FormModal`); with
 * `presentation='popup'`, a menu at the trigger (the contract's `ActionMenu`
 * anchored to it: a card against the trigger, or the operating system's own
 * menu where the app registered a `setMenuPresenter`, as the macOS apps do).
 *
 * A picker that **applies** rather than reflects passes no `value`. One that
 * reflects passes the current value and gets it marked.
 */
import { useEffect, useRef, useState, type ReactNode } from 'react';
import type { NotationIconName } from '@sudobility/music_types';
import {
  ActionMenu,
  Box,
  FormModal,
  Pressable,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Text,
  Tooltip,
  cn,
} from '@sudobility/ui/components';
import type { ElementHandle, ElementKeyEvent } from '@sudobility/ui/components';
import { useT } from '../host';
import { NotationIcon } from '../icons/NotationIcon';
import { IS_WEB } from './bar';
import { MIN_TOUCH_TARGET } from './touch-target';
import { ToolButton } from './ToolButton';

export interface MenuOption {
  value: string;
  label: string;
  /** Drawn beside the words, where the choice has a glyph of its own. */
  icon?: NotationIconName;
  disabled?: boolean;
}

export interface MenuSelectProps {
  /** The control's name: "Note duration", not "pick a length". */
  label: string;
  /** The web tooltip / React Native accessibility hint. */
  hint?: string;
  tooltipPlacement?: 'top' | 'bottom';
  options: readonly MenuOption[];
  /** Omitted by a picker that applies rather than holds a value. */
  value?: string;
  onChange: (value: string) => void;
  disabled?: boolean;
  /**
   * Web: which side of the trigger the menu opens on. The menu already opens
   * upward when there is no room below (a bottom bar), so this only states
   * the intent.
   */
  side?: 'top' | 'bottom';
  /** Extra classes on the trigger. */
  className?: string;
  testID?: string;
  /**
   * Called as the menu opens, for a menu whose choices are read then (the
   * audio outputs). React Native awaits it with the trigger busy, and opens
   * the menu on the options the next render passes; a rejection keeps it
   * closed and calls `onError`. The web calls it and opens at once.
   */
  onOpen?: () => void | Promise<void>;
  /**
   * React Native: `sheet` (default), full-width rows in a sheet; `popup`, a
   * menu anchored at the trigger (the operating system's own on macOS). The
   * web's menu is always a popup.
   */
  presentation?: 'sheet' | 'popup';
  /** The menu could not be read or shown. */
  onError?: () => void;
  /**
   * Drawn on the trigger. Left out, the trigger shows the current option's
   * label.
   */
  children?: ReactNode;
}

/** Web: a text control at the bar's height; the trigger's chevron at glyph size. */
const WEB_TRIGGER =
  'h-8 min-h-8 text-foreground inline-flex items-center gap-1 px-2 py-0 text-sm leading-none [&_svg]:size-[18px]';
/** The keys that open a closed select from its trigger. */
const OPEN_KEYS: ReadonlySet<string> = new Set([
  ' ',
  'Enter',
  'ArrowUp',
  'ArrowDown',
]);

export function MenuSelect({
  label,
  hint,
  tooltipPlacement,
  options,
  value,
  onChange,
  disabled = false,
  className,
  testID,
  onOpen,
  presentation = 'sheet',
  onError,
  children,
}: MenuSelectProps) {
  const t = useT();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  /** React Native: `onOpen` has resolved: show the menu on this render's options. */
  const [ready, setReady] = useState(false);
  /** React Native: the trigger's box, which a popup opens against. */
  const anchor = useRef<ElementHandle | null>(null);
  /*
    The menu opens in an effect, not straight after `onOpen`: what `onOpen`
    read reaches this component as new `options` on the next render, and the
    menu has to list those.
  */
  useEffect(() => {
    if (!ready) return;
    setReady(false);
    setOpen(true);
  }, [ready]);

  if (IS_WEB) {
    const opened = (): void => {
      void Promise.resolve()
        .then(onOpen)
        .catch(() => onError?.());
    };
    const trigger = (
      <SelectTrigger
        aria-label={label}
        disabled={disabled}
        {...(testID ? { testID } : {})}
        className={cn(
          WEB_TRIGGER,
          children === undefined && 'w-auto',
          className
        )}
      >
        {children ?? <SelectValue />}
      </SelectTrigger>
    );
    return (
      <Select value={value ?? ''} onValueChange={onChange}>
        <Tooltip
          content={hint ?? label}
          {...(tooltipPlacement ? { placement: tooltipPlacement } : {})}
        >
          {onOpen ? (
            /*
              The contract's `Select` does not say when it opens, so the
              presses that open it are heard on their way up from the
              trigger: a click (the pointer), and the keys that open a
              closed select. A disabled trigger sends neither.
            */
            <Box
              className='inline-flex flex-row'
              onClick={opened}
              onKeyDown={(event: ElementKeyEvent) => {
                if (OPEN_KEYS.has(event.key)) opened();
              }}
            >
              {trigger}
            </Box>
          ) : (
            trigger
          )}
        </Tooltip>
        <SelectContent>
          {options.map(option => (
            <SelectItem
              key={option.value}
              value={option.value}
              {...(option.disabled ? { disabled: true } : {})}
            >
              {option.icon ? (
                <Box as='span' className='flex flex-row items-center gap-2'>
                  <NotationIcon name={option.icon} />
                  {option.label}
                </Box>
              ) : (
                option.label
              )}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    );
  }

  const popup = presentation === 'popup';
  const choose = (chosen: string): void => {
    setOpen(false);
    onChange(chosen);
  };
  const begin = async (): Promise<void> => {
    if (busy) return;
    if (!onOpen) {
      setOpen(true);
      return;
    }
    setBusy(true);
    try {
      await onOpen();
      setReady(true);
    } catch {
      onError?.();
    } finally {
      setBusy(false);
    }
  };
  const current =
    value === undefined
      ? undefined
      : options.find(option => option.value === value);

  const trigger = (
    <ToolButton
      label={label}
      {...(hint ? { hint } : {})}
      {...(testID ? { testID } : {})}
      {...(className ? { className } : {})}
      {...(children === undefined ? { shape: 'text' as const } : {})}
      disabled={disabled}
      loading={busy}
      onClick={() => void begin()}
    >
      {children ?? (
        <Text className='text-foreground text-sm'>{current?.label ?? ''}</Text>
      )}
    </ToolButton>
  );

  if (popup) {
    return (
      <>
        <Box handle={anchor}>{trigger}</Box>
        <ActionMenu
          open={open}
          anchor={anchor}
          placement='above'
          align='end'
          title={label}
          items={options.map(option => ({
            label: option.label,
            disabled: option.disabled === true,
            selected: option.value === value,
            onClick: () => choose(option.value),
          }))}
          onClose={() => setOpen(false)}
          {...(onError ? { onPresenterError: onError } : {})}
        />
      </>
    );
  }

  return (
    <>
      {trigger}
      <FormModal
        open={open}
        title={label}
        onClose={() => setOpen(false)}
        /*
          No bottom bar: every row commits, so a Save would be a second way to
          do what tapping already did, and a Cancel would duplicate the × the
          shell already carries.
        */
        actions={[]}
        closeAriaLabel={t('common.closeDialog')}
      >
        <>
          {options.map(option => (
            <Pressable
              key={option.value}
              aria-label={option.label}
              aria-selected={value !== undefined && option.value === value}
              disabled={option.disabled === true}
              onClick={() => choose(option.value)}
              className='border-border flex flex-row items-center gap-3 border-b px-1 py-3'
              dynamicStyle={{
                minHeight: MIN_TOUCH_TARGET,
                ...(option.disabled ? { opacity: 0.4 } : {}),
              }}
            >
              {option.icon ? <NotationIcon name={option.icon} /> : null}
              <Text className='text-foreground flex-1 text-base'>
                {option.label}
              </Text>
              {value !== undefined && option.value === value ? (
                <Text className='text-primary text-base'>✓</Text>
              ) : null}
            </Pressable>
          ))}
          {/* A tail, so the last row is not flush against the sheet's edge. */}
          <Box className='h-2'>{null}</Box>
        </>
      </FormModal>
    </>
  );
}
