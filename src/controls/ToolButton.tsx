/**
 * A control on one of the editor's bars: a glyph (or a short text) that runs
 * an action, or a toggle that is on or off.
 *
 * What a bar button *is* differs per platform. On the web a ghost `Button` at
 * the bar's stated height under a `Tooltip`, its toggle state `aria-pressed`
 * (on the accent-filled title bar a bare button that inherits the bar's ink).
 * On React Native a minimum-touch-target pressable with the platform's own
 * pressed feedback (Android ripple, iOS dim), `onAccessibilityTap` for
 * macOS, and a spinner in the glyph's place while loading. The bare
 * pressable is the contract's `Pressable`, the spinner `InkSpinner`.
 */
import type { ReactNode } from 'react';
import { Button, Pressable, Tooltip, cn } from '@sudobility/ui/components';
import { useInk } from '../theme/ink';
import type { InkTone } from '../theme/ink';
import { IS_WEB } from './bar';
import { InkSpinner } from './InkSpinner';
import { MIN_TOUCH_TARGET } from './touch-target';

export interface ToolButtonProps {
  /**
   * The control's *name* ("Copy", not "Duplicate the selection"): the
   * accessible label, and the web tooltip when there is no `hint`.
   */
  label: string;
  /**
   * What pressing will do: the web tooltip, React Native's accessibility
   * hint.
   */
  hint?: string;
  /** Web tooltip side. A bar at the top of the window needs `bottom`. */
  tooltipPlacement?: 'top' | 'bottom';
  /** No tooltip on the web (the control already says what it is). */
  noTooltip?: boolean;
  onClick: () => void;
  disabled?: boolean;
  /**
   * For a toggle: whether it is on. Reported as `aria-pressed` / `selected`.
   * Left out, the control is an action.
   */
  pressed?: boolean;
  /**
   * React Native: fill the button with the accent while on (an on/off switch
   * for something on screen) rather than only tinting its glyph. The web's
   * toggles always fill.
   */
  fill?: boolean;
  /**
   * The button's work is under way: the glyph becomes a spinner, a second
   * press is refused and `busy` is reported.
   */
  loading?: boolean;
  /** The spinner's ink on React Native; `foreground` unless on a coloured bar. */
  loadingTone?: InkTone;
  /**
   * Web: draw the control with a border (the library's `outline` button), for
   * an action that writes to the score among toggles that do not. React
   * Native draws every bar control alike.
   */
  outlined?: boolean;
  /**
   * The bar the control sits on. `primary`: an accent-filled bar (the title
   * bar), whose controls take the bar's inverse ink and wash it on hover
   * rather than state a colour of their own. Left out: an ordinary bar.
   */
  surface?: 'primary';
  /**
   * For a control that opens a menu: whether it is open. Reported as
   * `aria-haspopup='menu'` + `aria-expanded` / `expanded`.
   */
  expanded?: boolean;
  /** `icon` (default): a square glyph control. `text`: sized by its content. */
  shape?: 'icon' | 'text';
  /** Extra classes on the control. */
  className?: string;
  testID?: string;
  /**
   * The glyph. A function is handed the ink the glyph should take: on React
   * Native the accent (or inverse, when `fill`) while on, else `foreground`;
   * on the web `undefined`, since the glyph inherits the button's colour.
   */
  children: ReactNode | ((tone: InkTone | undefined) => ReactNode);
}

/*
  Whole class strings, never a template with a hole in it: Tailwind extracts
  classes by scanning source text.
*/

/** Web: the height and ink of every control in an action bar. */
const WEB_ICON =
  'h-8 min-h-8 text-foreground w-8 shrink-0 inline-flex items-center justify-center p-0 text-sm leading-none';
const WEB_TEXT =
  'h-8 min-h-8 text-foreground inline-flex items-center gap-1 px-2 py-0 text-sm leading-none';
/** Web: a toggle is an on/off switch: accent fill and inverse ink while on. */
const WEB_TOGGLE =
  'aria-pressed:bg-primary aria-pressed:text-primary-foreground aria-pressed:hover:opacity-90';
/**
 * Web: a control on the accent-filled title bar. A bare button rather than a
 * library `Button`: every `Button` variant states a colour of its own
 * (`ghost` is a grey glyph on the accent), where these inherit the bar's
 * foreground and wash it on hover. `flex-row`: the contract's `Pressable`
 * lays its children out as a column, a button as a row.
 */
const WEB_ON_PRIMARY =
  'flex-row rounded-md text-inherit hover:bg-primary-foreground/10 disabled:cursor-not-allowed disabled:opacity-40';

