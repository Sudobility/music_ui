/**
 * The score surface: how the score sheet reaches the screen, written once for
 * the web, Skia (iOS, Android, macOS) and Windows on the layered canvas of
 * `@sudobility/ui/canvas`.
 *
 * `ScoreCanvas` (music_drawing, `docs/score-canvas.md`) owns every geometric
 * decision: layout, units, the cursor path, hit-testing, where following
 * playback scrolls. What it cannot own is the screen. That is this file:
 *
 * - `useScoreSurface()` makes the sheet's model once: the `ScoreCanvas` over
 *   the surface below, its scroll offset, and the few imperative members
 *   shared code needs (measure, scroll);
 * - `ScoreSurfaceView` draws it: a `CanvasScroller` over a `LayeredCanvas`
 *   pinned to the viewport, with input reported in view coordinates.
 *
 * Three layers, bottom first:
 *
 * - **`base`**: everything but the active track's notes. Painted only when
 *   the content or the scroll window changes (`createLayeredPaint` compares
 *   the canvas's `baseVersion`).
 * - **`lit`**: the active track's notes and the track-info gutter. The only
 *   layer a change of lit notes paints during playback.
 * - **`caret`**: the playback line, a floating layer two px wide. Painted
 *   once (and when its colour or the sheet's size changes), never per frame:
 *   it is moved with `setLayerTransform`, clipped with `setLayerClip` and run
 *   along the cursor path with `animateLayer`, which is the native animation
 *   driver on Skia and one animation-frame loop elsewhere.
 *
 * Nothing on the scroll or paint path is React state: a paint, a scroll and
 * a caret move render no component.
 *
 * Each layer is its own surface, so the gutter's `clearRect` in the `lit`
 * layer no longer erases the ink that scrolled under it in `base`: the base
 * layer is clipped to the right of the gutter instead (`setLayerClip`).
 */
import { useEffect, useLayoutEffect, useRef } from 'react';
import type { ComponentType, ReactNode, RefObject } from 'react';
import { UI_PLATFORM } from '@sudobility/ui';
import { CanvasScroller, LayeredCanvas } from '@sudobility/ui/canvas';
import type {
  CanvasDrawInfo,
  CanvasScrollerHandle,
  CanvasScrollerPointerEvent,
  CanvasSize,
  LayeredCanvasHandle,
} from '@sudobility/ui/canvas';
import {
  Svg,
  SvgCircle,
  SvgG,
  SvgLine,
  SvgPath,
} from '@sudobility/ui/components';
import {
  CanvasScoreRenderer,
  ScoreCanvas,
  createLayeredPaint,
  cursorTickAt,
  resolveZoom,
  shouldShowTrackInfo,
} from '@sudobility/music_drawing';
import type {
  CanvasRenderResult,
  CanvasScheduler,
  CursorMotion,
  CursorPath,
  DrawingContext2D,
  ScoreCanvasSurface,
  ViewPoint,
} from '@sudobility/music_drawing';
import type { LayoutMode } from '@sudobility/music_types';
import { IS_WEB, Region } from '../controls';
import { prefersReducedMotion } from '../theme';
import { CURSOR_WIDTH, createSignal } from './signals';
import type { CursorState, ScrollOffset, Signal } from './signals';

/** jsdom reports a client size of 0; these make the view deterministic there. */
const DEFAULT_WIDTH = 900;
const CONTAINER_MIN_HEIGHT = 400;

/** The layers, bottom first. A constant: the canvas keys its surfaces on it. */
const LAYERS = [
  'base',
  'lit',
  { name: 'caret', floating: true, width: CURSOR_WIDTH },
] as const;

/** Highlight latency before a paint has been timed: one frame. */
const FRAME_MS = 1000 / 60;
const PRESENT_SAMPLE_WEIGHT = 0.2;
const MAX_PRESENT_MS = 250;
/** More base versions than a canvas hands out between two resizes. */
const BASE_VERSIONS = 2 ** 32;

