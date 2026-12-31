/**
 * The editor's layout: one arrangement for the web app and the React Native
 * apps (`music_app`, `music_app_rn`, `music_player_app_rn`).
 *
 * Top to bottom, the same order everywhere, so somebody who knows where the
 * transport is on one does not look for it on another:
 *
 *     app bar            (`appBar`; left out where a menu bar or the
 *                         navigator's header carries its buttons)
 *     tabs               (`tabs`: a host's open-document strip)
 *     toolbar            (`renderToolbar`: a host whose editing bar is a
 *                         full-width row rather than part of the score view)
 *     score | inspector  (`renderScore`, or the Spatial stage; the inspector
 *                         is a right-hand column wherever it is shown)
 *     below the score    (`belowScore`: the lyric entry bar)
 *     status strip       (`statusStrip`: a job owns the score)
 *     transport
 *     piano keyboard     (the one row whose height changes, so it is last
 *                         of the bars: opening it never moves the transport)
 *     status bar
 *     `children`         (sheets, dialogs, toasts: mounted inside the layout)
 *
 * What the layout owns: the arrangement and its sizing rules (the keyboard
 * takes half of the room it shares with the score, up to its maximum; the
 * inspector's width), the inspector's open state and its default, the
 * Spatial stage in the score's place, the trade between the inspector and
 * the canvas track gutter on a touch device, the bars and their menus, and
 * the safe area.
 *
 * What arrives as props, because the library cannot reach it: the store, the
 * playback drive, the score view (a slot), the host's sheets and dialogs,
 * the safe-area insets and which edges to clear (numbers and flags: the
 * library imports no safe-area package), how far a navigator's header
 * overlaps the editor, and the keyboard-collapsed preference where it is not
 * the store's.
 *
 * **Platform differences**, each a branch here rather than a second layout:
 *
 * - The web page is bounded to the viewport (`h-screen`) and has no insets;
 *   React Native fills its screen and clears the insets it is told to, each
 *   row painting to the screen's edges while its content clears the cutouts.
 * - The web inspector is 280 CSS pixels and scrolls in its column; React
 *   Native's is 320 points (`INSPECTOR_COLUMN_WIDTH`), opens by default only
 *   where the score still reads beside it, and trades places with the full
 *   track gutter except on macOS (`trackInfoShown`).
 * - The web keyboard panel is unmounted while collapsed; React Native's is
 *   told (`collapsed`) and draws nothing.
 * - The web status bar's issues are a count badge over an anchored panel
 *   (`IssuesPopover`); React Native's a line of text over a sheet.
 * - React Native draws nothing until there is a score; the web shell stays.
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { UI_PLATFORM } from '@sudobility/ui';
import { Box } from '@sudobility/ui/components';
import type { ElementSize } from '@sudobility/ui/components';
import {
  KEYBOARD_MAX_HEIGHT,
  keyboardPanelHeight,
} from '@sudobility/music_drawing';
import type { EditingStoreApi } from '@sudobility/music_editing';
import type {
  LibraryCopy,
  MidiInput,
  TrackInfoMode,
} from '@sudobility/music_types';
import { IS_WEB } from '../controls';
import { InspectorPanel, inspectorOpensByDefault } from '../inspector';
import type { InspectorPanelProps } from '../inspector';
import { PianoKeyboardView } from '../keyboard';
import { SpatialSection, TransportBar } from '../transport';
import type { TransportBinding, TransportController } from '../transport';
import { AppBar } from './AppBar';
import type { AppBarProps } from './AppBar';
import { BarMenuScope } from './bar-menu';
import { IssuesPopover } from './IssuesPopover';
import { StatusBar } from './StatusBar';
import type { StatusBarProps } from './StatusBar';

/**
 * The document's store: the web's app-wide store or a React Native
 * document's. Each region reads its own part of it.
 */
export type AppLayoutStore = EditingStoreApi<any> & {
  getInitialState: () => any;
};

/** The window's safe-area insets, in points. */
export type AppLayoutInsets = {
  top: number;
  right: number;
  bottom: number;
  left: number;
};

