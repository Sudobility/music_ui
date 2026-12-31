/**
 * The interactive sheet-music editor (spec §7 + the canvas-notation-renderer
 * design): draws the visible window of the score into a single
 * viewport-pinned canvas over a full-height interaction/spacer div, wires the
 * caret-anchored click model (click, shift-click, cmd-click range, measure
 * gutter), drag-box selection with edge autoscroll, and follows playback.
 *
 * **This view computes no canvas geometry.** It owns one `ScoreCanvas`
 * (music_drawing, `docs/score-canvas.md`) for its life, tells it what is drawn
 * — the display score, the view size, zoom, scroll, active track, selection —
 * and asks it every geometric question: what is under a pointer, which tick a
 * point means, where the caret goes, how large the content is. The web and
 * React Native apps used to each answer those themselves and disagreed (the
 * caret's zoom scaling, the gutter clip, which units a viewport is in); now
 * both ask the same object, and this file keeps only the *policies* — what a
 * click with a modifier means, note input mode, the drags. Pixels reach the
 * screen through the surface (`./ScoreSurface`, the layered canvas of
 * `@sudobility/ui/canvas`, which also reports pointer input in view
 * coordinates), and playback drives the canvas through music_drawing's shared
 * `bindPlaybackToCanvas`.
 *
 * **One component on every platform, in every role.** The web editor, the
 * React Native editors and the read-only views (a published snapshot, the
 * player) are this component:
 *
 * - `readOnly`: nothing on the sheet responds and no editing chrome renders;
 * - `chrome={false}`: the sheet alone, for a host whose own layout places
 *   the toolbar, the menus and the lyric bar (the React Native apps);
 * - `onPress` / `onLongPress`: the host routes a press itself in place of
 *   the built-in routing and context menu;
 * - input by platform: a mouse (web, React Native macOS) clicks, right-clicks
 *   or holds for the menu, and drags (box select, pitch drag, Option-move,
 *   line drawing); a touch taps and holds, and a drag scrolls, since nothing
 *   here claims the touch; React Native Windows clicks and holds (its
 *   scroller reports no pointer moves). `pointerGestures` overrides which
 *   platforms drag.
 *
 * There is no per-glyph DOM: ALL hit-testing is geometric, against the drawn
 * window's bbox maps and the layout plan, which works identically in jsdom
 * (bboxes come from VexFlow's own layout math, not the DOM) and real browsers.
 * Drawing is the virtualization: every scroll/resize re-renders exactly the
 * visible systems (O(visible)).
 *
 * `renderTheme` picks between `LIGHT_RENDER_THEME`/`DARK_RENDER_THEME`
 * (`render-theme.ts`) off `useResolvedColorScheme(themeMode)`, which follows
 * the OS while the app is set to system.
 */
// `libraryCopy` is injected (the app's i18n strings; the library ships none).
import {
  getMusicPosition,
  getMusicPositionSource,
} from '@sudobility/music_types';
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from 'react';
import type { ComponentType } from 'react';
import { UI_PLATFORM } from '@sudobility/ui';
import { Box, useKeyboardShortcut } from '@sudobility/ui/components';
import { getMusicPlayerIfInitialized } from '@sudobility/music_player/core';
import { useT } from '../host';
import {
  getMusicSelection,
  useClipboardPrompts,
} from '@sudobility/music_editing';
import { insertBlankMeasuresAtCaret } from '@sudobility/music_editing';
import {
  selectActiveTrackId,
  selectVisibleTrackIds,
  routeScorePress,
  selectForContextMenu,
  startPointerGesture,
  applyBoxSelection,
  scoreContextMenuModel,
  runScoreContextAction,
  beginLyricEntry as beginLyricEntryAt,
  goToBarFromInput,
} from '@sudobility/music_editing';
import type { BBox, RenderTheme } from '@sudobility/music_drawing';
import type { LayoutPlan } from '@sudobility/music_drawing';
import {
  findTrack,
  isNoteEvent,
  isVocalInstrumentValue,
  isPercussionTrack,
  soundingPitchForDrawn,
} from '@sudobility/music_types';
import type {
  GenerateScoreRequest,
  InstrumentChoice,
  LibraryCopy,
  NoteEvent,
  Pitch,
} from '@sudobility/music_types';
import {
  findEvent,
  selectionSummaryLabel,
  shiftDiatonic,
  ticksFor,
  withGenerationVariant,
  barCount,
  displayScore as applyDisplayLenses,
} from '@sudobility/music_types';
import { useResolvedColorScheme } from '../theme';
import { GenerateTrackDialog } from '../generation';
import {
  buildGenerateTrackRequest,
  estimateGenerateTrackCredits,
  useAppStore,
} from '@sudobility/music_lib';
import type { DocumentStore, EditorStoreApi } from '@sudobility/music_lib';
import { resolveDrop } from '@sudobility/music_drawing';
import type { DropTarget } from '@sudobility/music_drawing';
import {
  relocateNotes,
  commitPitchDrag,
  collisionForEditMode,
  selectEffectiveEditMode,
  scoreWithPitch,
  stepsForDrag,
} from '@sudobility/music_editing';
import {
  ChoiceDialog,
  GoToBarDialog,
  InsertBarsDialog,
  LyricEntryBar,
  ScoreContextMenu,
  type InsertBarsDialogResult,
} from '../dialogs';
import { EditorToolbar, useEditorShortcuts } from '../toolbar';
import type { EditorToolbarProps } from '../toolbar';
import { usePendingAction } from '../hooks/usePendingAction';
import { IS_WEB, Region } from '../controls';
import type {
  LayoutMode,
  ScoreCanvasHit,
  SoundingNote,
  TrackInfoMode,
} from '@sudobility/music_types';
import {
  bindPlaybackToCanvas,
  boxFromPoints,
  pitchAtStavePoint,
} from '@sudobility/music_drawing';
import type { Point, ViewPoint } from '@sudobility/music_drawing';
import { STAVE_POSITION_HEIGHT } from '@sudobility/music_drawing';
import {
  boundedPitchDragSteps,
  commitLineDrawing,
  lineNotes,
  reviseLine,
} from '@sudobility/music_editing';
import type { LineSample } from '@sudobility/music_editing';
import { outOfRangeNoteIds } from '@sudobility/music_types';
import type { CanvasScheduler } from '@sudobility/music_drawing';
import { ScoreSurfaceView, useScoreSurface } from './ScoreSurface';
import type {
  ScoreCaretProps,
  ScoreDebugHandle,
  ScoreSurfacePointerEvent,
  ScoreSurfaceStroke,
} from './ScoreSurface';
import { autoscrollDelta as defaultAutoscrollDelta } from './autoscroll';
import { renderThemeFor } from './render-theme';
import type { ScrollOffset } from './signals';

/**
 * Whether a pointer drags on the sheet by default: where a drag is a mouse's
 * and reports its moves. A touch drag scrolls, and React Native Windows'
 * scroller reports a press and its release only.
 */
const POINTER_DRAGS = IS_WEB || UI_PLATFORM === 'macos';

/** The player's sounding notes and render delay, when the host passes none. */
const PLAYER_CONTROLLER = {
  bus: {
    onSounding: (listener: (notes: readonly SoundingNote[]) => void) =>
      getMusicPlayerIfInitialized()?.onSounding(listener) ?? (() => undefined),
  },
  setSoundingRenderDelay: (seconds: number) => {
    getMusicPlayerIfInitialized()?.setSoundingRenderDelay(seconds);
  },
};

/** The pointer-vs-viewport geometry the drag autoscroll reads (`./autoscroll`); a host may supply its own. */
export type AutoscrollDelta = (params: {
  x: number;
  y: number;
  box: { width: number; height: number };
  layoutMode: LayoutMode;
}) => { dx: number; dy: number };