/** The sheet's visible size, in CSS pixels / points. */
export type ScoreViewport = {
  width: number;
  height: number;
  /** The scale the layers draw at: the screen's density on web, 1 elsewhere. */
  devicePixelRatio?: number;
};

export type ScoreSurfaceOptions = {
  /** The host's own frames and clock in place of the library's. Read once. */
  scheduler?: CanvasScheduler;
};

/** One sheet's model, made once and kept for the sheet's life. */
export type ScoreSurfaceModel = {
  /** music_drawing's canvas: the same object, and rules, on every platform. */
  canvas: ScoreCanvas;
  /**
   * Content px scrolled. A signal, so reading it renders nothing. Shared code
   * sets it as it tells the canvas (`onScroll`).
   */
  scroll: Signal<ScrollOffset>;
  /**
   * The viewport as the platform measures it now. `null` before the first
   * layout (React Native).
   */
  viewport(): ScoreViewport | null;
  /** The scroll offset as the platform reports it now. */
  scrollOffset(): ScrollOffset;
  /**
   * Scrolls without animation; an axis left out is not moved. `onScroll` is
   * called before this returns.
   */
  scrollTo(target: Partial<ScrollOffset>): void;
  /** Scrolls by a delta (drag autoscroll). */
  scrollBy(dx: number, dy: number): void;
  /**
   * Whether a tap on a sheet with nothing listening above it (a read-only
   * view) moves the playhead there. Windows only: its sheet is a mouse
   * surface, where a click on the music is how a reader places the caret.
   */
  tapSeeks(): boolean;
  /** State the view reads. Opaque to shared code. */
  readonly internals: unknown;
};

/** A pointer on the sheet: a mouse or pen, or a touch as it passes. */
export type ScoreSurfacePointerEvent = {
  /** Relative to the viewport's top-left corner, scroll not added. */
  view: ViewPoint;
  /** Window coordinates: where a context menu opens. */
  clientX: number;
  clientY: number;
  /** The mouse button; 0 for a touch. */
  button: number;
  shiftKey: boolean;
  altKey: boolean;
  metaKey: boolean;
  ctrlKey: boolean;
};

/** A stroke over the sheet, in content coordinates (a gesture's preview). */
export type ScoreSurfaceStroke = {
  points: readonly { x: number; y: number }[];
  color: string;
  width: number;
  opacity: number;
  /** A dot of this radius at the first point. */
  dot?: number;
};

/**
 * What a host's own caret is handed (see `ScoreSurfaceViewProps.caret`): the
 * canvas's description of the cursor and the scroll offset, as signals, so a
 * new description renders the caret and nothing above it.
 */
export type ScoreCaretProps = {
  cursor: Signal<CursorState>;
  /** Content px scrolled: the path is in content coordinates. */
  scroll: Signal<ScrollOffset>;
  /** The line's colour: the render theme's `caret`. */
  color: string;
};

/**
 * What a development or end-to-end build may read of the live sheet: with no
 * per-glyph DOM, a browser test turns note and measure ids into click
 * coordinates through the last frame's bounding boxes.
 */
export type ScoreDebugHandle = {
  /** The last painted frame (getter: always the live one). */
  readonly result: CanvasRenderResult | null;
  /** The scroll offset and the viewport now. */
  scrollOffset(): ScrollOffset;
  viewport(): ScoreViewport | null;
  scrollTo(target: Partial<ScrollOffset>): void;
  /** Moves the playhead (`ScoreSurfaceViewProps.debugSeek`). */
  seek(tick: number): void;
};