/** Which edges the layout clears: the host's one rule, already decided. */
export type AppLayoutSafeEdges = {
  top: boolean;
  right: boolean;
  bottom: boolean;
  left: boolean;
};

/** What the layout hands the score view and a host's toolbar row. */
export type AppLayoutScoreSlot = {
  store: AppLayoutStore;
  /** A job owns the score: no edit, no caret, no menu. */
  readOnly: boolean;
  /** Whether the inspector column is on screen, and how to toggle it. */
  inspectorOpen: boolean;
  onToggleInspector: () => void;
  /**
   * Reports the height of the score's own viewport (its box less a toolbar
   * of its own), which the keyboard's height is derived from. A view that
   * does not report is measured by its box.
   */
  onViewportHeight: (height: number) => void;
  /**
   * How much of the track gutter to draw: the host's `trackInfo` after the
   * trade with the inspector. Absent where the host passed none (the score
   * view reads the reader's preference itself).
   */
  trackInfo?: TrackInfoMode;
  /**
   * The right safe-area inset the score clears itself (as padding, or as a
   * scroll inset): the window's while no inspector stands between the score
   * and the edge, else 0.
   */
  rightInset: number;
};

/**
 * How much of the track-info gutter the score draws, from what the reader
 * chose and what else is on screen.
 *
 * On a touch device the inspector and the full gutter never share the
 * screen: the canvas reserves 220 points at the left of every system, and
 * beside a 320-point inspector that left a landscape phone one bar per
 * system. So they trade: inspector shown, no gutter; inspector hidden,
 * gutter. Narrowed to the instrument icon (40 points) the gutter stays: it
 * was the full column's width the trade was decided against. What the gutter
 * says is what the inspector's Track tab says, so nothing is lost while it
 * is off.
 *
 * **macOS keeps both**, which is why this is a platform question and not a
 * width one: the desktop window has room for a gutter, a panel and a
 * readable system, and a width threshold would quietly re-enable the gutter
 * on an 11" iPad, the device this was decided against.
 */
export function trackInfoShown(
  chosen: TrackInfoMode,
  inspectorVisible: boolean,
  trades: boolean = TRADES_GUTTER_FOR_INSPECTOR
): TrackInfoMode {
  return chosen === 'full' && trades && inspectorVisible ? 'hidden' : chosen;
}

/** Whether this platform trades the full gutter for the inspector. */
export const TRADES_GUTTER_FOR_INSPECTOR =
  UI_PLATFORM !== 'macos' && UI_PLATFORM !== 'web';

/** The web inspector column's width, in CSS pixels. */
const WEB_INSPECTOR_WIDTH = 280;

const NO_INSETS: AppLayoutInsets = { top: 0, right: 0, bottom: 0, left: 0 };
/** With no rule from the host, every inset it reports is cleared. */
const ALL_EDGES: AppLayoutSafeEdges = {
  top: true,
  right: true,
  bottom: true,
  left: true,
};