export type ScoreEditorViewProps = {
  /**
   * Defaults to the app-wide singleton (`useAppStore`); tests inject an
   * isolated store via `createAppStore()`. A host whose stores are per
   * document (the React Native apps) passes that document's.
   */
  store?: EditorStoreApi | DocumentStore;
  /** Inspector visibility, forwarded to the toolbar, which owns the toggle. Optional so tests can render the view alone. */
  inspectorOpen?: boolean;
  onToggleInspector?: () => void;
  /** Opens the audio-transcription dialog, which `AppLayout` owns. */
  /**
   * Submits a new-track generation as a background job. `AppLayout` owns the
   * job hook, the same one the Replace buttons use.
   */
  onGenerateTrackJob?: (request: GenerateScoreRequest) => Promise<void>;
  /** Starts AI generation for the newly inserted bars after they are selected. */
  onGenerateInsertedBars?: () => Promise<void>;
  onVoiceTranscriptionJob?: (
    projectId: string,
    cancel: () => void,
    progress?: {
      stage: 'plan' | 'part' | 'section' | 'chunk';
      label: string;
      done: number;
      total: number;
    }
  ) => void;
  /**
   * The score's own height — the scrolling sheet, without the toolbar above it
   * — whenever it changes. The host sizes the piano keyboard from it.
   */
  onViewportHeight?: (height: number) => void;
  /**
   * The published-snapshot page's mode: the canvas still scrolls, zooms and
   * follows playback, but nothing on it responds to a click or a drag, no
   * keyboard shortcut fires, and none of the editing chrome (toolbar, context
   * menu, lyric entry, the insert/generate/go-to-bar dialogs) renders at all.
   * `readOnly by construction, not by a flag` is exactly the guarantee
   * `PublishedView` documents — this is that flag, and it holds because every
   * one of those surfaces is the only way a click or a keypress ever reaches
   * `dispatchCommand`.
   */
  readOnly?: boolean;
  /**
   * The sheet takes no editing input for now (a generation is running, say)
   * but is still the editor's: the active track keeps its colour and nothing
   * else changes. Unlike `readOnly`, which is a different page.
   */
  locked?: boolean;
  /**
   * Whether the editing chrome is drawn here: the toolbar, the cut / paste /
   * go-to-bar / insert-bars / generate-track dialogs, the context menu and
   * the lyric bar, and the keyboard shortcuts. Default true. A host whose
   * own layout places those (the React Native apps: the toolbar in a
   * safe-area row, the lyric bar above the transport, an actions sheet)
   * passes false and gets the sheet alone.
   */
  chrome?: boolean;
  /**
   * How systems are packed, when the host owns the choice (its toolbar is
   * outside this view). Left out, the view keeps it and its own toolbar
   * changes it.
   */
  layoutMode?: LayoutMode;
  /**
   * The colours the canvas draws in, when the host resolves the scheme
   * itself. Left out: the store's `themeMode`, following the OS in system
   * mode.
   */
  theme?: RenderTheme;
  /**
   * A tap, routed by the host in place of the built-in routing: what the
   * canvas says is under it, and the tick at that point (`ScoreCanvas.tickAt`,
   * which answers between systems where a hit has none). A press on nothing
   * is still reported.
   */
  onPress?: (hit: ScoreCanvasHit | null, pointTick: number | null) => void;
  /**
   * A press held in place (touch), or the context-menu button (mouse), handed
   * to the host in place of the built-in selection and context menu.
   */
  onLongPress?: (hit: ScoreCanvasHit | null) => void;
  /**
   * Whether a pointer drags on the sheet: box select, pitch drag,
   * Option-move, line drawing. Default: the web and React Native macOS (a
   * mouse, whose moves are reported); elsewhere a drag scrolls.
   */
  pointerGestures?: boolean;
  /**
   * Where to open, for a view that is one tab of several.
   *
   * An offset reopens where the reader left the tab; `null` (a document
   * never scrolled) brings the caret into view with
   * `ScoreCanvas.followTarget`, the answer following playback uses. Absent
   * opens at the top. Applied once per axis, when that axis's content is
   * first laid out: scrolling a spacer that has no height yet clamps to the
   * top. Read once, at mount: a later value is not a request to jump.
   */
  initialScroll?: ScrollOffset | null;
  /** Where the view was scrolled when it goes away, so the tab can reopen there. */
  onLeaveScroll?: (offset: ScrollOffset) => void;
  /**
   * The right safe-area inset to honour, in points: the notch / cutout on
   * the side the score runs up against (0 when something else, like an
   * inspector column, clears it instead). See `ScoreSurfaceViewProps`.
   */
  rightInset?: number;
  /** The host's own caret in place of the caret layer (`ScoreSurfaceViewProps.caret`). */
  caret?: ComponentType<ScoreCaretProps>;
  /**
   * A development / e2e introspection handle (`ScoreSurfaceViewProps`): the
   * host passes it only in the builds that should have one.
   */
  debugHandle?: (handle: ScoreDebugHandle | null) => void;
  /**
   * The track-info column's width, fixed by the host rather than read from
   * the device pref. A published page pins it to the instrument icons: a
   * visitor is there to listen, and the column of names was a fifth of the
   * width taken from the music they came for.
   */
  trackInfo?: TrackInfoMode;
  /**
   * What the playback-follow effect reads sounding notes and the render delay
   * from, plus play/pause for the Space shortcut — injected by the host, since
   * it is bound to a particular store and player. The app passes its
   * `playbackController`; the published-snapshot page passes its own binding.
   * Every member is a store-agnostic passthrough to the one `IMusicPlayer`, so
   * a host with only a player can build it directly. Left out: the
   * initialized `@sudobility/music_player` singleton, which is what a host
   * that plays through it (the React Native apps) wants.
   */
  controller?: {
    /** The part of a `PlaybackBus` the sheet listens to. */
    bus: {
      onSounding(
        listener: (notes: readonly SoundingNote[]) => void
      ): () => void;
    };
    setSoundingRenderDelay: (seconds: number) => void;
    /**
     * Play/pause for the Space shortcut. Optional because a read-only host (the
     * published page) binds no shortcuts and passes the raw player, which has
     * no `togglePlay` — only `PlaybackAdapter`/`PlayerBinding` do.
     */
    togglePlay?: () => void | Promise<void>;
  };
  /**
   * The host's own frames and clock in place of the library's
   * (`scoreCanvasScheduler`). Read once, at mount.
   */
  scheduler?: CanvasScheduler;
  /** Drag-autoscroll geometry over the viewport; default `./autoscroll`. */
  autoscrollDelta?: AutoscrollDelta;
  /**
   * The host's localized library copy (the library ships no strings): it
   * words the sheet's accessible name. Left out, the sheet has none.
   */
  libraryCopy?: LibraryCopy;
  /** Renders the voice-record control, forwarded to the toolbar. */
  renderVoiceRecord?: EditorToolbarProps['renderVoiceRecord'];
};

/** Pixels of pointer movement before a pointerdown-drag counts as a box-select rather than a plain click. */
const DRAG_THRESHOLD = 3;
/** The id of the measure `positionTick` currently falls in, read off the score's first track (every track shares the same measure grid — see `store/selectors.ts`'s `selectCurrentMeasureBeat`, same convention). */