export type ScoreSurfaceViewProps = {
  model: ScoreSurfaceModel;
  /** `continuous` is one wide system and scrolls sideways; `page` never does. */
  layoutMode: LayoutMode;
  /** The content's extent, copied from the canvas after it laid out. */
  contentSize: { width: number; height: number };
  /** The caret's colour: the render theme's `caret`. */
  caretColor: string;
  /**
   * The right safe-area inset to honour, in points (React Native): page mode
   * narrows the drawable area by it, continuous mode insets the sideways
   * scroller instead.
   */
  rightInset?: number;
  /** The sheet's accessible name. Given, the sheet is focusable (web). */
  label?: string;
  /** Web: a crosshair pointer over the sheet (a drawing gesture is armed). */
  crosshair?: boolean;
  /** Strokes drawn over the sheet in content coordinates. */
  strokes?: readonly ScoreSurfaceStroke[];
  /**
   * The viewport was laid out or resized, or the layers' surfaces were made
   * again (a resize clears them, a change of density resizes them): the
   * receiver sizes the canvas's view and paints.
   */
  onResize?: (viewport: ScoreViewport) => void;
  /**
   * The sheet scrolled, to this offset: by the reader, or by `model.scrollTo`
   * / a playback scroll (reported before those return). The receiver tells
   * the canvas (`canvas.setScroll`) and then `model.scroll`.
   */
  onScroll?: (offset: ScrollOffset) => void;
  /**
   * The scrollable content was laid out at this size: the moment a restored
   * offset can be applied without clamping to the origin.
   */
  onContentSize?: (size: { width: number; height: number }) => void;
  /**
   * The viewport's height, at mount and after each resize: a host sizes what
   * sits under the sheet from it.
   */
  onViewportHeight?: (height: number) => void;
  /** A press that ended where it began. */
  onClick?: (event: ScoreSurfacePointerEvent) => void;
  /**
   * A press held in place; with a mouse, the context-menu button (whose
   * browser menu is then suppressed). Touch platforms tell it from a tap and
   * from a scroll by time and travel, and report it on release.
   */
  onLongPress?: (event: ScoreSurfacePointerEvent) => void;
  /**
   * Pointer input that does not take the scroll: a mouse or pen on the web
   * (captured while down), touches as they pass on React Native, where a
   * drag still scrolls. React Native Windows reports down and up only.
   */
  onPointerDown?: (event: ScoreSurfacePointerEvent) => void;
  onPointerMove?: (event: ScoreSurfacePointerEvent) => void;
  onPointerUp?: (event: ScoreSurfacePointerEvent) => void;
  onPointerCancel?: () => void;
  /**
   * The host's own caret in place of the `caret` layer, pinned over the
   * drawing. For a platform where the layer's motion cannot run (see
   * `CLAUDE.md`, "Score surface"); everywhere else leave it out.
   */
  caret?: ComponentType<ScoreCaretProps>;
  /**
   * Called with an introspection handle once the sheet is mounted, and with
   * `null` when it goes. The host decides whether a build has one (the web
   * app passes it in development and e2e builds only, and publishes it as
   * `window.__scoresmith`).
   */
  debugHandle?: (handle: ScoreDebugHandle | null) => void;
  /** What `ScoreDebugHandle.seek` does. */
  debugSeek?: (tick: number) => void;
  /** Overlays in content coordinates (a drag box, a drop indicator). */
  children?: ReactNode;
};

// --- The surface -------------------------------------------------------------

type Surface = ScoreCanvasSurface & {
  /** The layers' surfaces exist or were made again: everything is painted again. */
  invalidated(info: CanvasDrawInfo): void;
  /** The view scrolled: the caret is placed against the new offset. */
  scrolled(): void;
  setCaretColor(color: string): void;
  /** Whether the host draws the caret itself. */
  setHostCaret(host: boolean): void;
  /** The scale the layers draw at. */
  pixelRatio(): number;
  dispose(): void;
};

type Internals = {
  scroller: RefObject<CanvasScrollerHandle | null>;
  layers: RefObject<LayeredCanvasHandle | null>;
  cursor: Signal<CursorState>;
  surface: Surface;
};

