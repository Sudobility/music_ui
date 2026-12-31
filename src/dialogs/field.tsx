/**
 * What a field and the control beside it share: one stated height where the
 * controls are touch targets, and text taken as typed.
 */
import type { ReactNode } from 'react';
import { UI_PLATFORM } from '@sudobility/ui';
import { Box, Text } from '@sudobility/ui/components';
import { IS_WEB, Region } from '../controls';

/**
 * The platform's minimum touch target: 44pt on iOS and the desktops, 48dp on
 * Android. A web control states no minimum (a pointer needs none).
 */
export const MIN_TOUCH_TARGET = UI_PLATFORM === 'android' ? 48 : 44;

/**
 * Undoes the theme uppercasing and tracking a web `<input>`: what the reader
 * types (a nickname, a key's name, a syllable) is shown as typed. React
 * Native's fields have no such styling to undo.
 */
export const AS_TYPED_INPUT_CLASS = IS_WEB ? 'normal-case tracking-normal' : '';

/** A field inside a `FieldSlot`: fills the slot, no vertical padding of its own. */
export const SLOT_FIELD_CLASS = 'h-full py-0';
/** A button inside a `FieldSlot`. */
export const SLOT_BUTTON_CLASS = 'h-full';
/** A select beside a slotted field, which sizes itself: the same minimum. */
export const SLOT_SELECT_CLASS =
  UI_PLATFORM === 'android' ? 'min-h-[48px]' : 'min-h-[44px]';

/**
 * One slot of a row that puts a field beside a button: on React Native the
 * touch-target height, stated once, so the two are the same height whatever
 * each would size itself to. On the web the controls already share the bar's
 * height, so the slot only says whether it grows.
 */
export function FieldSlot({
  grow = false,
  children,
}: {
  grow?: boolean;
  children: ReactNode;
}) {
  if (IS_WEB)
    return <Box className={grow ? 'flex-1' : 'flex-none'}>{children}</Box>;
  return (
    <Region
      className={grow ? 'flex-1' : 'flex-none'}
      style={{ height: MIN_TOUCH_TARGET }}
    >
      {children}
    </Region>
  );
}

/**
 * Text the reader can select and copy: a new API key's secret, a coupon's
 * code. A long press raises the platform's own Copy.
 */
export function SelectableText({
  className,
  children,
}: {
  className?: string;
  children: ReactNode;
}) {
  return (
    <Text selectable {...(className ? { className } : {})}>
      {children}
    </Text>
  );
}