export function ScoreEditorView({
  store: hostStore = useAppStore,
  inspectorOpen,
  onToggleInspector,
  onGenerateTrackJob,
  onGenerateInsertedBars,
  onVoiceTranscriptionJob,
  readOnly = false,
  locked = false,
  chrome = true,
  layoutMode: fixedLayoutMode,
  theme: fixedTheme,
  onPress,
  onLongPress,
  pointerGestures = POINTER_DRAGS,
  initialScroll,
  onLeaveScroll,
  rightInset = 0,
  caret,
  debugHandle,
  trackInfo: fixedTrackInfo,
  controller = PLAYER_CONTROLLER,
  scheduler,
  autoscrollDelta = defaultAutoscrollDelta,
  libraryCopy,
  renderVoiceRecord,
  onViewportHeight,
}: ScoreEditorViewProps) {
  // One view of either store: a document's has every field read here (as
  // `EditorToolbar` reads it), under its own state type.
  const store = hostStore as EditorStoreApi;
  const t = useT();
  const clipboard = useClipboardPrompts(store);
  useEditorShortcuts(
    store,
    { togglePlay: () => controller.togglePlay?.() },
    clipboard,
    chrome && !readOnly
  );
  /** Whether the sheet takes editing input at all. */
  const interactive = !readOnly && !locked;

  const score = store(s => s.score);
  const selection = store(s => s.selection);
  const sharedSelection = useSyncExternalStore(
    onChange => getMusicSelection().subscribe(onChange),
    () => getMusicSelection().selection,
    () => getMusicSelection().selection
  );
  const zoom = store(s => s.zoom);
  const themeMode = store(s => s.themeMode);
  const pitchDisplay = store(s => s.pitchDisplay);
  const snapGrid = store(s => s.snapGrid);
  const noteInput = store(s => s.noteInput);
  const selectionRegenerated = store(s => s.selectionRegenerated);
  const activeTrackId = store(selectActiveTrackId);
  const visibleTrackIds = store(selectVisibleTrackIds);
  const preferredTrackInfo = store(s => s.trackInfo);
  const trackInfo = fixedTrackInfo ?? preferredTrackInfo;

  const [ownLayoutMode, setLayoutMode] = useState<LayoutMode>('page');
  const layoutMode = fixedLayoutMode ?? ownLayoutMode;
  const [dragBox, setDragBox] = useState<BBox | null>(null);
  const [lineDrawing, setLineDrawing] = useState(false);
  const [linePreview, setLinePreview] = useState<LineSample[]>([]);
  const lineRef = useRef<{
    trackId: string;
    voiceIndex: number;
    systemIndex: number;
    samples: LineSample[];
    lastView: ViewPoint;
  } | null>(null);
  const linePreviewNotes = useMemo(() => {
    const gesture = lineRef.current;
    const track = gesture && score ? findTrack(score, gesture.trackId) : null;
    return score && track ? lineNotes(linePreview, score, track) : [];
  }, [linePreview, score]);
  useEffect(() => {
    if (noteInput && lineDrawing) {
      lineRef.current = null;
      setLinePreview([]);
      setLineDrawing(false);
    }
  }, [noteInput, lineDrawing]);

  /*
    The sheet's model, one for the view's life: the score canvas over the
    layered surface (`./ScoreSurface`). The surface's renderer keeps
    a column cache that is what makes a repaint of the same window cheap, and
    the canvas keeps the colour signature that lets an invisible change skip
    the paint, so neither is ever rebuilt.
  */
  const model = useScoreSurface(scheduler ? { scheduler } : undefined);
  const scoreCanvas = model.canvas;

  /**
   * What React needs back from the canvas: the plan (for the drop indicator
   * and the drags) and the content size (for the spacer that gives the scroll
   * box its extent).
   *
   * State, because the spacer's size is render output — but only ever *copied*
   * from the canvas after it has laid out, never computed here. The spacer used
   * to be sized from a plan this view computed itself, and when that plan
   * wrapped at a different width from the one the canvas drew with, the caret
   * travelled along one layout while the page showed another.
   */
  const [layout, setLayout] = useState<{
    plan: LayoutPlan | null;
    width: number;
    height: number;
  }>({ plan: null, width: 0, height: 0 });
  const layoutPlan = layout.plan;

  const dragStateRef = useRef<{
    start: Point;
    moved: boolean;
    additive: boolean;
  } | null>(null);
  /**
   * A pitch drag in progress: the single selected note being dragged, its
   * pitch when the drag began, and how many staff positions the pointer has
   * moved it.
   *
   * `steps` is React state, not a ref, because the preview has to redraw when
   * it changes — but it only changes once per staff position crossed, roughly
   * ten times in a drag rather than sixty times a second, so rebuilding the
   * previewed score there is affordable in a way that doing it per pointermove
   * would not be (a new score identity invalidates the cached layout).
   */
  const pitchDragRef = useRef<{
    eventId: string;
    pitch: Pitch;
    startY: number;
  } | null>(null);
  const noteDragRef = useRef<{ anchorId: string; anchorTick: number } | null>(
    null
  );
  const [dropTarget, setDropTarget] = useState<DropTarget | null>(null);
  const [generateTrackOpen, setGenerateTrackOpen] = useState(false);
  const [generateTrackPending, setGenerateTrackPending] = useState(false);
  const [insertBarsOpen, setInsertBarsOpen] = useState(false);
  const [insertBarsPending, runInsertBars] = usePendingAction();

  /**
   * Generates one track and appends it, matched to the score already open.
   *
   * The whole-score `generate` action replaces the score, which is the wrong
   * verb here — so this calls the provider directly and merges with
   * `appendTrackCommand`, which re-homes the result onto this score's grid and
   * makes the whole thing one undo step.
   */
  /**
   * Builds the request for a new track and hands it to the job runner.
   *
   * A **job**, not a direct call to the provider that this modal waits on.
   * Generating a track takes as long as any other generation, and the modal
   * held the user there for all of it — unable to look at another project, and
   * losing the work entirely if they navigated away. Replace Notes/Measures/
   * Track already went through the server-side runner for exactly that reason;
   * this is the same route, and the backend has always understood the
   * `generate-track` kind (it appends the result with `appendTrackCommand`).
   *
   * The dialog closes as soon as the job is accepted. What happens next is the
   * overlay, which covers the whole editing area and survives leaving and
   * coming back.
   */
  const generateTrack = useCallback(
    async (prompt: string, instrument: InstrumentChoice, variant: string) => {
      const current = store.getState().score;
      if (!current || !onGenerateTrackJob) return;

      setGenerateTrackPending(true);
      /*
        No catch: the job runner (`useProjectGeneration().start`) never throws —
        it reports a refused start through its own error and paywall paths, which
        the layout renders. The catch that used to sit here could not fire, and
        its English fallback message was the one string it would have shown.
      */
      try {
        // Built by music_lib, which takes everything the track has to agree
        // with — length, time signature, key, tempo — from the score itself.
        await onGenerateTrackJob(
          withGenerationVariant(
            buildGenerateTrackRequest(current, prompt, instrument),
            variant
          )
        );
        setGenerateTrackOpen(false);
      } finally {
        setGenerateTrackPending(false);
      }
    },
    [store, onGenerateTrackJob]
  );

  /*
    Inserting is immediate; generating into the new bars starts a job, which
    is a save and a request first. With Generate on, the dialog stays open
    with Insert spinning until the job is accepted — closing at once left a
    reader looking at blank bars with nothing to say anything was coming.
  */
  const insertBars = useCallback(
    (result: InsertBarsDialogResult) =>
      runInsertBars(async (): Promise<void> => {
        const { count, position, generate } = result;
        const inserted = insertBlankMeasuresAtCaret(store, count, position);
        if (!inserted) return;
        if (!generate || !onGenerateInsertedBars) {
          setInsertBarsOpen(false);
          return;
        }
        const nextScore = store.getState().score;
        if (!nextScore) {
          setInsertBarsOpen(false);
          return;
        }
        const measureIds = nextScore.tracks.flatMap(track =>
          track.measures
            .slice(inserted.startIndex, inserted.startIndex + inserted.count)
            .map(measure => measure.id)
        );
        store.getState().selectMeasures(measureIds);
        try {
          await onGenerateInsertedBars();
        } finally {
          setInsertBarsOpen(false);
        }
      }),
    [onGenerateInsertedBars, runInsertBars, store]
  );

  /**
   * The same value as `dropTarget`, for the pointer handlers to read.
   *
   * `handlePointerUp` is memoized on deps that deliberately exclude anything
   * changing per pointer-move, so reading the state there would capture
   * whatever it was when the handler was built — null. Same split as
   * `pitchDragRef` vs `pitchDragSteps`.
   */
  const dropTargetRef = useRef<DropTarget | null>(null);
  const setDropTargetBoth = useCallback((target: DropTarget | null) => {
    dropTargetRef.current = target;
    setDropTarget(target);
  }, []);
  const [pitchDragSteps, setPitchDragSteps] = useState(0);
  const suppressNextClickRef = useRef(false);
  /** Live rAF id for drag autoscroll, and the last pointer position in viewport coordinates. */
  const autoscrollRafRef = useRef<number | null>(null);
  const autoscrollPointRef = useRef<{ x: number; y: number } | null>(null);

  /*
    The scheme is read through a hook that re-renders when the OS flips, not
    resolved from `themeMode` once: VexFlow paints literal colours, and in
    system mode `themeMode` does not change when the OS does — so the page went
    dark around a sheet still drawn in light colours.
  */
  const colorScheme = useResolvedColorScheme(themeMode);
  const renderTheme: RenderTheme = useMemo(
    () => fixedTheme ?? renderThemeFor(colorScheme),
    [fixedTheme, colorScheme]
  );

  /**
   * Notes the instrument cannot play, scanned from the score itself.
   *
   * Keyed on the score's identity: every mutation returns a new object, so an
   * unchanged reference is an unchanged score — and a selection change must
   * not re-walk it, since colours repaint far more often than notes move.
   */
  const outOfRangeIds = useMemo(() => outOfRangeNoteIds(score).ids, [score]);

  /**
   * The score actually drawn.
   *
   * Memoized on `score` plus the pitch-drag and written-pitch state, so an
   * unrelated render (a selection-only change) does not rebuild it — a new
   * score identity invalidates the canvas's cached layout.
   */
  const displayScore = useMemo(() => {
    const previewed = score;
    // Live feedback for a pitch drag: the note is drawn where it would land, so
    // the reader aims at a staff position rather than guessing.
    const dragged =
      previewed && pitchDragRef.current && pitchDragSteps !== 0
        ? scoreWithPitch(
            previewed,
            pitchDragRef.current.eventId,
            shiftDiatonic(pitchDragRef.current.pitch, pitchDragSteps)
          )
        : previewed;

    /*
      Both display lenses, in music_types' own order: the octave bracket first
      and in every mode, the instrument's transposition last and only in
      written mode. The composition is a rule about music rather than about
      this app, so it is declared once upstream and the native app applies the
      same one — see `displayScore`.

      Applied to `dragged`, after the preview, deliberately. The drag splices
      in a *sounding* pitch (it comes from the stored score, so the command it
      will dispatch is right), and transposing afterwards moves the dragged
      note with the rest of the staff; lensing first would draw that one note
      an instrument's transposition too low. `displayScore` returns its input
      object when neither lens has anything to do, so the layout cache is
      untouched unless a lens is really doing something.
    */
    return dragged ? applyDisplayLenses(dragged, pitchDisplay) : dragged;
  }, [score, pitchDragSteps, pitchDisplay]);

  /*
    The inputs to the view, for code that runs outside a render (the scroll
    handler, the resize observer) to read without taking them as dependencies —
    a scroll must not need a fresh callback every time the theme changes.
  */
  const viewInputsRef = useRef({
    zoom,
    layoutMode,
    renderTheme,
    visibleTrackIds,
    trackInfo,
  });
  viewInputsRef.current = {
    zoom,
    layoutMode,
    renderTheme,
    visibleTrackIds,
    trackInfo,
  };

  /**
   * Tells the canvas the view's size and scroll, as the surface measures them
   * now.
   *
   * Everything here is measurement; what the numbers *mean* is the canvas's
   * business. Setting an unchanged view or scroll is free: the canvas
   * compares and does nothing.
   */
  const viewportRef = useRef({ width: 0, height: 0 });
  const syncView = useCallback(() => {
    const viewport = model.viewport();
    if (!viewport) return;
    viewportRef.current = viewport;

    const inputs = viewInputsRef.current;
    scoreCanvas.setView({
      width: viewport.width,
      height: viewport.height,
      zoom: inputs.zoom,
      layoutMode: inputs.layoutMode,
      theme: inputs.renderTheme,
      // The canvas lays out a subset and drops ids that do not resolve, so
      // hiding a track costs one option rather than a code path. The gutter,
      // the caret and hit-testing all follow, since they read the same plan.
      trackIds: inputs.visibleTrackIds,
      // How much of the track-info column to draw. A layout option: the
      // canvas gives the width it does not use back to the music.
      trackInfo: inputs.trackInfo,
      ...(viewport.devicePixelRatio === undefined
        ? {}
        : { devicePixelRatio: viewport.devicePixelRatio }),
    });
    const offset = model.scrollOffset();
    scoreCanvas.setScroll(offset.left, offset.top);
    model.scroll.set(offset);
  }, [model, scoreCanvas]);

  /**
   * Copies the canvas's layout back into React, when it changed.
   *
   * Compared before setting, because this runs from the scroll handler and a
   * state write per scroll event would re-render the whole editor at scroll
   * rate for nothing.
   */
  const publishLayout = useCallback(() => {
    const plan = scoreCanvas.plan;
    const size = scoreCanvas.contentSize();
    setLayout(previous =>
      previous.plan === plan &&
      previous.width === size.width &&
      previous.height === size.height
        ? previous
        : { plan, width: size.width, height: size.height }
    );
  }, [scoreCanvas]);

  /*
    What colours the notation, handed to the canvas as it changes.

    Layout effects, and declared before the paint below, so the first paint
    after mount already carries them rather than drawing plain and recolouring
    a frame later. After that each is an ordinary low-frequency change, and the
    canvas coalesces the repaint to one per frame and skips it when nothing in
    the drawn window would change colour — measured, a redraw rebuilds and
    re-formats every VexFlow object in the window (~5ms), on the same thread
    the audio schedules from.

    **Only the active track's sounding notes light up**, and that rule is the
    canvas's now (it receives the sounding notes from the playback binding
    below). Every track's used to, which on a large score scattered colour
    across whichever parts happened to be sounding.

    **Read-only forces this to `null`**, never the store's `activeTrackId`.
    The store still picks a first active track on load — that default exists
    for an editor, where something has to be the track a new note goes to —
    but this page has no such thing as "the track you are working on", so
    every track must draw in the same undimmed colour rather than one
    happening to answer `store.getState().activeTrackId`.
  */
  useLayoutEffect(() => {
    scoreCanvas.setActiveTrack(readOnly ? null : (activeTrackId ?? null));
  }, [scoreCanvas, activeTrackId, readOnly]);

  useLayoutEffect(() => {
    // `regenerated` survives the removal of candidate previews:
    // `selectionRegenerated` still marks material a generation just produced.
    scoreCanvas.setSelectedNotes(selection.eventIds, {
      regenerated: selectionRegenerated,
    });
  }, [scoreCanvas, selection.eventIds, selectionRegenerated]);

  useLayoutEffect(() => {
    scoreCanvas.setSelectedMeasures(selection.measureIds);
  }, [scoreCanvas, selection.measureIds]);

  useLayoutEffect(() => {
    scoreCanvas.setOutOfRangeNotes(outOfRangeIds);
  }, [scoreCanvas, outOfRangeIds]);

  /*
    What is drawn, and at what size: painted immediately rather than on the
    next frame.

    Immediately because the spacer's size is read back from the result in the
    same commit — deferring the paint would render one frame of the scroll box
    at the previous layout's extent — and because a layout change (score, zoom,
    mode, theme, visible tracks) is a deliberate, low-frequency act where a
    frame's latency buys nothing.
  */
  useLayoutEffect(() => {
    scoreCanvas.setScore(displayScore);
    syncView();
    scoreCanvas.paintNow();
    publishLayout();
  }, [
    scoreCanvas,
    displayScore,
    zoom,
    layoutMode,
    renderTheme,
    visibleTrackIds,
    trackInfo,
    syncView,
    publishLayout,
  ]);

  /**
   * Playback drives the canvas through the one binding both apps share.
   *
   * It watches the shared playhead and the player's sounding notes and calls
   * the canvas's cursor, playing-note and follow methods — the caret's
   * motion, following once per bar, not scrolling when the transport stops,
   * jumping rather than animating a long move. Those rules used to live here
   * and separately in the native app's caret, and disagreed.
   *
   * Rebound when the stored score changes, so following starts afresh on a
   * new score rather than believing it already showed a bar of the old one.
   * The bus's sounding subscription is never React: `activeNoteIds` fires on
   * every note-on and note-off, and rendering this view for each cost the
   * caret a frame and made it lurch at every note.
   *
   * `defer` is a microtask: the engine reports a stop as two notifications in
   * one call (home to 0, then stopped), and the binding decides once the burst
   * is over so a stop is not read as a jump to bar 1.
   *
   * The lit notes are published as far ahead as this canvas measures drawing
   * them takes (on React Native a recording and its hand-over, much longer
   * than a web repaint), so they land with the sound.
   */
  useEffect(
    () =>
      bindPlaybackToCanvas(scoreCanvas, {
        position: getMusicPosition(),
        defer: work => queueMicrotask(work),
        onSounding: listener => controller.bus.onSounding(listener),
        // The lit notes are published as far ahead as this canvas measures
        // drawing them takes, so they land with the sound.
        setSoundingRenderDelay: seconds =>
          controller.setSoundingRenderDelay(seconds),
        now: () => performance.now(),
      }),
    [scoreCanvas, score, controller]
  );

  const stopAutoscroll = useCallback(() => {
    if (autoscrollRafRef.current !== null) {
      cancelAnimationFrame(autoscrollRafRef.current);
      autoscrollRafRef.current = null;
    }
    autoscrollPointRef.current = null;
  }, []);

  /**
   * Runs while a drag-box selection is in flight: each frame, nudges the
   * scroll box if the pointer sits inside an edge band, so a selection can
   * extend past what's currently on screen.
   *
   * The scroll itself fires `onScroll`, so the newly-exposed window repaints
   * with no extra wiring here, and the drag box keeps extending correctly
   * because `pointFromEvent` tracks content (not viewport) coordinates.
   */
  const stepAutoscroll = useCallback(() => {
    const point = autoscrollPointRef.current;
    if (!point) {
      autoscrollRafRef.current = null;
      return;
    }
    const { dx, dy } = autoscrollDelta({
      x: point.x,
      y: point.y,
      box: viewportRef.current,
      layoutMode,
    });
    model.scrollBy(dx, dy);
    autoscrollRafRef.current = requestAnimationFrame(stepAutoscroll);
    // `autoscrollDelta` is a stable injected geometry helper, captured once;
    // adding it would restart the requestAnimationFrame loop on every render.
  }, [layoutMode, model]);

  /**
   * `onScroll`: the new window is painted in the handler itself.
   *
   * Not coalesced to a later frame, because a platform already delivers scroll
   * events at most once per frame — a second layer of coalescing only showed
   * the previous window for one more frame. The surface places the caret
   * again after this: it is drawn in view coordinates, and whether it hides
   * behind the pinned gutter depends on the scroll offset.
   */
  const handleScroll = useCallback(() => {
    syncView();
    scoreCanvas.paintNow();
    publishLayout();
  }, [scoreCanvas, syncView, publishLayout]);

  useEffect(() => {
    return () => {
      if (autoscrollRafRef.current !== null) {
        cancelAnimationFrame(autoscrollRafRef.current);
        autoscrollRafRef.current = null;
      }
      autoscrollPointRef.current = null;
    };
  }, []);

  /**
   * Size-driven redraw: when the sheet settles to its real size after an
   * async project load, or the window or a panel resizes, or the layers'
   * surfaces were made again, redraw the (now different) visible window.
   */
  const handleResize = useCallback(() => {
    syncView();
    scoreCanvas.paintNow();
    publishLayout();
  }, [scoreCanvas, syncView, publishLayout]);

  /*
    Reopening: which axes still wait to be placed, and where. Read once at
    mount: a later prop is not a request to jump. Page mode never scrolls
    sideways, so only the vertical axis waits there.
  */
  const restore = useRef<{
    vertical: boolean;
    horizontal: boolean;
    target: ScrollOffset | null | undefined;
  } | null>(
    initialScroll === undefined
      ? null
      : {
          vertical: true,
          horizontal: layoutMode === 'continuous',
          target: undefined,
        }
  );
  const initialScrollRef = useRef(initialScroll);
  const handleContentSize = useCallback(
    (size: { width: number; height: number }) => {
      const pending = restore.current;
      if (!pending) return;
      // The offset to reopen at, worked out the first time an axis needs it.
      const target = (): ScrollOffset | null => {
        if (pending.target === undefined) {
          pending.target =
            initialScrollRef.current ??
            scoreCanvas.followTarget(getMusicPosition().tick);
        }
        return pending.target;
      };
      const viewport = model.viewport();
      if (pending.vertical && size.height > 0) {
        pending.vertical = false;
        const top = Math.min(
          target()?.top ?? 0,
          Math.max(0, size.height - (viewport?.height ?? 0))
        );
        // Reported before it returns, so the canvas is told (`handleScroll`).
        if (top > 0) model.scrollTo({ top });
      }
      if (pending.horizontal && size.width > 0) {
        pending.horizontal = false;
        const left = Math.min(
          target()?.left ?? 0,
          Math.max(0, size.width - (viewport?.width ?? 0))
        );
        if (left > 0) model.scrollTo({ left });
      }
    },
    [scoreCanvas, model]
  );

  // Banked on the way out from the latest signal value, including a playback
  // scroll that did not produce a scroll event.
  const onLeaveScrollRef = useRef(onLeaveScroll);
  onLeaveScrollRef.current = onLeaveScroll;
  useEffect(
    () => () => onLeaveScrollRef.current?.({ ...model.scroll.get() }),
    [model]
  );

  /*
    The caret is the shared position, not a store field, so a browser test
    cannot reach it through the store; the surface's dev/e2e handle seeks
    through this.
  */
  const debugSeek = useCallback((tick: number) => {
    getMusicPositionSource().moveTo(tick);
  }, []);

  const handleClick = useCallback(
    (event: ScoreSurfacePointerEvent) => {
      /*
        A host that routes presses itself is handed the canvas's answer. A
        sheet with nothing listening (a read-only view) still moves the
        playhead to a tap where the sheet is a mouse surface
        (`model.tapSeeks`: Windows).
      */
      if (onPress) {
        onPress(
          scoreCanvas.hitTest(event.view),
          scoreCanvas.tickAt(event.view)
        );
        return;
      }
      if (!interactive) {
        const tick = model.tapSeeks() ? scoreCanvas.tickAt(event.view) : null;
        if (tick !== null) getMusicPositionSource().moveTo(tick);
        return;
      }
      if (lineDrawing) return;
      if (suppressNextClickRef.current) {
        suppressNextClickRef.current = false;
        return;
      }

      // Every question about where the click landed goes to the canvas, in view
      // coordinates — gutter first, then the measure-number band, then a note,
      // then a stave. What the click *does* is music_editing's
      // `routeScorePress`, shared with the native tap:
      //
      // - track gutter: active + selected, caret stays (not a timeline position);
      // - bar number: select that bar; Shift extends from the anchor (so "bars 3
      //   to 12" is two clicks), Cmd+Shift is the same bar on every track;
      // - Cmd anywhere else: select from the caret to the point *without* moving
      //   the caret, so one anchor extends repeatedly — to the canvas's `tickAt`
      //   for the point, which answers between systems where a hit has none;
      // - note: Shift toggles one note and leaves the caret; otherwise the whole
      //   chord is selected (one bounding box holds every note at that tick) and
      //   the caret aimed at it;
      // - stave: in note input, write the *sounding* pitch there (the drawn one
      //   has been through the display lenses); otherwise caret + active track,
      //   and the selection clears so the caret anchors the next range.
      const point = event.view;
      if (!point || !store.getState().score) return;
      measureAnchorRef.current = routeScorePress(
        store,
        scoreCanvas.hitTest(point),
        {
          shift: event.shiftKey,
          // Cmd on macOS, Ctrl elsewhere.
          mod: event.metaKey || event.ctrlKey,
          noteInput: store.getState().noteInput,
          pitchDisplay,
          anchor: measureAnchorRef.current,
          pointTick: scoreCanvas.tickAt(point),
        }
      );
    },
    [store, scoreCanvas, model, pitchDisplay, interactive, onPress, lineDrawing]
  );

  /**
   * Where a right-click opened the context menu, in viewport coordinates.
   * `null` when it is closed.
   */
  const [contextMenu, setContextMenu] = useState<{
    x: number;
    y: number;
  } | null>(null);
  const [goToBarOpen, setGoToBarOpen] = useState(false);
  /**
   * The bar a shift-extended measure selection grows from.
   *
   * A ref rather than state: it is read inside the click handler and changing
   * it must never re-render, which reading it from state would cause on every
   * gutter click.
   */
  const measureAnchorRef = useRef<number | null>(null);
  /**
   * Lyric entry in progress: the *active track's* notes in tick order, as they
   * were when entry began, and the note at or after the caret to start on — so
   * "start writing words here" means what it looks like. `beginLyricEntry`
   * (music_editing) decides both, and answers null with nothing to write under
   * or while the transport plays.
   */
  const [lyricEntry, setLyricEntry] = useState<{
    notes: NoteEvent[];
    startIndex: number;
  } | null>(null);
  const expectedLyricSelectionRef = useRef<readonly string[] | null>(null);

  const selectedLyricNotes = useMemo(() => {
    if (!score || sharedSelection.eventIds.length === 0) return [];
    const selected = sharedSelection.eventIds
      .map(id => findEvent(score, id))
      .filter(
        (event): event is NoteEvent => event !== null && isNoteEvent(event)
      );
    if (selected.length === 0) return [];
    const tracks = selected.map(note => findTrack(score, note.trackId));
    return tracks.every(
      track =>
        track !== null && isVocalInstrumentValue(String(track.midiProgram))
    )
      ? selected
      : [];
  }, [score, sharedSelection.eventIds]);

  useEffect(() => {
    if (lyricEntry === null) return;
    const selectedIds = sharedSelection.eventIds;
    const expectedIds = expectedLyricSelectionRef.current;
    const selectionIsExpected =
      expectedIds !== null &&
      expectedIds.length === selectedIds.length &&
      expectedIds.every((id, index) => id === selectedIds[index]);
    if (selectionIsExpected) return;
    if (selectedLyricNotes.length === 0) {
      expectedLyricSelectionRef.current = null;
      setLyricEntry(null);
      return;
    }
    expectedLyricSelectionRef.current = [...selectedIds];
    setLyricEntry({ notes: selectedLyricNotes, startIndex: 0 });
  }, [lyricEntry, selectedLyricNotes, sharedSelection.eventIds]);

  const beginLyricEntry = useCallback(() => {
    const entry = beginLyricEntryAt(store);
    if (entry) {
      expectedLyricSelectionRef.current = [...sharedSelection.eventIds];
      setLyricEntry({ notes: entry.notes, startIndex: entry.startIndex });
    }
  }, [sharedSelection.eventIds, store]);

  /**
   * Right-click selects what is under the pointer, then opens the menu on it
   * (`selectForContextMenu`, shared with the native long press).
   *
   * The menu names the object it acts on and Delete means three different edits
   * depending on which, so opening it over one thing while it targets another
   * is the one failure it must not have. Same hit test as an ordinary click —
   * track gutter, then measure gutter, then a note — so the two gestures cannot
   * come to disagree about what is where. A bare stave selects nothing: the menu
   * then acts on the selection already there.
   *
   * **A click inside an existing selection keeps it.** Right-clicking one of
   * four selected bars means "these four", not "this one"; narrowing to the
   * clicked object is the classic way a context menu throws away the selection
   * somebody just built.
   */
  const handleContextMenu = useCallback(
    (event: ScoreSurfacePointerEvent) => {
      const hit = scoreCanvas.hitTest(event.view);
      if (onLongPress) {
        onLongPress(hit);
        return;
      }
      if (!interactive) return;
      measureAnchorRef.current = selectForContextMenu(
        store,
        hit,
        measureAnchorRef.current
      );
      setContextMenu({ x: event.clientX, y: event.clientY });
    },
    [store, scoreCanvas, interactive, onLongPress]
  );

  /**
   * A pointer in content coordinates — view plus scroll — for what this view
   * draws itself in the scroll box's content (the drag box) and for anchoring a
   * gesture that must survive the box autoscrolling under it.
   */
  const pointFromEvent = useCallback(
    (event: ScoreSurfacePointerEvent): Point | null => {
      const view = event.view;
      if (!view) return null;
      const offset = model.scrollOffset();
      return { x: view.x + offset.left, y: view.y + offset.top };
    },
    [model]
  );

  /** Map a pointer to the stroke's original row and track, even over a note or another track. */
  const lineSampleAt = useCallback(
    (
      view: ViewPoint,
      gesture: NonNullable<typeof lineRef.current>
    ): LineSample | null => {
      const plan = scoreCanvas.plan;
      const box = model.scrollOffset();
      const stored = store.getState().score;
      if (!plan || !stored || !displayScore) return null;
      const system = plan.systems[gesture.systemIndex];
      const trackLayout = plan.trackLayouts.find(
        item => item.track.id === gesture.trackId
      );
      if (!system || !trackLayout) return null;
      const logicalY = (view.y + box.top) / zoom;
      if (logicalY < system.yTop || logicalY >= system.yBottom) return null;
      const firstMeasure = trackLayout.measures.find(item =>
        system.measureIndices.includes(item.measureIndex)
      );
      if (!firstMeasure) return null;
      const fixedY =
        (firstMeasure.box.y + firstMeasure.box.height / 2) * zoom - box.top;
      const tick = scoreCanvas.tickAt({ x: view.x, y: fixedY });
      if (tick === null || tick < gesture.samples[0]!.tick) return null;
      const measureIndex = trackLayout.measures.find(item => {
        const measure = stored.tracks.find(
          track => track.id === gesture.trackId
        )?.measures[item.measureIndex];
        return (
          measure &&
          tick >= measure.startTick &&
          tick < measure.startTick + measure.durationTicks
        );
      })?.measureIndex;
      const placement =
        measureIndex === undefined ? null : trackLayout.measures[measureIndex];
      if (
        measureIndex === undefined ||
        !placement ||
        !system.measureIndices.includes(measureIndex)
      )
        return null;
      const staveY = Math.max(
        placement.box.y + 0.01,
        Math.min(placement.box.y + placement.box.height - 0.01, logicalY)
      );
      const logicalX = (view.x + box.left) / zoom;
      const staveX = Math.max(
        placement.box.x + 0.01,
        Math.min(placement.box.x + placement.box.width - 0.01, logicalX)
      );
      const drawn = pitchAtStavePoint(plan, displayScore, {
        x: staveX,
        y: staveY,
      });
      if (!drawn || drawn.trackId !== gesture.trackId) return null;
      return {
        tick,
        pitch: soundingPitchForDrawn(
          stored,
          gesture.trackId,
          tick,
          drawn.pitch,
          pitchDisplay
        ),
        x: view.x + box.left,
        y: staveY * zoom,
      };
    },
    [model, scoreCanvas, store, displayScore, zoom, pitchDisplay]
  );

  const extendLine = useCallback(
    (view: ViewPoint) => {
      const gesture = lineRef.current;
      if (!gesture) return;
      const from = gesture.lastView;
      const distance = Math.hypot(view.x - from.x, view.y - from.y);
      const steps = Math.max(1, Math.ceil(distance / 3));
      for (let index = 1; index <= steps; index++) {
        const fraction = index / steps;
        const sample = lineSampleAt(
          {
            x: from.x + (view.x - from.x) * fraction,
            y: from.y + (view.y - from.y) * fraction,
          },
          gesture
        );
        if (sample) gesture.samples = reviseLine(gesture.samples, sample);
      }
      gesture.lastView = view;
      setLinePreview([...gesture.samples]);
    },
    [lineSampleAt]
  );

  /**
   * Escape abandons a stroke in progress, wherever the focus is: heard only
   * while line drawing is armed, and left to whatever else listens for it.
   */
  const cancelLine = useCallback(() => {
    if (!lineRef.current) return;
    lineRef.current = null;
    setLinePreview([]);
  }, []);
  useKeyboardShortcut('Escape', cancelLine, {
    enabled: lineDrawing,
    allowInInputs: true,
    preventDefault: false,
  });

  const handlePointerDown = useCallback(
    (event: ScoreSurfacePointerEvent) => {
      if (!interactive) return;
      if (event.button !== 0) return;
      // A browser may suppress the synthetic click after a drag. Clear the
      // previous gesture's suppression at the start of every new gesture so a
      // missing post-drag click cannot swallow the next real note click.
      suppressNextClickRef.current = false;
      // Every left press starts drag-tracking (no per-glyph DOM to exclude
      // any more): a press that never crosses DRAG_THRESHOLD stays a plain
      // click (handleClick runs; `suppressNextClickRef` is only set for
      // real drags), so note/measure clicks behave exactly as before.
      const point = pointFromEvent(event);
      const view = event.view;
      if (!point || !view) return;

      if (lineDrawing) {
        const current = store.getState();
        const plan = scoreCanvas.plan;
        const hit = scoreCanvas.hitTest(view);
        if (
          current.state === 'playing' ||
          !current.score ||
          !plan ||
          !hit ||
          (hit.kind !== 'note' && hit.kind !== 'stave')
        )
          return;
        const track = findTrack(current.score, hit.trackId);
        if (!track || isPercussionTrack(track)) return;
        const systemIndex = plan.systems.findIndex(system =>
          system.measureIndices.includes(hit.measureIndex)
        );
        if (systemIndex < 0) return;
        const gesture: NonNullable<typeof lineRef.current> = {
          trackId: hit.trackId,
          voiceIndex: current.activeVoiceIndex,
          systemIndex,
          samples: [
            {
              tick: hit.tick,
              pitch: { step: 'C' as const, accidental: 0 as const, octave: 4 },
              x: point.x,
              y: point.y,
            },
          ],
          lastView: view,
        };
        const sample = lineSampleAt(view, gesture);
        if (!sample) return;
        gesture.samples = [sample];
        lineRef.current = gesture;
        setLinePreview([sample]);
        return;
      }

      /*
        What the press starts is music_editing's (`startPointerGesture`, shared
        with the native app):

        - Option/Alt on a note is a **move** — checked before the pitch drag,
          because the same press on the same selected note would otherwise start
          one; the modifier is the whole disambiguation. It works on any note
          (an explicit modifier leaves no ambiguity with a box select) and, off
          the selection, selects the pressed chord first — only the selection,
          never the caret or the active track.
        - A press on the *one* selected note is a **pitch drag**. Requiring it
          to be selected first is what keeps an ordinary click-and-drag on the
          staff a box select. A rest has no pitch to drag.
        - Anything else is a **box**, additive with Shift; one that never
          crosses DRAG_THRESHOLD stays a plain click.
      */
      const gesture = startPointerGesture(store, scoreCanvas.hitTest(view), {
        alt: event.altKey,
        shift: event.shiftKey,
      });

      if (gesture.kind === 'move') {
        noteDragRef.current = {
          anchorId: gesture.anchorId,
          anchorTick: gesture.anchorTick,
        };
        setDropTargetBoth(null);
        return;
      }
      if (gesture.kind === 'pitchDrag') {
        pitchDragRef.current = {
          eventId: gesture.eventId,
          pitch: gesture.pitch,
          startY: point.y,
        };
        setPitchDragSteps(0);
        return;
      }
      dragStateRef.current = {
        start: point,
        moved: false,
        additive: gesture.additive,
      };
    },
    [
      pointFromEvent,
      scoreCanvas,
      setDropTargetBoth,
      interactive,
      lineDrawing,
      lineSampleAt,
      store,
    ]
  );

  const handlePointerMove = useCallback(
    (event: ScoreSurfacePointerEvent) => {
      if (lineRef.current) {
        const view = event.view;
        if (view) extendLine(view);
        return;
      }
      const noteDrag = noteDragRef.current;
      if (noteDrag) {
        const point = pointFromEvent(event);
        const currentScore = store.getState().score;
        // Read from the canvas at the moment of the move, not from a plan
        // captured when this handler was built: the canvas's plan is the one
        // the page is drawn against right now.
        const plan = scoreCanvas.plan;
        if (!point || !plan || !currentScore) return;
        // Recomputed per move but only re-renders the indicator when the
        // resolved track or tick actually changes; it never touches the score,
        // so nothing relayouts.
        setDropTargetBoth(
          resolveDrop(
            plan,
            currentScore,
            noteDrag,
            point,
            ticksFor(snapGrid, currentScore.ppq)
          )
        );
        return;
      }

      const pitchDrag = pitchDragRef.current;
      if (pitchDrag) {
        const point = pointFromEvent(event);
        const currentScore = store.getState().score;
        if (!point || !currentScore) return;
        const note = findEvent(currentScore, pitchDrag.eventId);
        const track = note ? findTrack(currentScore, note.trackId) : null;
        // Only re-renders when the step count actually changes -- about ten
        // times in a drag, not once per pointermove.
        setPitchDragSteps(
          // The pixels-per-staff-position is the RENDERER's fact, so the
          // renderer's constant is passed in rather than the editing engine
          // importing a drawing package it must not depend on.
          boundedPitchDragSteps(
            track,
            pitchDrag.pitch,
            stepsForDrag(
              point.y - pitchDrag.startY,
              zoom,
              STAVE_POSITION_HEIGHT
            )
          )
        );
        return;
      }

      const drag = dragStateRef.current;
      if (!drag) return;
      const point = pointFromEvent(event);
      if (!point) return;
      if (!drag.moved) {
        const dx = Math.abs(point.x - drag.start.x);
        const dy = Math.abs(point.y - drag.start.y);
        if (dx > DRAG_THRESHOLD || dy > DRAG_THRESHOLD) drag.moved = true;
      }
      if (!drag.moved) return;
      setDragBox(boxFromPoints(drag.start, point));

      autoscrollPointRef.current = event.view;
      if (autoscrollRafRef.current === null) {
        autoscrollRafRef.current = requestAnimationFrame(stepAutoscroll);
      }
    },
    // Deps are narrow on purpose: anything read in here that changes per frame
    // goes through a ref (`pitchDragRef`, `dropTargetRef`). Listing the rule's
    // suggestions captures a stale value instead — that shipped as a bug once,
    // and only the e2e caught it.
    [
      pointFromEvent,
      stepAutoscroll,
      scoreCanvas,
      snapGrid,
      setDropTargetBoth,
      extendLine,
    ]
  );

  const handlePointerUp = useCallback(
    (event: ScoreSurfacePointerEvent) => {
      const line = lineRef.current;
      if (line) {
        const view = event.view;
        if (view) extendLine(view);
        lineRef.current = null;
        setLinePreview([]);
        suppressNextClickRef.current = true;
        const current = store.getState();
        const track = current.score && findTrack(current.score, line.trackId);
        if (current.state !== 'playing' && current.score && track) {
          const notes = lineNotes(line.samples, current.score, track);
          commitLineDrawing(store, line.trackId, line.voiceIndex, notes);
        }
        return;
      }
      const noteDrag = noteDragRef.current;
      if (noteDrag) {
        noteDragRef.current = null;
        const target = dropTargetRef.current;
        setDropTargetBoth(null);

        const state = store.getState();
        const anchor = state.score
          ? findEvent(state.score, noteDrag.anchorId)
          : null;
        const fromTrackId =
          anchor && isNoteEvent(anchor) ? anchor.trackId : null;
        const ids = state.selection.eventIds;
        // A drop that changes neither track nor tick is not worth an undo entry.
        const changed =
          target !== null &&
          (target.deltaTicks !== 0 || target.trackId !== fromTrackId);

        if (target && changed && ids.length > 0) {
          suppressNextClickRef.current = true;
          // One command for the whole gesture, so undo restores both the
          // source and the destination in a single step.
          relocateNotes(store, [...ids], {
            targetTrackId: target.trackId,
            deltaTicks: target.deltaTicks,
            // Read at the point of writing, like chord entry and paste: stack
            // on a part that cannot play a chord is replace.
            collision: collisionForEditMode(
              selectEffectiveEditMode(store.getState())
            ),
          });
        }
        return;
      }

      const pitchDrag = pitchDragRef.current;
      if (pitchDrag) {
        const steps = pitchDragSteps;
        pitchDragRef.current = null;
        setPitchDragSteps(0);
        if (steps !== 0) {
          // One command for the whole gesture, so undo restores the pitch the
          // note had before the drag rather than stepping back through it.
          suppressNextClickRef.current = true;
          commitPitchDrag(store, pitchDrag.eventId, pitchDrag.pitch, steps);
        }
        return;
      }

      const drag = dragStateRef.current;
      if (!drag) return;
      stopAutoscroll();

      if (drag.moved) {
        suppressNextClickRef.current = true;
        const view = event.view;
        if (view) {
          const box = model.scrollOffset();
          // The press was anchored in content coordinates so an autoscroll
          // during the drag could not move it; it goes back to view
          // coordinates against the scroll as it is now, which is the scroll
          // the canvas holds.
          const start = {
            x: drag.start.x - box.left,
            y: drag.start.y - box.top,
          };
          // Replaces the selection, or joins it with Shift; leaves the caret
          // and the active track alone — a box is about which notes.
          applyBoxSelection(
            store,
            scoreCanvas.noteIdsInRect(start, view),
            drag.additive
          );
        }
      }

      setDragBox(null);
      dragStateRef.current = null;
    },
    [
      scoreCanvas,
      model,
      store,
      stopAutoscroll,
      pitchDragSteps,
      setDropTargetBoth,
      extendLine,
    ]
  );

  /**
   * A cancelled pointer (touch takeover, alt-tab, the browser stealing
   * capture) must not leave the autoscroll loop running against a stale
   * pointer position — that would scroll forever with no way to stop it.
   * Drops the drag without committing any selection.
   */
  const handlePointerCancel = useCallback(() => {
    lineRef.current = null;
    setLinePreview([]);
    stopAutoscroll();
    setDragBox(null);
    dragStateRef.current = null;
  }, [stopAutoscroll]);

  /*
    The line being drawn, as strokes over the sheet in content coordinates:
    one thick bar and a dot per note it would become, under the freehand
    line itself.
  */
  const lineStrokes = useMemo<ScoreSurfaceStroke[]>(() => {
    if (linePreview.length === 0) return [];
    const notes = linePreviewNotes.map((note): ScoreSurfaceStroke => {
      const start =
        linePreview.find(sample => sample.tick >= note.startTick) ??
        linePreview[0]!;
      const end =
        [...linePreview]
          .reverse()
          .find(sample => sample.tick <= note.endTick) ??
        linePreview[linePreview.length - 1]!;
      const middle =
        linePreview.find(
          sample => sample.tick >= (note.startTick + note.endTick) / 2
        ) ?? start;
      return {
        points: [
          { x: start.x, y: middle.y },
          { x: Math.max(start.x + 4, end.x), y: middle.y },
        ],
        color: renderTheme.noteSelected,
        width: 8,
        opacity: 0.55,
        dot: 5,
      };
    });
    return [
      ...notes,
      {
        points: linePreview.map(sample => ({ x: sample.x, y: sample.y })),
        color: renderTheme.noteSelected,
        width: 3,
        opacity: 0.8,
      },
    ];
  }, [linePreview, linePreviewNotes, renderTheme]);

  return (
    <Box className='flex h-full min-h-0 flex-col'>
      {chrome && !readOnly && (
        <>
          <ChoiceDialog
            open={clipboard.pendingCut}
            title={t('editor.cutTitle')}
            message={t('editor.cutMessage')}
            choices={[
              {
                value: 'silence' as const,
                label: t('editor.leaveSilence'),
                detail: t('editor.leaveSilenceDetail'),
                primary: true,
              },
              {
                value: 'close' as const,
                label: t('editor.closeGap'),
                detail: t('editor.closeGapDetail'),
              },
            ]}
            onChoose={clipboard.resolveCut}
            onCancel={clipboard.cancel}
          />
          <ChoiceDialog
            open={clipboard.pendingPaste}
            title={t('editor.pasteTitle')}
            message={t('editor.pasteMessage')}
            choices={[
              {
                value: 'replace' as const,
                label: t('replace.action'),
                detail: t('editor.replaceDetail'),
                primary: true,
              },
              {
                value: 'insert' as const,
                label: t('editor.insert'),
                detail: t('editor.insertDetail'),
              },
            ]}
            onChoose={clipboard.resolvePaste}
            onCancel={clipboard.cancel}
          />
          {contextMenu ? (
            <ScoreContextMenu
              x={contextMenu.x}
              y={contextMenu.y}
              model={scoreContextMenuModel({
                selection,
                clipboard: store.getState().clipboard,
                playing: store.getState().state === 'playing',
                score,
              })}
              onClose={() => setContextMenu(null)}
              // Re-checked against the store as it is now, so an entry chosen after
              // the transport started is refused rather than trusted to the flag.
              // Cut and paste ask the same question the shortcuts do.
              onAction={action => {
                runScoreContextAction(store, action, {
                  requestCut: clipboard.requestCut,
                  requestPaste: clipboard.requestPaste,
                });
              }}
            />
          ) : null}
          {lyricEntry !== null && selectedLyricNotes.length > 0 ? (
            <LyricEntryBar
              store={store}
              notes={lyricEntry.notes}
              startIndex={lyricEntry.startIndex}
              onSelectNote={noteId => {
                expectedLyricSelectionRef.current = [noteId];
                store.getState().setSelection({
                  eventIds: [noteId],
                  measureIds: [],
                  trackIds: [],
                });
              }}
              onClose={() => setLyricEntry(null)}
            />
          ) : null}
          <GoToBarDialog
            open={goToBarOpen}
            barCount={barCount(score)}
            onClose={() => setGoToBarOpen(false)}
            onGo={text => goToBarFromInput(store, text)}
          />
          <InsertBarsDialog
            open={insertBarsOpen}
            onClose={() => setInsertBarsOpen(false)}
            submitting={insertBarsPending}
            onSubmit={result => void insertBars(result)}
          />
          <EditorToolbar
            store={store}
            lineDrawing={lineDrawing}
            onLineDrawingChange={on => {
              lineRef.current = null;
              setLinePreview([]);
              setLineDrawing(on);
            }}
            onEnterLyrics={beginLyricEntry}
            onGoToBar={() => setGoToBarOpen(true)}
            onAddMeasure={() => setInsertBarsOpen(true)}
            layoutMode={layoutMode}
            onLayoutModeChange={setLayoutMode}
            inspectorOpen={inspectorOpen}
            onToggleInspector={onToggleInspector}
            onGenerateTrack={() => setGenerateTrackOpen(true)}
            onVoiceTranscriptionJob={onVoiceTranscriptionJob}
            renderVoiceRecord={renderVoiceRecord}
          />

          <GenerateTrackDialog
            open={generateTrackOpen}
            pending={generateTrackPending}
            estimatedCredits={score ? estimateGenerateTrackCredits(score) : 0}
            store={store}
            onGenerate={(prompt, instrument, variant) =>
              void generateTrack(prompt, instrument, variant)
            }
            onClose={() => setGenerateTrackOpen(false)}
          />
        </>
      )}
      <ScoreSurfaceView
        model={model}
        layoutMode={layoutMode}
        // The canvas's own content size, copied back after it laid out (see
        // `layout`): never the plan's size times zoom worked out here.
        contentSize={layout}
        caretColor={renderTheme.caret}
        rightInset={rightInset}
        {...(libraryCopy
          ? {
              label: t('editor.scoreNotation', {
                summary: selectionSummaryLabel(
                  selection,
                  libraryCopy.selection(),
                  selectionRegenerated
                ),
              }),
            }
          : {})}
        crosshair={lineDrawing}
        strokes={lineStrokes}
        onScroll={handleScroll}
        onResize={handleResize}
        onContentSize={handleContentSize}
        {...(onViewportHeight ? { onViewportHeight } : {})}
        // A sheet nobody listens to takes no press: a read-only page keeps
        // the browser's own context menu, and a tap does nothing there but
        // on the one platform where it seeks.
        {...(onPress || interactive || model.tapSeeks()
          ? { onClick: handleClick }
          : {})}
        {...(onLongPress || interactive
          ? { onLongPress: handleContextMenu }
          : {})}
        {...(interactive && pointerGestures
          ? {
              onPointerDown: handlePointerDown,
              onPointerMove: handlePointerMove,
              onPointerUp: handlePointerUp,
              onPointerCancel: handlePointerCancel,
            }
          : {})}
        {...(caret ? { caret } : {})}
        {...(debugHandle ? { debugHandle } : {})}
        debugSeek={debugSeek}
      >
        {dragBox && (
          <Region
            testID='drag-selection-box'
            style={{
              left: dragBox.x,
              top: dragBox.y,
              width: dragBox.width,
              height: dragBox.height,
            }}
            className='pointer-events-none absolute border border-dashed border-primary bg-primary/10'
          />
        )}
        {dropTarget && layoutPlan && (
          <DropIndicator plan={layoutPlan} target={dropTarget} zoom={zoom} />
        )}
      </ScoreSurfaceView>
    </Box>
  );
}

/**
 * Where an Option+drag would land: the target stave tinted.
 *
 * Deliberately not a preview of the notes themselves. Splicing notes into
 * another track's measures changes those measures' contents and forces a full
 * relayout — the per-frame cost the playback work exists to avoid. This draws
 * from geometry the plan already has, and never touches the score.
 */
function DropIndicator({
  plan,
  target,
  zoom,
}: {
  plan: LayoutPlan;
  target: DropTarget;
  zoom: number;
}) {
  const trackLayout = plan.trackLayouts.find(
    t => t.track.id === target.trackId
  );
  const box = trackLayout?.measures[0]?.box;
  if (!box) return null;

  return (
    <Region
      testID='drop-indicator'
      aria-hidden
      className='pointer-events-none absolute bg-primary/15 ring-1 ring-primary'
      style={{
        left: box.x * zoom,
        top: box.y * zoom,
        width: box.width * zoom,
        height: box.height * zoom,
      }}
    />
  );
}