function internalsOf(model: ScoreSurfaceModel): Internals {
  return model.internals as Internals;
}

const HELD: CursorMotion = { tick: 0, atMs: 0, ticksPerSecond: 0 };

/** The measured viewport, with jsdom's zero client size made deterministic. */
function sized(viewport: CanvasSize | null): CanvasSize | null {
  if (!viewport) return null;
  if (IS_WEB) {
    return {
      width: viewport.width || DEFAULT_WIDTH,
      height: viewport.height || CONTAINER_MIN_HEIGHT,
    };
  }
  return viewport.width > 0 && viewport.height > 0 ? viewport : null;
}

function createSurface(
  scroller: () => CanvasScrollerHandle | null,
  layers: () => LayeredCanvasHandle | null,
  cursor: Signal<CursorState>
): Surface {
  // One renderer for the sheet's life: its column cache is what makes a
  // repaint of the same window cheap.
  const renderer = new CanvasScoreRenderer();
  const layeredPaint = createLayeredPaint<true>(renderer, {
    record(draw) {
      // The contract's context has every member music_drawing draws with
      // (`ui/tests/canvas.layers.test.ts` checks it); the two types name
      // their gradient and image classes differently.
      layers()?.paint('base', ctx => draw(ctx as unknown as DrawingContext2D));
      return true;
    },
    present(_base, drawOverlay) {
      layers()?.paint('lit', ctx =>
        drawOverlay(ctx as unknown as DrawingContext2D)
      );
    },
  });

  let ratio = 1;
  let size: CanvasSize = { width: 0, height: 0 };
  /**
   * Counts the times the layers were made again: the base kept from before
   * is gone whatever the canvas's version says, so the version handed to the
   * layered paint moves with this too.
   */
  let epoch = 0;
  /** The base layer's clip as last set: the gutter's width, 0 for none. */
  let baseClip = -1;

  let path: CursorPath | null = null;
  let motion: CursorMotion = HELD;
  let caretColor = '';
  let caretShown: boolean | null = null;
  let hostCaret = false;

  /*
    How long a paint takes to reach the screen: the part of highlight latency
    the canvas cannot time itself (a browser's next frame; on React Native the
    hand-over to Skia or, on Windows, the commit of the layer's view).
  */
  let presentMs = FRAME_MS;
  let timing = false;
  let disposed = false;
  const timePresent = (canvas: LayeredCanvasHandle) => {
    if (timing) return;
    timing = true;
    void canvas.presented().then(({ paintedAt, presentedAt }) => {
      timing = false;
      if (disposed) return;
      const sample = Math.min(
        MAX_PRESENT_MS,
        Math.max(0, presentedAt - paintedAt)
      );
      presentMs += (sample - presentMs) * PRESENT_SAMPLE_WEIGHT;
    });
  };

  /** The caret layer is one colour, top to bottom; its clip is the line. */
  const paintCaret = () => {
    if (hostCaret || caretColor === '') return;
    layers()?.paint('caret', (ctx, info) => {
      ctx.fillStyle = caretColor;
      ctx.fillRect(0, 0, info.width, info.height);
    });
  };

  const showCaret = (canvas: LayeredCanvasHandle, shown: boolean) => {
    if (caretShown === shown) return;
    caretShown = shown;
    canvas.setLayerOpacity('caret', shown ? 1 : 0);
  };

  /**
   * Places the caret layer against the scroll offset. The layer is as tall
   * as the viewport and filled; what shows of it is its clip: the system's
   * band, right of the pinned gutter. So a system taller than the viewport,
   * or one that begins above it, still shows the whole visible part of the
   * line, and a new path paints nothing.
   */
  const placeCaret = (animate: boolean) => {
    const canvas = layers();
    if (!canvas) return;
    if (hostCaret || !path) {
      if (animate) canvas.animateLayer('caret', null);
      showCaret(canvas, false);
      return;
    }
    const { left, top } = scroller()?.offset() ?? { left: 0, top: 0 };
    const y = path.top - top;
    canvas.setLayerTransform('caret', {
      x: -left - CURSOR_WIDTH / 2,
      y: Math.max(0, y),
    });
    canvas.setLayerClip('caret', {
      x: path.clipLeft,
      y,
      width: Math.max(0, size.width - path.clipLeft),
      height: path.height,
    });
    if (animate) {
      // The canvas describes the motion rather than a position per frame;
      // the layer replays it. It hands over a new path itself when the line
      // reaches the next system.
      canvas.animateLayer('caret', {
        at: path.ticks,
        x: path.xs,
        from: cursorTickAt(motion, performance.now()),
        rate: Math.max(0, motion.ticksPerSecond),
      });
    }
    showCaret(canvas, true);
  };

  return {
    paint(score, options, frame) {
      const canvas = layers();
      if (!canvas) return null;
      const result = layeredPaint(
        score,
        { ...options, devicePixelRatio: ratio },
        { baseVersion: epoch * BASE_VERSIONS + frame.baseVersion }
      );
      // The gutter is painted in `lit`, over the sheet; the ink under it in
      // `base` is hidden by a clip, since a clear in one layer cannot reach
      // another.
      const gutter =
        result && shouldShowTrackInfo(options)
          ? result.plan.trackInfoWidth * resolveZoom(options.zoom)
          : 0;
      if (gutter !== baseClip) {
        baseClip = gutter;
        canvas.setLayerClip(
          'base',
          gutter > 0
            ? {
                x: gutter,
                y: 0,
                width: Math.max(0, size.width - gutter),
                height: size.height,
              }
            : null
        );
      }
      if (result) timePresent(canvas);
      return result;
    },

    // Builds the window playback is about to scroll to ahead of time, so the
    // frame that shows it does not also have to format it.
    prepare: (score, options) => renderer.prepare(score, options),

    showCursor(nextPath, nextMotion) {
      path = nextPath;
      motion = nextMotion;
      cursor.set({ path, motion, id: cursor.get().id + 1 });
      placeCaret(true);
    },

    scrollTo(target, how) {
      /*
        Animated only on the web, when the canvas says the move is short
        enough to follow with the eye and the reader has not asked for
        reduced motion. React Native jumps: the canvas redraws for every
        offset it is shown, and an animated scroll there is a dozen full
        recordings at the moment the music wraps. A jump reports the new
        offset before it returns, so the canvas and the caret are told now
        rather than when (or whether) the platform sends a scroll event.
      */
      scroller()?.scrollTo({
        left: target.left,
        top: target.top,
        animated: IS_WEB && how === 'smooth' && !prefersReducedMotion(),
      });
    },

    get presentLatencyMs() {
      return presentMs;
    },

    invalidated(info) {
      ratio = info.pixelRatio;
      size = { width: info.width, height: info.height };
      epoch += 1;
      baseClip = -1;
      caretShown = null;
      placeCaret(true);
      paintCaret();
    },

    scrolled() {
      placeCaret(false);
    },

    setCaretColor(color) {
      if (color === caretColor) return;
      caretColor = color;
      paintCaret();
    },

    setHostCaret(host) {
      if (host === hostCaret) return;
      hostCaret = host;
      caretShown = null;
      placeCaret(true);
      paintCaret();
    },

    pixelRatio: () => ratio,

    dispose() {
      disposed = true;
      renderer.dispose();
    },
  };
}