export type AppLayoutProps = {
  /** The document's store. */
  store: AppLayoutStore;
  /** The host's localized library copy, for the status bar. */
  libraryCopy: LibraryCopy;
  /**
   * How playback is driven: the web's controller (operations plus a
   * `PlaybackBus`), or a document's binding (`usePlayerBinding`). Exactly
   * one.
   */
  controller?: TransportController;
  transport?: TransportBinding;

  // ---- regions ----------------------------------------------------------
  /**
   * The app bar. `null` (or left out) draws none: where a menu bar or the
   * navigator's header carries its buttons instead.
   */
  appBar?: Omit<AppBarProps, 'store'> | null;
  /** A row under the app bar: the host's open-document tabs. */
  tabs?: ReactNode;
  /**
   * The editing toolbar as a full-width row above the score and the
   * inspector, for a host whose score view has none of its own.
   */
  renderToolbar?: (slot: AppLayoutScoreSlot) => ReactNode;
  /** The score view. */
  renderScore: (slot: AppLayoutScoreSlot) => ReactNode;
  /**
   * The inspector's own props (Replace, Generate Again, the project's
   * origin). `null` leaves the inspector out altogether.
   */
  inspector?: Omit<InspectorPanelProps, 'store'> | null;
  /** A row between the score and the bars: the lyric entry bar. */
  belowScore?: ReactNode;
  /**
   * The row that says a job owns the score. Between the score and the
   * transport rather than over the notation: the job's notes stream into
   * the score, which is what the reader opened it to watch.
   */
  statusStrip?: ReactNode;
  /** `false` leaves the piano keyboard, and its toggle, out. */
  keyboard?: boolean;
  /** `false` leaves the Spatial stage, and its toggle, out. */
  spatial?: boolean;
  /** `false` leaves the status bar out. */
  statusBar?: boolean;
  /** Sheets, dialogs and toasts, mounted inside the layout, after its rows. */
  children?: ReactNode;

  // ---- state the host may hold -----------------------------------------
  /** A job owns the score: the score view is read-only, repairs are off. */
  scoreReadOnly?: boolean;
  /** Keeps the transport's Play off. For a score about to be replaced. */
  playDisabled?: boolean;
  /**
   * Whether the keyboard is collapsed, and how to toggle it: a device
   * preference. Left out, they are the store's own (`keyboardCollapsed`,
   * `setKeyboardCollapsed`), as the web's app store has them.
   */
  keyboardCollapsed?: boolean;
  onToggleKeyboard?: () => void;
  /** The platform's MIDI input, for the keyboard panel. */
  midiInput?: MidiInput;
  /**
   * The Spatial stage in the score's place. Left out, the layout holds it
   * (session state: a view stepped into and out of); a host that drives it
   * from outside passes both.
   */
  spatialActive?: boolean;
  onSpatialActiveChange?: (active: boolean) => void;
  /**
   * The reader's track-gutter preference, where the host holds it. The
   * layout trades the full gutter for the inspector (`trackInfoShown`) and
   * hands the result to the score view.
   */
  trackInfo?: TrackInfoMode;

  // ---- the platform's frame --------------------------------------------
  /** The window's safe-area insets. None on the web. */
  insets?: AppLayoutInsets;
  /**
   * Which of those edges to clear (the host's rule: its form factor, where
   * the cutout is, whether a navigator's header already cleared the top).
   * Left out, every edge with an inset.
   */
  safeEdges?: AppLayoutSafeEdges;
  /**
   * How far a navigator's header reaches over the top of the editor, in
   * points (an iPhone's header is taller than the bar the stack lays the
   * screen out below). The host measures it; the layout pads by it.
   */
  headerOverlap?: number;
  /**
   * Whether the score clears the right inset itself while no inspector is
   * beside it (`rightInset` of the slot), so the notation scrolls under the
   * cutout rather than stopping short of it. `false`: the row clears both
   * sides always. Default true.
   */
  scoreClearsRightInset?: boolean;
};

