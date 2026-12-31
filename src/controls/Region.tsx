/**
 * A container with an accessibility role and name, a test id, numeric layout
 * the classes cannot state (a measured width, a touch-target minimum), and
 * its own measured size.
 *
 * One component on the contract's `Box` (`role`, `aria-*`, `testID`, `data`,
 * `dynamicStyle`, `onResize`, `aria-value*`). One thing differs per
 * platform: which roles a platform announces (below). A region with a value
 * is a `progressbar` on both.
 */
import type { ReactNode } from 'react';
import { UI_PLATFORM } from '@sudobility/ui';
import { Box } from '@sudobility/ui/components';

export type RegionRole =
  | 'toolbar'
  | 'group'
  | 'region'
  | 'status'
  | 'alert'
  | 'progressbar'
  | 'img'
  | 'list'
  | 'listitem'
  | 'tablist'
  | 'separator'
  | 'rowheader'
  /** An ARIA table laid out by CSS `table` classes (web); no role on React Native. */
  | 'table'
  | 'rowgroup'
  | 'row'
  | 'columnheader'
  | 'cell'
  /** React Native's `summary` (a status row that sums up what is on screen); no role on the web. */
  | 'summary'
  | 'none';

/** Layout only, in points / CSS pixels (a percentage as a string). */
export interface RegionStyle {
  width?: number | string;
  height?: number | string;
  minWidth?: number;
  minHeight?: number;
  maxWidth?: number;
  maxHeight?: number;
  left?: number;
  top?: number;
  right?: number;
  bottom?: number;
  opacity?: number;
  flexGrow?: number;
  flexShrink?: number;
  flexBasis?: number;
}

export interface RegionSize {
  width: number;
  height: number;
}

export interface RegionProps {
  role?: RegionRole;
  'aria-label'?: string;
  /** Hides the subtree from assistive technology (a drawn decoration). */
  'aria-hidden'?: boolean;
  /** `aria-live` on the web, the live region on React Native. */
  'aria-live'?: 'polite' | 'assertive';
  /**
   * A `progressbar`'s value and range; left out, it is indeterminate. A
   * region with a value is not measured (`onSize`).
   */
  'aria-valuenow'?: number;
  'aria-valuemin'?: number;
  'aria-valuemax'?: number;
  className?: string;
  style?: RegionStyle;
  /** `data-testid` on the web, `testID` on React Native. */
  testID?: string;
  /**
   * Web: `data-<name>` attributes, for a test or an e2e probe to read a
   * state that is otherwise only drawn. Ignored on React Native.
   */
  data?: Readonly<Record<string, string>>;
  /** Called with the region's size when it is laid out and when it changes. */
  onSize?: (size: RegionSize) => void;
  children?: ReactNode;
}

/**
 * The roles React Native announces. The table roles, `group`, `region`,
 * `listitem` and `separator` are structure the web reads from the DOM and a
 * native screen reader does not need said.
 */
const NATIVE_ROLES: ReadonlySet<RegionRole> = new Set<RegionRole>([
  'toolbar',
  'status',
  'alert',
  'progressbar',
  'img',
  'list',
  'tablist',
  'summary',
]);

/** The role this platform is told: the web has no `summary`, neither says `none`. */
function platformRole(role: RegionRole | undefined): RegionRole | undefined {
  if (role === undefined || role === 'none') return undefined;
  if (UI_PLATFORM === 'web') return role === 'summary' ? undefined : role;
  return NATIVE_ROLES.has(role) ? role : undefined;
}

export function Region({
  role,
  className,
  style,
  testID,
  onSize,
  data,
  children,
  'aria-label': ariaLabel,
  'aria-hidden': ariaHidden,
  'aria-live': ariaLive,
  'aria-valuenow': valueNow,
  'aria-valuemin': valueMin,
  'aria-valuemax': valueMax,
}: RegionProps) {
  if (valueNow !== undefined) {
    return (
      <Box
        role='progressbar'
        {...(ariaLabel === undefined ? {} : { 'aria-label': ariaLabel })}
        {...(ariaLive ? { 'aria-live': ariaLive } : {})}
        aria-valuenow={valueNow}
        {...(valueMin === undefined ? {} : { 'aria-valuemin': valueMin })}
        {...(valueMax === undefined ? {} : { 'aria-valuemax': valueMax })}
        {...(className ? { className } : {})}
        {...(style ? { dynamicStyle: style } : {})}
        {...(testID ? { testID } : {})}
        {...(data ? { data } : {})}
      >
        {children}
      </Box>
    );
  }
  const announced = platformRole(role);
  return (
    <Box
      {...(announced ? { role: announced } : {})}
      {...(ariaLabel === undefined ? {} : { 'aria-label': ariaLabel })}
      {...(ariaHidden ? { 'aria-hidden': true } : {})}
      {...(ariaLive ? { 'aria-live': ariaLive } : {})}
      {...(testID ? { testID } : {})}
      {...(data ? { data } : {})}
      {...(style ? { dynamicStyle: style } : {})}
      {...(onSize ? { onResize: onSize } : {})}
      {...(className ? { className } : {})}
    >
      {children}
    </Box>
  );
}