/**
 * Frames and time for the canvas. The globals are read at call time rather
 * than captured, so a test that stubs `requestAnimationFrame` is honoured.
 */
export const scoreCanvasScheduler: CanvasScheduler = {
  frame(callback) {
    /*
      macOS can stop delivering animation frames to an occluded window while
      audio and the caret's native clock continue. Its score painting is kept
      on a timer too, so a page turn is ready when the window comes forward.
    */
    let pending = true;
    let frame: number | null = null;
    let timer: ReturnType<typeof setTimeout> | null = null;
    const run = () => {
      if (!pending) return;
      pending = false;
      if (frame !== null) cancelAnimationFrame(frame);
      if (timer !== null) clearTimeout(timer);
      callback();
    };
    frame = requestAnimationFrame(run);
    if (UI_PLATFORM === 'macos' && pending) timer = setTimeout(run, 32);
    return () => {
      pending = false;
      if (frame !== null) cancelAnimationFrame(frame);
      if (timer !== null) clearTimeout(timer);
    };
  },
  timeout(callback, ms) {
    const id = setTimeout(callback, ms);
    return () => clearTimeout(id);
  },
  now: () => performance.now(),
};

export function useScoreSurface(
  options?: ScoreSurfaceOptions
): ScoreSurfaceModel {
  const scroller = useRef<CanvasScrollerHandle | null>(null);
  const layers = useRef<LayeredCanvasHandle | null>(null);

  /*
    The score canvas and its surface, one of each for the sheet's life.

    Built in a ref rather than state or a memo: nothing about them is render
    output, and they must survive every render: the surface's renderer keeps a
    column cache that is what makes a repaint of the same window cheap, and the
    canvas keeps the colour signature that lets an invisible change skip the
    paint. The surface reads its handles lazily, since React attaches them
    after this runs.
  */
  const modelRef = useRef<ScoreSurfaceModel | null>(null);
  if (!modelRef.current) {
    const cursor = createSignal<CursorState>({
      path: null,
      motion: HELD,
      id: 0,
    });
    const surface = createSurface(
      () => scroller.current,
      () => layers.current,
      cursor
    );
    const internals: Internals = { scroller, layers, cursor, surface };
    const scrollOffset = (): ScrollOffset =>
      scroller.current?.offset() ?? { left: 0, top: 0 };
    modelRef.current = {
      canvas: new ScoreCanvas({
        surface,
        scheduler: options?.scheduler ?? scoreCanvasScheduler,
      }),
      scroll: createSignal<ScrollOffset>({ left: 0, top: 0 }),
      viewport: () => {
        const viewport = sized(scroller.current?.viewport() ?? null);
        return viewport
          ? { ...viewport, devicePixelRatio: surface.pixelRatio() }
          : null;
      },
      scrollOffset,
      scrollTo: target =>
        scroller.current?.scrollTo({ ...target, animated: false }),
      scrollBy: (dx, dy) => {
        if (dx === 0 && dy === 0) return;
        const { left, top } = scrollOffset();
        scroller.current?.scrollTo({
          ...(dx === 0 ? {} : { left: left + dx }),
          ...(dy === 0 ? {} : { top: top + dy }),
          animated: false,
        });
      },
      tapSeeks: () => UI_PLATFORM === 'windows',
      internals,
    };
  }
  return modelRef.current;
}

