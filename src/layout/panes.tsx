/**
 * The layout rules of the screens around the editor: a master/detail's
 * panes (Projects, Docs, Settings) and the screens with no list beside them
 * (Community, Resources).
 *
 * These are the sizes and frames only. The navigation that fills them (the
 * stacks, the bars, which screen is where) is each app's: a browser's router
 * on the web, React Navigation on React Native. The numbers are the web's
 * (`detailMaxWidth`, `detailPadding`, the page column), so a pane is the
 * same reading column in both.
 *
 * Safe-area insets arrive as numbers: the library imports no safe-area
 * package, and each host knows which edges its container already cleared.
 */
import { createContext, useContext } from 'react';
import type { ReactNode } from 'react';
import { UI_PLATFORM } from '@sudobility/ui';
import { Box, Pressable, Text } from '@sudobility/ui/components';
import { useT } from '../host';
import { ToneIcon } from '../icons/ToneIcon';
import { useFormFactor } from './formFactor';

/**
 * The widest a detail panel's content is drawn, in points. Narrower than
 * this the content is as wide as its panel; wider, it stops here and is
 * centred in what is left over.
 */
export const DETAIL_MAX_WIDTH = 1024;

/**
 * The detail's inset on every side, in points (`px-6 pt-6 pb-6`). Inside
 * whatever scrolls, so the content scrolls the whole height of the panel and
 * the inset goes with it.
 */
export const DETAIL_PADDING = 24;

/**
 * The widest a screen with no list beside it is drawn, in points: the page
 * column, `max-w-7xl`. The screen itself still runs the width of the window,
 * so what scrolls it keeps its scroll bar at the window's edge; it is the
 * content that stops growing and is centred past this.
 */
export const SCREEN_MAX_WIDTH = 1280;

/** What holds a screen's content to `SCREEN_MAX_WIDTH`, centred. */
export const SCREEN_WIDTH_STYLE = {
  width: '100%',
  maxWidth: SCREEN_MAX_WIDTH,
  alignSelf: 'center',
} as const;

/** A screen's own padding when it is not a pane, in points. */
export const SCREEN_PADDING = 16;

/** The primary (list) panel's width, in points. */
export const PRIMARY_PANEL_WIDTH = 320;

/**
 * The same, on a phone. A phone in landscape is some 750 points across once
 * its cutout is cleared, and a 320-point list took over two fifths of that
 * to show names a line long; this leaves the detail the rest.
 */
export const PHONE_PRIMARY_PANEL_WIDTH = 240;

/**
 * The narrowest a detail is drawn beside the list, in points: two columns
 * wherever the list and this fit, one below. So an iPad, an unfolded
 * foldable and a large phone in landscape split, and only a narrow phone or
 * a folded cover screen drills in.
 */
export const DETAIL_MIN_WIDTH = 280;

/**
 * How wide the list is here. By the device, not the window: a phone is a
 * phone however it is held.
 */
export function usePrimaryPanelWidth(): number {
  return useFormFactor() === 'phone'
    ? PHONE_PRIMARY_PANEL_WIDTH
    : PRIMARY_PANEL_WIDTH;
}

/** A route's identity, by name and params. */
export function routeKey(
  route: { name: string; params?: object | undefined } | null | undefined
): string {
  return route ? JSON.stringify([route.name, route.params ?? null]) : '';
}

/**
 * What being a pane means, split into its two parts.
 *
 * - `embedded`: this is a pane, not a screen of its own, so a body-drawn
 *   back control stands down (the panel's bar carries the way back).
 * - `sidesHandled`: the split view has already cleared the left / right safe
 *   area for this pane, so the content must *not* clear them again. True for
 *   a pane shown **beside** another, false when the split view is collapsed
 *   and the pane is drawn full-width: then it meets the screen's own edges
 *   and clears the notch itself, exactly as a standalone screen does. A
 *   standalone screen (no provider) is neither.
 */
type EmbeddedState = { embedded: boolean; sidesHandled: boolean };

const EmbeddedContext = createContext<EmbeddedState>({
  embedded: false,
  sidesHandled: false,
});

/**
 * Marks what is inside it as a pane of another screen, not a screen of its
 * own: a screen that can also be pushed draws no back control as a pane.
 */
export function EmbeddedScreen({
  children,
  sidesHandled = true,
}: {
  children: ReactNode;
  /** False when the pane is drawn full-width (a collapsed split view). */
  sidesHandled?: boolean;
}) {
  return (
    <EmbeddedContext.Provider value={{ embedded: true, sidesHandled }}>
      {children}
    </EmbeddedContext.Provider>
  );
}

export function useEmbedded(): boolean {
  return useContext(EmbeddedContext).embedded;
}

/**
 * Whether the split view has already cleared this content's side safe
 * areas. A screen clears its own sides when this is false.
 */
export function useSidesHandled(): boolean {
  return useContext(EmbeddedContext).sidesHandled;
}