export function AppLayout({
  store,
  libraryCopy,
  controller,
  transport,
  appBar = null,
  tabs,
  renderToolbar,
  renderScore,
  inspector = {},
  belowScore,
  statusStrip,
  keyboard = true,
  spatial = true,
  statusBar = true,
  children,
  scoreReadOnly = false,
  playDisabled = false,
  keyboardCollapsed: keyboardCollapsedProp,
  onToggleKeyboard,
  midiInput,
  spatialActive: spatialActiveProp,
  onSpatialActiveChange,
  trackInfo,
  insets = NO_INSETS,
  safeEdges = ALL_EDGES,
  headerOverlap = 0,
  scoreClearsRightInset = true,
}: AppLayoutProps) {
  // Whether there is a score, never the score: the layout only asks that,
  // and subscribing to the object itself would render the whole editor on
  // every edit.
  const hasScore: boolean = store(s => s.score !== null);

  /*
    A device preference, expanded by default and remembered. The web's app
    store holds it; a React Native app holds it in its device prefs and
    passes it.
  */
  const storeCollapsed: boolean | undefined = store(s => s.keyboardCollapsed);
  const keyboardCollapsed = keyboardCollapsedProp ?? storeCollapsed === true;
  const toggleKeyboard =
    onToggleKeyboard ??
    (() => store.getState().setKeyboardCollapsed?.(!keyboardCollapsed));

  /*
    The keyboard's height: half of the room the score and the keyboard share
    (the editor less its fixed bars), up to 160 (music_drawing's
    `keyboardPanelHeight`). On a window short enough for half to be less, the
    two are the same height.

    That room is the score's measured height plus the keyboard's as drawn
    when it was measured, so a new keyboard height changes how the room is
    split and never the room: one resize settles it. The drawn height is a
    ref, read by the measurement callback, not state.
  */
  const [sharedHeight, setSharedHeight] = useState<number | null>(null);
  const keyboardHeight =
    sharedHeight === null
      ? KEYBOARD_MAX_HEIGHT
      : keyboardPanelHeight(sharedHeight);
  const drawnKeyboardHeight = useRef(0);
  drawnKeyboardHeight.current =
    !keyboard || keyboardCollapsed ? 0 : keyboardHeight;
  const onScoreHeight = useCallback((height: number) => {
    const shared = height + drawnKeyboardHeight.current;
    setSharedHeight(previous => (previous === shared ? previous : shared));
  }, []);

  /*
    The Spatial 3D stage, in the notation's place while on. Session state,
    not a device preference: a view you step into and out of.
  */
  const [spatialHeld, setSpatialHeld] = useState(false);
  const spatialActive = spatial && (spatialActiveProp ?? spatialHeld);
  const setSpatialActive = useCallback(
    (active: boolean) => {
      setSpatialHeld(active);
      onSpatialActiveChange?.(active);
    },
    [onSpatialActiveChange]
  );
  /*
    Web: the mix goes through the stage arrangement for exactly as long as
    the stage shows, and never stays on with nothing left to show it (leaving
    the editor with the stage up included). On React Native `SpatialSection`
    switches it itself while mounted.
  */
  useEffect(() => {
    if (!IS_WEB) return undefined;
    store.getState().setUnpluggedActive?.(spatialActive);
    return () => store.getState().setUnpluggedActive?.(false);
  }, [store, spatialActive]);

  /*
    The score's box, measured where the score view does not report its own
    viewport: on React Native (the row, so one layout pass settles it) and,
    on the web, while the Spatial stage has the box (it has no toolbar, so
    its whole box is the score's).
  */
  const slotReports = useRef(false);
  const onSlotViewportHeight = useCallback(
    (height: number) => {
      slotReports.current = true;
      onScoreHeight(height);
    },
    [onScoreHeight]
  );
  const showsStage = spatialActive && hasScore;
  const showsStageRef = useRef(showsStage);
  showsStageRef.current = showsStage;
  const onScoreBox = useCallback(
    (size: ElementSize) => {
      if (slotReports.current && !showsStageRef.current) return;
      onScoreHeight(size.height);
    },
    [onScoreHeight]
  );

  /*
    The whole editor's frame, for the inspector's default: open only where
    the music still reads beside it. Width alone: a column takes no height.
    An unmeasured 0 answers false. The frame includes the side insets, which
    `inspectorOpensByDefault` subtracts. The web opens it always.
  */
  const [frameWidth, setFrameWidth] = useState(0);
  const onFrame = useCallback((size: ElementSize) => {
    setFrameWidth(previous =>
      previous === size.width ? previous : size.width
    );
  }, []);
  const opensByDefault = IS_WEB || inspectorOpensByDefault(frameWidth, insets);
  const [inspectorOpen, setInspectorOpen] = useState<boolean | null>(null);
  const inspectorVisible =
    inspector !== null && (inspectorOpen ?? opensByDefault);

  const left = safeEdges.left ? insets.left : 0;
  const right = safeEdges.right ? insets.right : 0;
  const bottom = safeEdges.bottom ? insets.bottom : 0;
  const top = (safeEdges.top ? insets.top : 0) + headerOverlap;
  /*
    The right cutout is cleared by whichever element runs up against it: the
    inspector column when it is open, otherwise the score itself.
  */
  const scoreClearsRight = scoreClearsRightInset && !inspectorVisible;

  const slot: AppLayoutScoreSlot = {
    store,
    readOnly: scoreReadOnly,
    inspectorOpen: inspectorVisible,
    onToggleInspector: () => setInspectorOpen(!inspectorVisible),
    onViewportHeight: onSlotViewportHeight,
    ...(trackInfo === undefined
      ? {}
      : { trackInfo: trackInfoShown(trackInfo, inspectorVisible) }),
    rightInset: scoreClearsRight ? insets.right : 0,
  };

  // React Native: nothing to arrange until there is a score.
  if (!IS_WEB && !hasScore) return null;

  const score = showsStage ? (
    <SpatialSection store={store} />
  ) : (
    renderScore(slot)
  );

  const inspectorPanel = inspectorVisible ? (
    <InspectorPanel store={store} {...(inspector ?? {})} />
  ) : null;

  const transportBar = (
    <TransportBar
      store={store}
      {...(transport
        ? { transport }
        : { controller: controller as TransportController })}
      playDisabled={playDisabled}
      {...(keyboard
        ? { keyboardCollapsed, onToggleKeyboard: toggleKeyboard }
        : {})}
      {...(spatial
        ? {
            spatialActive,
            onToggleSpatial: () => setSpatialActive(!spatialActive),
          }
        : {})}
    />
  );

  const bar = appBar ? <AppBar store={store} {...appBar} /> : null;
  const statusDocument = { store } as StatusBarProps['document'];

  if (IS_WEB) {
    return (
      // h-screen (not h-full): the editor's route renders straight under the
      // page root, which only has a minimum height: a percentage height
      // would resolve to auto and let the whole page scroll. Bounding the
      // editor to the viewport keeps the transport and status bars pinned at
      // the bottom while the score scrolls inside itself.
      <BarMenuScope className='flex h-screen min-h-0 flex-col'>
        {bar}
        {tabs}
        {renderToolbar ? renderToolbar(slot) : null}

        {/*
          Everything below the app bar is one region. While a job owns the
          project a status strip sits above the transport rather than a cover
          over all of it.
        */}
        <Box className='relative flex min-h-0 flex-1 flex-col'>
          <Box className='flex min-h-0 flex-1 flex-row'>
            <Box className='flex min-h-0 min-w-0 flex-1 flex-col'>
              <Box
                className='min-h-0 flex-1'
                {...(showsStage ? { onResize: onScoreBox } : {})}
              >
                {score}
              </Box>
            </Box>

            {inspectorPanel ? (
              <Box
                className='flex shrink-0 flex-col overflow-y-auto overscroll-contain border-l border-border'
                dynamicStyle={{ width: WEB_INSPECTOR_WIDTH }}
              >
                <Box className='shrink-0'>{inspectorPanel}</Box>
              </Box>
            ) : null}
          </Box>

          {belowScore}
          {statusStrip}
          {transportBar}

          {/*
            Full-width piano keyboard: a sibling of the transport rather than
            a child of the centre column, so it spans the whole window beneath
            the inspector. Collapsed, it renders nothing at all: the control
            that brings it back is on the transport bar above.
          */}
          {!keyboard || keyboardCollapsed ? null : (
            <Box
              className='shrink-0 overflow-hidden border-t border-border'
              dynamicStyle={{ height: keyboardHeight }}
            >
              <Box className='flex h-full min-h-0 flex-row'>
                <Box className='min-w-0 flex-1'>
                  <PianoKeyboardView
                    store={store}
                    {...(midiInput ? { midiInput } : {})}
                  />
                </Box>
              </Box>
            </Box>
          )}
        </Box>

        {statusBar ? (
          <StatusBar
            document={statusDocument}
            libraryCopy={libraryCopy}
            issues={<IssuesPopover store={store} locked={scoreReadOnly} />}
          />
        ) : null}

        {children}
      </BarMenuScope>
    );
  }

  return (
    /*
      Each row paints to the screen's edges while its content clears the side
      cutouts. The top inset keeps the first row below the status bar where
      nothing else has cleared it; only the last row clears the bottom.
    */
    <Box
      className='bg-background flex flex-1 flex-col'
      testID='app-layout'
      onResize={onFrame}
    >
      {top > 0 ? (
        <Box testID='app-layout-inset-top' dynamicStyle={{ height: top }}>
          {null}
        </Box>
      ) : null}
      {bar ? (
        <InsetRow
          className='bg-primary flex flex-col'
          left={left}
          right={right}
        >
          {bar}
        </InsetRow>
      ) : null}
      {tabs ? (
        <InsetRow
          className='bg-background flex flex-col'
          left={left}
          right={right}
        >
          {tabs}
        </InsetRow>
      ) : null}
      {renderToolbar ? (
        <InsetRow
          className='border-border bg-card flex flex-col border-b'
          left={left}
          right={right}
        >
          {renderToolbar(slot)}
        </InsetRow>
      ) : null}

      <InsetRow
        fill
        className='bg-background flex min-h-0 flex-1 flex-col'
        left={left}
        right={scoreClearsRight ? 0 : right}
      >
        {/*
          Always a row: the inspector is a right-hand column wherever it is
          shown. A column costs width, which a landscape screen has; a strip
          under the score cost height, the one thing the score has none of.
        */}
        <Box className='flex min-h-0 flex-1 flex-row' onResize={onScoreBox}>
          <Box className='flex min-h-0 min-w-0 flex-1 flex-col'>{score}</Box>
          {inspectorPanel ? (
            // `w-80` is `INSPECTOR_COLUMN_WIDTH`, which decides whether this
            // opens by default: keep the two in step.
            <Box
              className='border-border flex w-80 flex-col border-l'
              testID='app-layout-inspector'
            >
              {inspectorPanel}
            </Box>
          ) : null}
        </Box>
      </InsetRow>

      {/*
        Stated heights below the score; only the score absorbs what is left.
        The lyric field is above both bars: while writing words, it is what
        the software keyboard must not cover.
      */}
      <InsetRow className='bg-card flex flex-col' left={left} right={right}>
        {belowScore}
        {statusStrip}
      </InsetRow>
      <InsetRow
        className='border-border bg-card flex flex-col border-t'
        left={left}
        right={right}
      >
        {transportBar}
      </InsetRow>
      {keyboard ? (
        <InsetRow className='bg-card flex flex-col' left={left} right={right}>
          <PianoKeyboardView
            store={store}
            collapsed={keyboardCollapsed}
            height={keyboardHeight}
            {...(midiInput ? { midiInput } : {})}
          />
        </InsetRow>
      ) : null}
      {/*
        The last row clears the bottom as well, where the host's rule says to
        (a tablet: Android draws the app under its own navigation bar).
      */}
      {statusBar ? (
        <InsetRow
          className='border-border bg-card flex flex-col border-t'
          left={left}
          right={right}
          bottom={bottom}
        >
          <StatusBar document={statusDocument} libraryCopy={libraryCopy} />
        </InsetRow>
      ) : bottom > 0 ? (
        <Box testID='app-layout-inset-bottom' dynamicStyle={{ height: bottom }}>
          {null}
        </Box>
      ) : null}
      {children}
    </Box>
  );
}