// --- The view ----------------------------------------------------------------

function Strokes({
  strokes,
  width,
  height,
}: {
  strokes: readonly ScoreSurfaceStroke[];
  width: number;
  height: number;
}) {
  return (
    <Svg
      testID='line-drawing-preview'
      aria-hidden
      width={width}
      height={height}
      className='pointer-events-none absolute left-0 top-0 overflow-visible'
    >
      {strokes.map((stroke, index) => {
        const first = stroke.points[0];
        const last = stroke.points[stroke.points.length - 1];
        if (!first || !last) return null;
        if (stroke.dot !== undefined) {
          return (
            <SvgG key={index} opacity={stroke.opacity}>
              <SvgLine
                x1={first.x}
                x2={last.x}
                y1={first.y}
                y2={last.y}
                stroke={stroke.color}
                strokeWidth={stroke.width}
                strokeLinecap='round'
              />
              <SvgCircle
                cx={first.x}
                cy={first.y}
                r={stroke.dot}
                fill={stroke.color}
              />
            </SvgG>
          );
        }
        return (
          <SvgPath
            key={index}
            d={stroke.points
              .map(
                (point, at) => `${at === 0 ? 'M' : 'L'}${point.x},${point.y}`
              )
              .join(' ')}
            fill='none'
            stroke={stroke.color}
            strokeWidth={stroke.width}
            strokeLinecap='round'
            strokeLinejoin='round'
            opacity={stroke.opacity}
          />
        );
      })}
    </Svg>
  );
}