/**
 * The inset a screen gives its content: the detail's own as a pane of a
 * split view, and what the screen would use as a screen otherwise.
 */
export function useContentPadding(asScreen: number): number {
  return useEmbedded() ? DETAIL_PADDING : asScreen;
}

/**
 * The padding of a **vertically scrolling** detail surface, as numbers for
 * the scroller's content.
 *
 * The vertical axis scrolls, so its ends are cleared by the scroller's own
 * inset behaviour (the host's) and get only the content's padding. The
 * horizontal axis does not, so the sides are padded by the safe area, but
 * only where the split view has not already cleared them (`sidesHandled`)
 * and the host's rule says the edge is cleared at all.
 */
export function useDetailScrollPadding(options: {
  /** The window's side insets. */
  insets: { left: number; right: number };
  /** Which sides the host's rule clears. */
  edges: { left: boolean; right: boolean };
  /** The space between the content's children. Default: the padding. */
  gap?: number;
  /** A screen's own padding when it is not a pane. Default 16. */
  padding?: number;
}): {
  gap: number;
  paddingTop: number;
  paddingBottom: number;
  paddingLeft: number;
  paddingRight: number;
} {
  const sidesHandled = useSidesHandled();
  const pad = useContentPadding(options.padding ?? SCREEN_PADDING);
  const { insets, edges } = options;
  return {
    gap: options.gap ?? pad,
    paddingTop: pad,
    paddingBottom: pad,
    paddingLeft: pad + (!sidesHandled && edges.left ? insets.left : 0),
    paddingRight: pad + (!sidesHandled && edges.right ? insets.right : 0),
  };
}

/**
 * Content held clear of the side insets it is told to clear, by spacers of
 * exactly their size; it fills what is left.
 */
export function SideClearance({
  left,
  right,
  className = 'flex flex-1 flex-row',
  children,
}: {
  left: number;
  right: number;
  /** The row's own classes (its background); a filling row by default. */
  className?: string;
  children: ReactNode;
}) {
  return (
    <Box className={className}>
      {left > 0 ? <Box dynamicStyle={{ width: left }}>{null}</Box> : null}
      <Box className='flex min-h-0 min-w-0 flex-1 flex-col'>{children}</Box>
      {right > 0 ? <Box dynamicStyle={{ width: right }}>{null}</Box> : null}
    </Box>
  );
}

/**
 * A detail pane's frame: painted the background, clear of the side insets
 * the split view hands it (the edge it shares with the divider is zero, so
 * this clears the notch on the outer side only and, drilled in full-width,
 * on both), marked as a pane, and optionally capped to `DETAIL_MAX_WIDTH`,
 * centred, as a reading column is.
 */
export function DetailPane({
  capped = false,
  left = 0,
  right = 0,
  children,
}: {
  capped?: boolean;
  left?: number;
  right?: number;
  children: ReactNode;
}) {
  return (
    <SideClearance
      left={left}
      right={right}
      className='bg-background flex min-h-0 flex-1 flex-row'
    >
      <EmbeddedScreen>
        {capped ? (
          <Box className='flex flex-1 flex-col items-center'>
            <Box
              className='flex w-full flex-1 flex-col'
              dynamicStyle={{ maxWidth: DETAIL_MAX_WIDTH }}
            >
              {children}
            </Box>
          </Box>
        ) : (
          children
        )}
      </EmbeddedScreen>
    </SideClearance>
  );
}

/*
  The back control is a bare run of text, so its drawn size is the text's.
  The touch target is brought to the platform's minimum around it without
  moving anything: padding out, the same margin back in.
*/
const BACK_CLASS =
  '-m-2 flex flex-row items-center gap-1 self-start py-4 pl-2 pr-5';

/**
 * The way back out of a pushed screen, drawn in the screen's body, for the
 * platform where nothing else offers one: **macOS**, whose native stack
 * draws no header and has no swipe-back, so a pushed screen was a one-way
 * trip. Everywhere else the navigator's own bar (or the browser's Back)
 * carries it and this draws nothing.
 *
 * A pane of another screen leaves the way back to the screen that holds it.
 * `canGoBack` is the host navigator's answer: a screen shown as a root
 * would otherwise offer a back that does nothing.
 */
export function ScreenBackBar({
  canGoBack,
  onBack,
}: {
  canGoBack: boolean;
  onBack: () => void;
}) {
  const t = useT();
  const embedded = useEmbedded();
  if (UI_PLATFORM !== 'macos' || embedded || !canGoBack) return null;
  return (
    <Box className='flex flex-row'>
      <Pressable
        aria-label={t('nav.back')}
        onClick={onBack}
        className={BACK_CLASS}
      >
        <ToneIcon name='chevronLeft' size={18} tone='primary' />
        <Text className='text-primary text-base'>{t('nav.back')}</Text>
      </Pressable>
    </Box>
  );
}