const NATIVE_BASE = 'rounded-md items-center justify-center active:opacity-40';
const NATIVE_DISABLED = 'rounded-md items-center justify-center opacity-40';
/** Selection is a colour: the glyph takes the accent, the button keeps its shape. */
const NATIVE_SELECTED =
  'rounded-md items-center justify-center active:opacity-40';
/** An on/off switch for something on screen fills with the accent. */
const NATIVE_FILLED =
  'rounded-md items-center justify-center bg-primary active:opacity-40';
const NATIVE_TEXT_SHAPE = 'flex-row gap-1 px-2';

export function ToolButton({
  label,
  hint,
  tooltipPlacement,
  noTooltip = false,
  onClick,
  disabled = false,
  pressed,
  fill = false,
  loading = false,
  loadingTone,
  outlined = false,
  surface,
  expanded,
  shape = 'icon',
  className,
  testID,
  children,
}: ToolButtonProps) {
  const ink = useInk();
  // Waiting is refusing: a second press while the first is in flight is the
  // double submit the spinner exists to prevent.
  const inert = disabled || loading;

  if (!IS_WEB) {
    const selected = pressed === true;
    // On the accent-filled title bar everything is the bar's inverse ink.
    const base: InkTone = surface === 'primary' ? 'onPrimary' : 'foreground';
    const tone: InkTone = selected ? (fill ? 'onPrimary' : 'primary') : base;
    return (
      <Pressable
        aria-label={label}
        {...(hint ? { 'aria-description': hint } : {})}
        disabled={inert}
        aria-busy={loading}
        aria-pressed={selected}
        {...(expanded === undefined ? {} : { 'aria-expanded': expanded })}
        {...(testID ? { testID } : {})}
        onClick={() => onClick()}
        ripple
        // Its own dimming (`NATIVE_DISABLED`), and none while loading.
        dimDisabled={false}
        dynamicStyle={{
          minWidth: MIN_TOUCH_TARGET,
          minHeight: MIN_TOUCH_TARGET,
        }}
        // Drawn at full strength while loading: a spinner at 40% reads as a
        // control that is off.
        className={cn(
          disabled
            ? NATIVE_DISABLED
            : selected
              ? fill
                ? NATIVE_FILLED
                : NATIVE_SELECTED
              : NATIVE_BASE,
          shape === 'text' && NATIVE_TEXT_SHAPE,
          className
        )}
      >
        {loading ? (
          <InkSpinner color={ink[loadingTone ?? base]} />
        ) : typeof children === 'function' ? (
          children(tone)
        ) : (
          children
        )}
      </Pressable>
    );
  }

  const content =
    (loading ? (
      <InkSpinner color={ink.foreground} />
    ) : typeof children === 'function' ? (
      children(undefined)
    ) : (
      children
    )) ?? null;
  const press = (): void => {
    if (!loading) onClick();
  };
  const button =
    surface === 'primary' ? (
      <Pressable
        aria-label={label}
        disabled={inert}
        {...(loading ? { 'aria-busy': true } : {})}
        {...(pressed === undefined ? {} : { 'aria-pressed': pressed })}
        {...(expanded === undefined
          ? {}
          : { 'aria-haspopup': 'menu' as const, 'aria-expanded': expanded })}
        {...(testID ? { testID } : {})}
        onClick={press}
        // The bar's own disabled look (`WEB_ON_PRIMARY`).
        dimDisabled={false}
        className={cn(
          shape === 'icon' ? WEB_ICON : WEB_TEXT,
          WEB_ON_PRIMARY,
          className
        )}
      >
        {content}
      </Pressable>
    ) : (
      <Button
        type='button'
        variant={outlined ? 'outline' : 'ghost'}
        {...(shape === 'icon' && !outlined ? { size: 'icon' as const } : {})}
        aria-label={label}
        {...(pressed === undefined ? {} : { 'aria-pressed': pressed })}
        {...(loading ? { 'aria-busy': true } : {})}
        {...(expanded === undefined
          ? {}
          : { 'aria-haspopup': 'menu' as const, 'aria-expanded': expanded })}
        {...(testID ? { testID } : {})}
        disabled={inert}
        onClick={press}
        className={cn(
          shape === 'icon' ? WEB_ICON : WEB_TEXT,
          pressed !== undefined && WEB_TOGGLE,
          className
        )}
      >
        {content}
      </Button>
    );
  if (noTooltip) return button;
  return (
    <Tooltip
      content={hint ?? label}
      {...(tooltipPlacement ? { placement: tooltipPlacement } : {})}
    >
      {button}
    </Tooltip>
  );
}