const toEvent = (
  event: CanvasScrollerPointerEvent
): ScoreSurfacePointerEvent => ({
  view: { x: event.x, y: event.y },
  clientX: event.pageX,
  clientY: event.pageY,
  button: event.button,
  shiftKey: event.shiftKey,
  altKey: event.altKey,
  metaKey: event.metaKey,
  ctrlKey: event.ctrlKey,
});

export function ScoreSurfaceView({
  model,
  layoutMode,
  contentSize,
  caretColor,
  rightInset = 0,
  label,
  crosshair = false,
  strokes,
  onResize,
  onScroll,
  onContentSize,
  onViewportHeight,
  onClick,
  onLongPress,
  onPointerDown,
  onPointerMove,
  onPointerUp,
  onPointerCancel,
  caret: Caret,
  debugHandle,
  debugSeek,
  children,
}: ScoreSurfaceViewProps) {
  const { scroller, layers, cursor, surface } = internalsOf(model);

  const continuous = layoutMode === 'continuous';
  // Page mode narrows the drawable area; continuous mode keeps the full
  // width and insets the sideways scroller instead. See `rightInset`.
  const pageRightInset = continuous ? 0 : rightInset;
  const scrollRightInset = continuous ? rightInset : 0;

  const handlers = useRef({ onResize, onScroll, onViewportHeight });
  handlers.current = { onResize, onScroll, onViewportHeight };

  /*
    Reported from the scroll event itself (and from a jump, before it
    returns), so the new window is painted in it. The caret is placed again
    too: it is drawn in view coordinates, and whether it hides behind the
    pinned gutter depends on the offset.
  */
  const handleScroll = (offset: ScrollOffset): void => {
    handlers.current.onScroll?.(offset);
    surface.scrolled();
  };

  // A new size makes the layers' surfaces again, which is what reports
  // `onResize` (below): painting here would paint surfaces about to go.
  const handleResize = (viewport: CanvasSize): void => {
    handlers.current.onViewportHeight?.(viewport.height);
  };

  /*
    The layers exist, or were made again (a resize clears a web canvas, a
    change of density resizes it): everything is painted again. The receiver
    of `onResize` sizes the canvas's view and paints.
  */
  const invalidate = (info: CanvasDrawInfo): void => {
    surface.invalidated(info);
    const next = model.viewport();
    if (next) handlers.current.onResize?.(next);
  };
  /*
    Reported only for real content (the web's spacer has a floor a sheet with
    nothing laid out yet would report), and only once the scroller can be
    scrolled: this is the moment a restored offset is applied.
  */
  const contentLaidOut = contentSize.height > 0;
  const handleContentSize = (size: CanvasSize): void => {
    if (!contentLaidOut || !scroller.current) return;
    onContentSize?.(size);
  };

  const hostCaret = Caret !== undefined;
  useLayoutEffect(() => {
    surface.setHostCaret(hostCaret);
    surface.setCaretColor(caretColor);
  }, [surface, hostCaret, caretColor]);

  /*
    Disposed here, when the view goes, rather than by the hook that made the
    model: a parent's effects are cleaned up before its children's, so the
    sheet's playback binding lets go of the canvas before the canvas and its
    renderer are torn down.
  */
  useEffect(
    () => () => {
      model.canvas.dispose();
      surface.dispose();
    },
    [model, surface]
  );

  const debugSeekRef = useRef(debugSeek);
  debugSeekRef.current = debugSeek;
  useEffect(() => {
    if (!debugHandle) return;
    debugHandle({
      get result() {
        return model.canvas.frame;
      },
      scrollOffset: model.scrollOffset,
      viewport: model.viewport,
      scrollTo: model.scrollTo,
      seek: tick => debugSeekRef.current?.(tick),
    });
    return () => debugHandle(null);
  }, [debugHandle, model]);

  /*
    The spacer's height is the canvas's own content size, copied back after
    it laid out: never the plan's size times zoom worked out here. The web
    keeps the floor a sheet shorter than its box always had.
  */
  const contentHeight = IS_WEB
    ? Math.max(contentSize.height, CONTAINER_MIN_HEIGHT)
    : contentSize.height;

  const sheet = (
    <CanvasScroller
      ref={scroller}
      testID='score-editor-scroll'
      {...(label === undefined ? {} : { 'aria-label': label })}
      {...(crosshair && IS_WEB ? { className: 'cursor-crosshair' } : {})}
      contentWidth={contentSize.width}
      contentHeight={contentHeight}
      // Page mode lays out to exactly the viewport's width and never scrolls
      // sideways; continuous mode's single system is as wide as the piece.
      horizontal={continuous}
      contentInsetRight={scrollRightInset}
      onScroll={handleScroll}
      onResize={handleResize}
      {...(onContentSize ? { onContentSize: handleContentSize } : {})}
      {...(onClick
        ? {
            onClick: (event: CanvasScrollerPointerEvent) =>
              onClick(toEvent(event)),
          }
        : {})}
      {...(onLongPress
        ? {
            onLongPress: (event: CanvasScrollerPointerEvent) =>
              onLongPress(toEvent(event)),
          }
        : {})}
      {...(onPointerDown
        ? {
            onPointerDown: (event: CanvasScrollerPointerEvent) =>
              onPointerDown(toEvent(event)),
          }
        : {})}
      {...(onPointerMove
        ? {
            onPointerMove: (event: CanvasScrollerPointerEvent) =>
              onPointerMove(toEvent(event)),
          }
        : {})}
      {...(onPointerUp
        ? {
            onPointerUp: (event: CanvasScrollerPointerEvent) =>
              onPointerUp(toEvent(event)),
          }
        : {})}
      {...(onPointerCancel ? { onPointerCancel } : {})}
      overlay={
        <>
          {/*
            Web: the element tests and e2e address as the sheet's
            interaction surface. It fills the scrolled content, so a press on
            it is a press on the scroller's content, which reports it.
          */}
          {IS_WEB ? (
            <Region testID='score-editor-canvas' className='absolute inset-0' />
          ) : null}
          {strokes && strokes.length > 0 ? (
            <Strokes
              strokes={strokes}
              width={contentSize.width}
              height={contentSize.height}
            />
          ) : null}
          {children}
        </>
      }
    >
      {viewport => {
        const size = sized(viewport);
        if (!size) return null;
        return (
          <>
            <LayeredCanvas
              ref={layers}
              testID='score-canvas'
              width={size.width}
              height={size.height}
              layers={LAYERS}
              onInvalidate={invalidate}
            />
            {Caret ? (
              <Caret cursor={cursor} scroll={model.scroll} color={caretColor} />
            ) : null}
          </>
        );
      }}
    </CanvasScroller>
  );

  // The web's scroll box is the sheet's own element, as it always was. React
  // Native boxes page mode in by the right cutout: the scroller beside a
  // spacer of the inset's width, so the canvas is laid out at the narrowed
  // width. Always wrapped there, so the inset coming and going (an inspector
  // opening) does not remount the scroller and lose its offset.
  if (IS_WEB) return sheet;
  return (
    <Region className='flex min-h-0 flex-1 flex-row'>
      {sheet}
      {pageRightInset > 0 ? <Region style={{ width: pageRightInset }} /> : null}
    </Region>
  );
}