/**
 * One row of the layout inside the safe area: the row itself (its
 * background, its borders) runs to the screen's edges, and its content is
 * held clear of the insets by spacers of exactly their size. A spacer is
 * there only for an inset that is cleared, under a test id that names its
 * edge.
 */
function InsetRow({
  className,
  left,
  right,
  bottom = 0,
  fill = false,
  children,
}: {
  /** The row's own classes; it is a column of the inset row and the bottom spacer. */
  className: string;
  left: number;
  right: number;
  bottom?: number;
  /** The row grows (the score's); otherwise it is as tall as its content. */
  fill?: boolean;
  children: ReactNode;
}) {
  return (
    <Box className={className}>
      <Box
        className={
          fill ? 'flex min-h-0 flex-1 flex-row' : 'flex flex-row items-stretch'
        }
      >
        {left > 0 ? (
          <Box testID='app-layout-inset-left' dynamicStyle={{ width: left }}>
            {null}
          </Box>
        ) : null}
        <Box className='flex min-h-0 min-w-0 flex-1 flex-col'>{children}</Box>
        {right > 0 ? (
          <Box testID='app-layout-inset-right' dynamicStyle={{ width: right }}>
            {null}
          </Box>
        ) : null}
      </Box>
      {bottom > 0 ? (
        <Box testID='app-layout-inset-bottom' dynamicStyle={{ height: bottom }}>
          {null}
        </Box>
      ) : null}
    </Box>
  );
}
