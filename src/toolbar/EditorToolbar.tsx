/**
 * The score editor's editing bar (spec §6 editor region, §7 editing
 * operations), one component for the web and React Native.
 *
 * The controls, in music_types' `TOOLBAR_CONTROLS` order: tracks (add a
 * track, with line drawing and voice recording beside it), the note value
 * with its dotted/triplet modifiers, accidentals, articulation and ornament
 * with the tie beside them, the edit modes and everything that writes or
 * marks a note (insert note, slur, hairpins, arpeggio, beams, fermata, note
 * input, insert rest), quantize, voice, then the rare actions behind a menu.
 * Zoom, layout, track info, pitch display and the inspector toggle follow,
 * set apart because they change how you look at the score rather than the
 * score itself.
 *
 * **Each control is defined once and arranged three ways:**
 *
 * - the web: one row that scrolls and never wraps (this app is bounded to the
 *   viewport, and a wrapping bar grows without limit as the window narrows),
 *   with the view controls and the inspector toggle pinned outside the
 *   scroller so they stay reachable;
 * - React Native, wide: every control inline, wrapping to a second row only
 *   where it has to;
 * - React Native, compact (always on a phone, and a narrow tablet/desktop
 *   window): the note-entry essentials on the bar and the rest in a "more
 *   tools" sheet, a row per group.
 *
 * **Several choices are a picker, not a row of chips**: six note values, five
 * accidentals, the articulations, the ornaments and the quantize grids are
 * each a `ToolbarSelect` with one glyph on the trigger and the words in the
 * menu. Five near-identical marks are unreadable as a row of 18px glyphs.
 * A picker that *applies* (articulation, accidental) holds no value.
 *
 * **Every action and every enable rule is music_editing's**
 * (`chooseDuration`, `toggleTie`, `selectToolbarAvailability`, …): a control
 * that invites a press and does nothing is worse than one plainly
 * unavailable, and the rules about a score belong in the library, not in a
 * bar. This file decides only what is offered, in what order.
 *
 * Every interactive control carries an accessible name (spec §27).
 *
 * Copy, Cut, Paste and Delete are not here: they act on something already
 * selected and a permanently visible button cannot name its subject. They
 * live on the score's own context menu; the keyboard shortcuts are unchanged.
 *
 * What differs per platform, beyond the arrangement:
 *
 * - **Add track** is a menu on the web and a prompt on React Native (the two
 *   answers each with a line of explanation); the answers are
 *   `addTrackChoices` either way.
 * - **Go to bar / insert bars**: the web host owns those dialogs and passes
 *   `onGoToBar` / `onAddMeasure`; on React Native the bar opens its own,
 *   unless the host passes a handler.
 * - **Track info and the pitch-display choice** are device prefs. The web's
 *   app-wide store carries them; a host whose editing stores are per document
 *   passes its `devicePrefs` store, and they are read and written there.
 */
import {
  useCallback,
  useMemo,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from 'react';
import { Box, Text, Tooltip } from '@sudobility/ui/components';
import {
  addTrackChoices,
  changeAccidental,
  changeArticulation,
  changeBeam,
  changeOrnament,
  chooseDuration,
  chooseEditMode,
  editModeHintKey,
  goToBarFromInput,
  insertBlankMeasuresAtCaret,
  insertDefaultNoteAtCaret,
  insertRestAtSelection,
  quantizeSelectionToGrid,
  runAddTrackChoice,
  runMoreAction,
  selectEffectiveEditMode,
  selectSelectedNotes,
  selectSelectedTrack,
  selectToolbarAvailability,
  toggleArpeggiate,
  toggleFermata,
  toggleHairpin,
  toggleSlur,
  toggleTie,
  voiceHintKey,
  zoomIn,
  zoomOut,
} from '@sudobility/music_editing';
import {
  ACCIDENTAL_ICON,
  ACCIDENTAL_OPTIONS,
  ARTICULATION_OPTIONS,
  BASE_DURATIONS,
  DURATION_ICON,
  EDIT_MODE_OPTIONS,
  EDITOR_MORE_ACTIONS,
  EDITOR_VOICE_COUNT,
  NO_MARK,
  ORNAMENT_OPTIONS,
  QUANTIZE_GRIDS,
  QUANTIZE_GRID_SHORT,
  barCount as scoreBarCount,
  durationDisplay,
  durationParts,
  isPercussionTrack,
  isVocalInstrumentValue,
  withBase,
  withModifier,
} from '@sudobility/music_types';
import type {
  Accidental,
  AddTrackChoice,
  Articulation,
  BaseDuration,
  EditorMoreAction,
  LayoutMode,
  NotationIconName,
  Ornament,
  QuantizeGrid,
} from '@sudobility/music_types';
import { useAppStore } from '@sudobility/music_lib';
import type {
  DevicePrefsStore,
  DocumentStore,
  EditorStoreApi,
} from '@sudobility/music_lib';
import {
  BarDivider,
  ControlsSheet,
  IS_WEB,
  IconButton,
  Region,
  ToolbarSelect,
  useContainerSize,
} from '../controls';
import type { ControlRow, ToolbarOption } from '../controls';
import { ChoiceDialog, GoToBarDialog, InsertBarsDialog } from '../dialogs';
import type { InsertBarsDialogResult } from '../dialogs';
import { usePendingAction } from '../hooks/usePendingAction';
import { useT } from '../host';
import { NotationIcon } from '../icons/NotationIcon';
import { ToneIcon } from '../icons/ToneIcon';
import { useBarsCompact } from '../layout/useBarsCompact';
import { Glyph } from '../icons/Glyph';
import type { GlyphPaint, GlyphShape } from '../icons/Glyph';

/** The store the bar edits: the web's app-wide store, or one document's. */
export type EditorToolbarStore = EditorStoreApi | DocumentStore;

/** A document as the React Native apps hold one: an id and its own store. */
export type EditorToolbarDocument = {
  readonly id: string;
  readonly store: DocumentStore;
};

export type VoiceTranscriptionJobHandler = (
  projectId: string,
  cancel: () => void,
  progress?: {
    stage: 'plan' | 'part' | 'section' | 'chunk';
    label: string;
    done: number;
    total: number;
  }
) => void;

export type EditorToolbarProps = {
  /**
   * The store the bar reads and edits. Defaults to `document.store` when a
   * document is given, else to the app-wide singleton (`useAppStore`); tests
   * inject an isolated one.
   */
  store?: EditorToolbarStore;
  /**
   * The document being edited, for a host whose stores are per document. Its
   * store is the bar's (unless `store` is given), and it is handed back to
   * `renderVoiceRecord`.
   */
  document?: EditorToolbarDocument;
  layoutMode: LayoutMode;
  onLayoutModeChange: (mode: LayoutMode) => void;
  /** Whether the inspector is showing. */
  inspectorOpen?: boolean;
  /**
   * The same thing under the React Native library's earlier name.
   * `inspectorOpen` wins when both are given.
   *
   * @deprecated Pass `inspectorOpen`.
   */
  inspectorVisible?: boolean;
  /**
   * Shows or hides the inspector. Omitted when the bar is rendered without a
   * surrounding layout, in which case no toggle shows.
   */
  onToggleInspector?: () => void;
  /**
   * Asks the server for one more track. Beside Add Track: both add a part,
   * and the only difference is who writes the notes. Omitted, the answer is
   * offered disabled, so the menu keeps its shape.
   */
  onGenerateTrack?: () => void;
  onVoiceTranscriptionJob?: VoiceTranscriptionJobHandler;
  /**
   * Opens the host's Go to bar prompt. Omitted, React Native opens the bar's
   * own; the web (whose host owns its dialogs) does nothing.
   */
  onGoToBar?: () => void;
  /** Opens the host's add/insert-bars form. Omitted: as `onGoToBar`. */
  onAddMeasure?: () => void;
  /** Starts lyric entry on the active track. Omitted in isolation tests. */
  onEnterLyrics?: () => void;
  /**
   * Starts AI generation for the bars the bar's own insert form just
   * inserted (and selected). Answers once the job has been posted; the form
   * waits on it with its button spinning.
   */
  onGenerateInsertedBars?: () => void | Promise<void>;
  /**
   * Line drawing (draw a melody left to right): whether it is on, and how to
   * switch it. The toggle shows only for a host that passes the handler,
   * since it needs a score gesture the host provides.
   */
  lineDrawing?: boolean;
  onLineDrawingChange?: (on: boolean) => void;
  /**
   * The device-prefs store, for a host whose editing stores are per
   * document: the track-info and pitch-display toggles read and write it.
   * Omitted, they are the store's own (`trackInfo`, `setPitchDisplay`).
   */
  devicePrefs?: DevicePrefsStore;
  /**
   * Renders the microphone/voice-record control, injected by the host.
   *
   * Recording is the platform's recorder plus the app's transcription
   * service, so it stays in the app. The bar hands this render-prop the
   * store (and the document, when it was given one), the bar's button
   * classes on the web (empty on React Native, whose button sizes itself)
   * and the start/transcription handlers, so the injected button matches the
   * bar and sits in the right place.
   */
  renderVoiceRecord?: (opts: {
    store: EditorToolbarStore;
    document?: EditorToolbarDocument;
    className: string;
    iconClassName: string;
    onStart: () => void;
    onTranscriptionJob: VoiceTranscriptionJobHandler | undefined;
  }) => ReactNode;
};

/**
 * What the bar reads and calls on its store beyond music_editing's own
 * state: both stores carry these; only the app-wide one carries the device
 * prefs (`trackInfo`, the setters), which a per-document host passes apart.
 */
type ToolbarState = Parameters<typeof selectToolbarAvailability>[0] & {
  zoom: number;
  setZoom: (zoom: number) => void;
  noteInput: boolean;
  setNoteInput: (on: boolean) => void;
  pitchDisplay: 'written' | 'concert';
  activeVoiceIndex: number;
  setActiveVoice: (index: number) => void;
  trackInfo?: TrackInfoMode;
  setTrackInfo?: (value: TrackInfoMode) => void;
  setPitchDisplay?: (value: 'written' | 'concert') => void;
};

/** How much of the track-info column is drawn: a device pref. */
type TrackInfoMode = ReturnType<DevicePrefsStore['getState']>['trackInfo'];

type ToolbarStoreApi = {
  <U>(selector: (state: ToolbarState) => U): U;
  getState: () => ToolbarState;
  subscribe: (listener: () => void) => () => void;
};

/**
 * The words each quantize grid is spelled out as in the menu. The grids and
 * the short "1/16" the trigger shows are music_types'. A `Record`, so a fifth
 * grid fails to compile here.
 */
const QUANTIZE_GRID_LABEL_KEY: Record<QuantizeGrid, string> = {
  quarter: 'importMidi.gridQuarter',
  eighth: 'importMidi.gridEighth',
  sixteenth: 'importMidi.gridSixteenth',
  thirtysecond: 'importMidi.gridThirtySecond',
};

/** The web bar's control classes, handed to the injected voice-record button. */
const WEB_TOGGLE_CLASS =
  'h-8 min-h-8 text-foreground inline-flex items-center gap-1 px-2 py-0 text-sm leading-none aria-pressed:bg-primary aria-pressed:text-primary-foreground aria-pressed:hover:opacity-90';
const WEB_GLYPH_CLASS = 'size-[18px] shrink-0';

/**
 * A select trigger that is one square glyph: the web trigger's own chevron
 * is hidden, and the box is the icon controls'. React Native's trigger is
 * already the bar's button.
 */
const SQUARE_TRIGGER_CLASS =
  'w-8 shrink-0 justify-center p-0 [&>svg:last-child]:hidden';

/** The line-drawing toggle's glyph: one stroke, a melody's contour. */
const LINE_DRAWING_SHAPES: readonly GlyphShape[] = [
  { kind: 'path', d: 'M3 17 C7 17 7 6 12 6 S17 18 21 7' },
];
const LINE_DRAWING_PAINT: GlyphPaint = {
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 2,
  strokeLinecap: 'round',
};

export function EditorToolbar({
  store: storeProp,
  document,
  layoutMode,
  onLayoutModeChange,
  inspectorOpen,
  inspectorVisible: inspectorVisibleLegacy,
  onToggleInspector,
  onGoToBar,
  onAddMeasure,
  onEnterLyrics,
  onGenerateTrack,
  onGenerateInsertedBars,
  onVoiceTranscriptionJob,
  lineDrawing = false,
  onLineDrawingChange,
  devicePrefs,
  renderVoiceRecord,
}: EditorToolbarProps) {
  const t = useT();
  const hostStore: EditorToolbarStore =
    storeProp ?? document?.store ?? useAppStore;
  // One structural view of either store (see `ToolbarState`).
  const store = hostStore as unknown as ToolbarStoreApi;
  // music_editing's actions take the store as it is.
  const editing = hostStore as EditorStoreApi;
  const inspectorVisible = inspectorOpen ?? inspectorVisibleLegacy ?? false;

  const score = store(s => s.score);
  const snapGrid = store(s => s.snapGrid);
  const selectedNotes = store(selectSelectedNotes);
  /**
   * What the one duration control shows: the armed length with nothing
   * selected, the selection's own length when they agree, "…" when they do
   * not.
   */
  const durationShown = useMemo(
    () => durationDisplay(selectedNotes, score?.ppq ?? 480, snapGrid),
    [selectedNotes, score?.ppq, snapGrid]
  );
  const pitchDisplay = store(s => s.pitchDisplay);
  const activeVoiceIndex = store(s => s.activeVoiceIndex);
  const activeTrack = store(selectSelectedTrack);
  /*
    Which controls can be used right now. Content is refused while the
    transport plays, so the selection-only controls are off with nothing
    selected and every content control is off while playing; the duration
    control stays live then, since it also arms the next note.

    Reference-stable while no answer changes, so this re-renders on a
    transition only: not one of the high-frequency reads that must stay out of
    a component's top level.
  */
  const available = store(selectToolbarAvailability);
  const lyricsDisabled =
    !available.enterLyrics ||
    activeTrack === null ||
    !isVocalInstrumentValue(String(activeTrack.midiProgram));
  /*
    The mode a write will actually use. Stack on a part that cannot play a
    chord reads as replace (asked through the *track*, because a drum track's
    program is a kit: Brush sits at 40, the Violin address).

    Only shown, never written back: chord entry and paste read the same
    selector at the point of writing, so the stored choice stays the person's
    and switching back to a piano gives stack back.
  */
  const effectiveEditMode = store(selectEffectiveEditMode);
  const zoom = store(s => s.zoom);
  const noteInput = store(s => s.noteInput);

  // Track info is a device pref: the per-document host's prefs store when it
  // passes one, else the store's own.
  const subscribeTrackInfo = useCallback(
    (onChange: () => void) =>
      devicePrefs ? devicePrefs.subscribe(onChange) : store.subscribe(onChange),
    [devicePrefs, store]
  );
  const readTrackInfo = (): TrackInfoMode =>
    (devicePrefs
      ? devicePrefs.getState().trackInfo
      : store.getState().trackInfo) ?? 'full';
  const trackInfo = useSyncExternalStore(
    subscribeTrackInfo,
    readTrackInfo,
    readTrackInfo
  );
  const setTrackInfo = (value: TrackInfoMode): void => {
    if (devicePrefs) devicePrefs.getState().setTrackInfo(value);
    else store.getState().setTrackInfo?.(value);
  };
  const setPitchDisplay = (value: 'written' | 'concert'): void => {
    if (devicePrefs) devicePrefs.getState().setPitchDisplay(value);
    else store.getState().setPitchDisplay?.(value);
  };

  // React Native: the bar collapses to the note-entry essentials plus a "…"
  // sheet in a compact window, measured from the bar's own width so it
  // follows a window resize rather than being decided by the device.
  const { size: barSize, onSize: onBarSize } = useContainerSize();
  const compact = useBarsCompact(barSize.width);
  const [moreToolsOpen, setMoreToolsOpen] = useState(false);
  const [quantizeGrid, setQuantizeGrid] = useState<QuantizeGrid>('sixteenth');
  // React Native owns these prompts; the web host owns its dialogs.
  const ownsDialogs = !IS_WEB;
  const [goToBarOpen, setGoToBarOpen] = useState(false);
  const [addTrackOpen, setAddTrackOpen] = useState(false);
  const [insertBarsOpen, setInsertBarsOpen] = useState(false);
  // Insert-and-generate and Quantize both answer later than the press; each
  // spins on its own control and refuses a second press meanwhile.
  const inserting = usePendingAction();
  const quantizing = usePendingAction();

  // music_types' count, so this and every other surface agree on which
  // track's grid is the score's.
  const barCount = scoreBarCount(score);
  const zoomLabel = `${Math.round(zoom * 100)}%`;

  const durationOptions: ToolbarOption[] = BASE_DURATIONS.map(value => ({
    value,
    label: t(`duration.${value}`),
    icon: DURATION_ICON[value],
  }));
  /*
    The values and their copy keys come from music_types, so a sixth
    accidental reaches this bar without anybody editing it.
  */
  const accidentalOptions: ToolbarOption[] = ACCIDENTAL_OPTIONS.map(option => ({
    value: String(option.value),
    label: t(option.labelKey),
    icon: ACCIDENTAL_ICON[option.value],
  }));
  const articulationOptions: ToolbarOption[] = ARTICULATION_OPTIONS.map(
    option => ({ value: option.value, label: t(option.labelKey) })
  );
  const ornamentOptions: ToolbarOption[] = ORNAMENT_OPTIONS.map(option => ({
    value: option.value,
    label: t(option.labelKey),
  }));
  /*
    The web menu spells each grid out ("Sixteenth") and shows the short form
    on the trigger. React Native's sheet row carries both, so the row and the
    glyph it sets can be told to be the same thing.
  */
  const quantizeOptions: ToolbarOption[] = QUANTIZE_GRIDS.map(grid => ({
    value: grid,
    label: IS_WEB
      ? t(QUANTIZE_GRID_LABEL_KEY[grid])
      : `${QUANTIZE_GRID_SHORT[grid]} — ${t(QUANTIZE_GRID_LABEL_KEY[grid])}`,
  }));
  /*
    The rare ones live behind a menu: each is a real action, but none is
    reached often enough to be worth permanent width. Which entries, in what
    order and when each is available are music_editing's, and `runMoreAction`
    re-checks as it runs, because a menu can outlive the moment the transport
    started under it.
  */
  const moreOptions: ToolbarOption[] = EDITOR_MORE_ACTIONS.map(action => ({
    value: action.value,
    label: t(action.labelKey),
    ...(action.value === 'enter-lyrics'
      ? lyricsDisabled
        ? { disabled: true }
        : {}
      : available[action.control]
        ? {}
        : { disabled: true }),
  }));
  const trackChoices = addTrackChoices({
    canGenerate: onGenerateTrack !== undefined,
  });

  const goToBar =
    onGoToBar ?? (ownsDialogs ? () => setGoToBarOpen(true) : undefined);
  const addMeasure =
    onAddMeasure ?? (ownsDialogs ? () => setInsertBarsOpen(true) : undefined);
  const handleMoreAction = (value: string): void => {
    runMoreAction(editing, value as EditorMoreAction, {
      ...(goToBar ? { goToBar } : {}),
      ...(onEnterLyrics ? { enterLyrics: onEnterLyrics } : {}),
      ...(addMeasure ? { addMeasure } : {}),
    });
  };
  const handleAddTrackChoice = (choice: string): void => {
    runAddTrackChoice(editing, choice as AddTrackChoice, {
      ...(onGenerateTrack ? { generateTrack: onGenerateTrack } : {}),
    });
  };

  const insertBars = (result: InsertBarsDialogResult): void =>
    void inserting.run(async () => {
      try {
        const inserted = insertBlankMeasuresAtCaret(
          editing,
          result.count,
          result.position
        );
        if (!inserted || !result.generate || !onGenerateInsertedBars) return;
        const nextScore = editing.getState().score;
        const measureIds =
          nextScore?.tracks.flatMap(track =>
            track.measures
              .slice(inserted.startIndex, inserted.startIndex + inserted.count)
              .map(measure => measure.id)
          ) ?? [];
        editing.getState().selectMeasures(measureIds);
        await onGenerateInsertedBars();
      } finally {
        setInsertBarsOpen(false);
      }
    });

  // --- the controls, each defined once ------------------------------------

  /*
    Tracks first: adding a part, before anything that acts within one. There
    is no track picker here: pressing a staff makes its track the active one.
  */
  const addTrackControl = IS_WEB ? (
    <ToolbarSelect
      label={t('editor.addTrack')}
      tooltipPlacement='bottom'
      options={trackChoices.map(choice => ({
        value: choice.value,
        label: t(choice.labelKey),
        ...(choice.disabled ? { disabled: true } : {}),
      }))}
      disabled={!available.addTrack}
      onChange={handleAddTrackChoice}
    >
      <ToneIcon name='plus' />
    </ToolbarSelect>
  ) : (
    <IconButton
      label={t('editor.addTrack')}
      disabled={!available.addTrack}
      onClick={() => setAddTrackOpen(true)}
    >
      <ToneIcon name='plus' />
    </IconButton>
  );
  const lineDrawingControl = onLineDrawingChange ? (
    <IconButton
      label={t('editor.lineDrawing')}
      hint={t('editor.lineDrawingHint')}
      tooltipPlacement='bottom'
      shape={IS_WEB ? 'text' : 'icon'}
      pressed={lineDrawing}
      disabled={
        !available.noteInput ||
        !score?.tracks.some(track => !isPercussionTrack(track))
      }
      onClick={() => {
        store.getState().setNoteInput(false);
        onLineDrawingChange(!lineDrawing);
      }}
    >
      {tone => (
        <Glyph
          shapes={LINE_DRAWING_SHAPES}
          viewBox={24}
          paint={LINE_DRAWING_PAINT}
          {...(tone ? { tone } : {})}
        />
      )}
    </IconButton>
  ) : null;
  /*
    The web offers recording with line drawing (starting one ends the other);
    React Native offers it wherever the host renders one.
  */
  const voiceRecordControl =
    renderVoiceRecord && (!IS_WEB || onLineDrawingChange)
      ? renderVoiceRecord({
          store: hostStore,
          ...(document ? { document } : {}),
          className: IS_WEB ? WEB_TOGGLE_CLASS : '',
          iconClassName: IS_WEB ? WEB_GLYPH_CLASS : '',
          onStart: () => onLineDrawingChange?.(false),
          onTranscriptionJob: onVoiceTranscriptionJob,
        })
      : null;

  /*
    One control, not six toggles. Choosing a value both rewrites every
    selected note and arms the next one, and picking a base length keeps
    whatever modifier is armed ("quarter" while Dotted is on gives a dotted
    quarter). The hint has to say both jobs, or the second looks like the
    editor changing notes you did not ask it to.
  */
  const noteDurationControl = (
    <ToolbarSelect
      label={t('editor.noteDuration')}
      // A selection of different lengths gets its own hint ("pick one to
      // make them all match") where the host carries the string.
      hint={t(
        durationShown.kind === 'mixed' && t.exists('editor.mixedDurationsHint')
          ? 'editor.mixedDurationsHint'
          : 'editor.noteDurationHint'
      )}
      tooltipPlacement='bottom'
      options={durationOptions}
      // "Mixed" matches no row, so nothing is marked.
      {...(durationShown.kind === 'mixed' ? {} : { value: durationShown.base })}
      disabled={!available.noteDuration}
      onChange={value =>
        chooseDuration(editing, withBase(snapGrid, value as BaseDuration))
      }
      {...(IS_WEB ? { className: 'w-[74px] justify-between' } : {})}
    >
      {durationShown.kind === 'mixed' ? (
        // Not the first note's icon and not the armed one: either would
        // claim the selection is something it is not.
        <BarLabel aria-hidden className='text-base'>
          …
        </BarLabel>
      ) : (
        /*
          Carries `data-duration` because the glyph is a path, not text:
          without it "which duration is the bar showing" is only answerable
          by eye.
        */
        <Region
          testID='duration-glyph'
          data={{ duration: durationShown.base }}
          className='flex flex-row items-center'
        >
          <NotationIcon name={DURATION_ICON[durationShown.base]} />
        </Region>
      )}
    </ToolbarSelect>
  );
  const durationModifierControls = (
    <Group label={t('editor.durationModifier')}>
      <GlyphChip
        icon='DottedIcon'
        label={t('editor.dotted')}
        hint={t('editor.dottedHint')}
        disabled={!available.dotted}
        pressed={durationParts(snapGrid).modifier === 'dotted'}
        onClick={() =>
          chooseDuration(editing, withModifier(snapGrid, 'dotted'))
        }
      />
      <GlyphChip
        icon='TripletIcon'
        label={t('editor.triplet')}
        hint={t('editor.tripletHint')}
        disabled={!available.triplet}
        pressed={durationParts(snapGrid).modifier === 'triplet'}
        onClick={() =>
          chooseDuration(editing, withModifier(snapGrid, 'triplet'))
        }
      />
    </Group>
  );
  /*
    One picker, not five buttons. Accidentals only ever act on a selection,
    so they are not something you reach for constantly while entering notes.
  */
  const accidentalControl = (
    <ToolbarSelect
      label={t('editor.accidental')}
      hint={t('editor.accidentalHint')}
      tooltipPlacement='bottom'
      options={accidentalOptions}
      disabled={!available.accidental}
      onChange={value => changeAccidental(editing, Number(value) as Accidental)}
    >
      <NotationIcon name='SharpIcon' />
    </ToolbarSelect>
  );
  /*
    `value` is deliberately never set: this applies an articulation to the
    selection, it does not hold one. The trigger shows a fixed icon.
  */
  const articulationControl = (
    <ToolbarSelect
      label={t('editor.articulation')}
      hint={t('editor.articulationHint')}
      tooltipPlacement='bottom'
      options={articulationOptions}
      disabled={!available.articulation}
      onChange={value =>
        changeArticulation(
          editing,
          value === NO_MARK ? undefined : (value as Articulation)
        )
      }
      {...(IS_WEB ? { className: SQUARE_TRIGGER_CLASS } : {})}
    >
      <NotationIcon name='ArticulationIcon' />
    </ToolbarSelect>
  );
  const ornamentControl = (
    <ToolbarSelect
      label={t('editor.ornament')}
      hint={t('editor.ornamentHint')}
      tooltipPlacement='bottom'
      options={ornamentOptions}
      disabled={!available.ornament}
      onChange={value =>
        changeOrnament(
          editing,
          value === NO_MARK ? undefined : (value as Ornament)
        )
      }
      {...(IS_WEB ? { className: SQUARE_TRIGGER_CLASS } : {})}
    >
      <NotationIcon name='OrnamentIcon' />
    </ToolbarSelect>
  );
  /*
    The marks, one chip each. Defined singly because the arrangements place
    them differently: a wide bar sets them out in one sequence (they are
    peers, under no group name of their own), the compact sheet gathers them
    into rows.
  */
  const tieChip = (
    <GlyphChip
      icon='TieIcon'
      label={t('editor.toggleTie')}
      hint={t('editor.toggleTie')}
      webShape='icon'
      disabled={!available.tie}
      onClick={() => toggleTie(editing, 'tieStart')}
    />
  );
  // A phrase mark over the selection. Needs two notes, so it disables rather
  // than doing nothing.
  const slurChip = (
    <GlyphChip
      icon='SlurIcon'
      label={t('editor.slur')}
      hint={t('editor.slurHint')}
      disabled={!available.slur}
      onClick={() => toggleSlur(editing)}
    />
  );
  // The hairpins. Two buttons rather than a menu: a wedge is faster to
  // recognise as a shape than to read as a word.
  const crescendoChip = (
    <GlyphChip
      icon='CrescendoIcon'
      label={t('editor.crescendo')}
      hint={t('editor.crescendoHint')}
      disabled={!available.crescendo}
      onClick={() => toggleHairpin(editing, 'crescendo')}
    />
  );
  const diminuendoChip = (
    <GlyphChip
      icon='DiminuendoIcon'
      label={t('editor.diminuendo')}
      hint={t('editor.diminuendoHint')}
      disabled={!available.diminuendo}
      onClick={() => toggleHairpin(editing, 'diminuendo')}
    />
  );
  // Rolling a chord. One note is enough to select; a lone note draws nothing.
  const arpeggiateChip = (
    <GlyphChip
      icon='ArpeggioIcon'
      label={t('editor.arpeggiate')}
      hint={t('editor.arpeggiateHint')}
      disabled={!available.arpeggiate}
      onClick={() => toggleArpeggiate(editing)}
    />
  );
  // A pause on the selection: it belongs to a single note, so it only needs
  // something selected.
  const fermataChip = (
    <GlyphChip
      icon='FermataIcon'
      label={t('editor.fermata')}
      hint={t('editor.fermataHint')}
      disabled={!available.fermata}
      onClick={() => toggleFermata(editing)}
    />
  );
  /*
    Beaming overrides. Both are toggles: applying the mode already in force
    clears it, so "break here" and "undo the break" cannot produce two scores
    that draw identically.
  */
  const beamBreakChip = (
    <GlyphChip
      icon='BeamBreakIcon'
      label={t('editor.beamBreak')}
      hint={t('editor.beamBreakHint')}
      disabled={!available.beamBreak}
      onClick={() => changeBeam(editing, 'break')}
    />
  );
  const beamNoneChip = (
    <GlyphChip
      icon='BeamNoneIcon'
      label={t('editor.beamNone')}
      hint={t('editor.beamNoneHint')}
      disabled={!available.beamNone}
      onClick={() => changeBeam(editing, 'none')}
    />
  );
  // The compact sheet's rows: the same chips, gathered.
  const markControls = (
    <Group label={t('editor.articulation')}>
      {tieChip}
      {slurChip}
      {crescendoChip}
      {diminuendoChip}
      {arpeggiateChip}
      {fermataChip}
    </Group>
  );
  const beamControls = (
    <Group label={t('editor.beamBreak')}>
      {beamBreakChip}
      {beamNoneChip}
    </Group>
  );
  const editModeControls = (
    <Group label={t('editor.editMode')}>
      {EDIT_MODE_OPTIONS.map(mode => (
        <GlyphChip
          key={mode.value}
          icon={mode.icon}
          label={t(mode.labelKey)}
          hint={t(editModeHintKey(mode.value, available.stackMode), {
            instrument:
              activeTrack?.instrumentName ?? t('editor.thisInstrument'),
          })}
          pressed={effectiveEditMode === mode.value}
          disabled={!available[`${mode.value}Mode`]}
          onClick={() => chooseEditMode(editing, mode.value)}
        />
      ))}
    </Group>
  );
  // Writes the default pitch at the caret and steps past it, so a second
  // press continues the line.
  const insertNoteChip = (
    <GlyphChip
      icon='InsertNoteIcon'
      label={t('editor.insertNote')}
      hint={t('editor.insertNoteHint')}
      webShape='icon'
      outlined
      disabled={!available.insertNote}
      onClick={() => insertDefaultNoteAtCaret(editing)}
    />
  );
  const insertRestChip = (
    <GlyphChip
      icon='InsertRestIcon'
      label={t('editor.insertRest')}
      hint={t('editor.insertRestHint')}
      webShape='icon'
      outlined
      disabled={!available.insertRest}
      onClick={() => insertRestAtSelection(editing)}
    />
  );
  // The compact sheet's row for the two.
  const insertControls = (
    <Group label={t('editor.insertNote')}>
      {insertNoteChip}
      {insertRestChip}
    </Group>
  );
  /*
    Note input: while it is on, a press on a stave writes a note at that
    pitch instead of moving the caret. A mode that changes what a press does
    must be visible at a glance.
  */
  const noteInputControl = (
    <IconButton
      label={t('editor.noteInput')}
      hint={t('editor.noteInputHint')}
      tooltipPlacement='bottom'
      shape={IS_WEB ? 'text' : 'icon'}
      pressed={noteInput}
      disabled={!available.noteInput}
      onClick={() => {
        onLineDrawingChange?.(false);
        store.getState().setNoteInput(!noteInput);
      }}
    >
      {tone => <ToneIcon name='pencil' {...(tone ? { tone } : {})} />}
    </IconButton>
  );
  const quantizeControls = (
    <>
      <ToolbarSelect
        label={t('editor.quantizeGrid')}
        hint={t('editor.quantizeGridHint')}
        tooltipPlacement='bottom'
        options={quantizeOptions}
        value={quantizeGrid}
        disabled={!available.quantizeGrid}
        onChange={value => setQuantizeGrid(value as QuantizeGrid)}
      >
        {/* The short form: the trigger is read at a glance and was the
            widest control on the bar. */}
        <BarLabel>{QUANTIZE_GRID_SHORT[quantizeGrid]}</BarLabel>
      </ToolbarSelect>
      <GlyphChip
        icon='QuantizeIcon'
        label={t('editor.quantize')}
        hint={t('editor.quantizeHint')}
        webShape='icon'
        outlined
        disabled={!available.quantize}
        // Quantizing is async (it may ask first); the button spins until done.
        loading={quantizing.pending}
        onClick={() =>
          void quantizing.run(() =>
            quantizeSelectionToGrid(editing, quantizeGrid)
          )
        }
      />
    </>
  );
  // How many voices is music_types' `EDITOR_VOICE_COUNT` (two: stems up
  // against stems down on one stave).
  const voiceControls = (
    <Group label={t('editor.voice')}>
      {Array.from({ length: EDITOR_VOICE_COUNT }, (_, index) => (
        <TextChip
          key={index}
          label={String(index + 1)}
          name={t('editor.voiceNumber', { number: index + 1 })}
          hint={t(voiceHintKey(index))}
          pressed={activeVoiceIndex === index}
          disabled={!available.voice}
          onClick={() => store.getState().setActiveVoice(index)}
        />
      ))}
    </Group>
  );
  const moreControl = (
    <ToolbarSelect
      label={t('editor.moreActions')}
      tooltipPlacement='bottom'
      options={moreOptions}
      disabled={!available.moreActions}
      onChange={handleMoreAction}
    >
      <ToneIcon name='more' />
    </ToolbarSelect>
  );
  const zoomOutButton = (
    <IconButton
      label={t('editor.zoomOut')}
      tooltipPlacement='bottom'
      onClick={() => store.getState().setZoom(zoomOut(zoom))}
    >
      <ToneIcon name='zoomOut' />
    </IconButton>
  );
  const zoomInButton = (
    <IconButton
      label={t('editor.zoomIn')}
      tooltipPlacement='bottom'
      onClick={() => store.getState().setZoom(zoomIn(zoom))}
    >
      <ToneIcon name='zoomIn' />
    </IconButton>
  );
  const zoomControls = IS_WEB ? (
    <Box className='flex flex-row items-center gap-0.5'>
      {zoomOutButton}
      <Tooltip placement='bottom' content={t('editor.currentZoom')}>
        <Text
          as='span'
          aria-label={t('editor.currentZoom')}
          className='text-foreground min-w-[40px] text-center text-sm'
        >
          {zoomLabel}
        </Text>
      </Tooltip>
      {zoomInButton}
    </Box>
  ) : (
    <Region
      aria-label={t('editor.currentZoom')}
      className='flex flex-row items-center gap-0.5'
    >
      {zoomOutButton}
      <Box className='w-16'>
        <Text className='text-foreground text-center text-sm'>{zoomLabel}</Text>
      </Box>
      {zoomInButton}
    </Region>
  );
  const layoutControls = (
    <Group label={t('editor.layoutMode')}>
      <GlyphChip
        icon='PageLayoutIcon'
        label={t('editor.pageLayout')}
        hint={t('editor.pageHint')}
        pressed={layoutMode === 'page'}
        onClick={() => onLayoutModeChange('page')}
      />
      <GlyphChip
        icon='ContinuousLayoutIcon'
        label={t('editor.continuousLayout')}
        hint={t('editor.continuousHint')}
        pressed={layoutMode === 'continuous'}
        onClick={() => onLayoutModeChange('continuous')}
      />
    </Group>
  );
  /*
    The track-info column: the whole thing, or the instrument icons alone.
    The label names what pressing *does*. Beside the layout, because it is
    the same kind of choice: how the sheet is arranged, not what is on it.
  */
  const trackInfoControl = (
    <GlyphChip
      icon='TrackInfoIconIcon'
      label={
        trackInfo === 'icon'
          ? t('editor.trackInfoFull')
          : t('editor.trackInfoIcon')
      }
      hint={t('editor.trackInfoHint')}
      pressed={trackInfo === 'icon'}
      onClick={() => setTrackInfo(trackInfo === 'icon' ? 'full' : 'icon')}
    />
  );
  /*
    The label names what pressing does, not the current state, so the two
    names are two states of one control. The chip's word is abbreviated
    because it sits in a row of 18px glyphs, but translated all the same.
  */
  const pitchChip = (
    <TextChip
      label={t(
        pitchDisplay === 'written'
          ? 'editor.pitchWrittenShort'
          : 'editor.pitchConcertShort'
      )}
      name={
        pitchDisplay === 'written'
          ? t('editor.showConcertPitch')
          : t('editor.showWrittenPitch')
      }
      hint={t('editor.pitchDisplayHint')}
      pressed={pitchDisplay === 'written'}
      onClick={() =>
        setPitchDisplay(pitchDisplay === 'written' ? 'concert' : 'written')
      }
    />
  );
  const pitchControl = IS_WEB ? (
    <Group label={t('settings.pitchDisplay')}>{pitchChip}</Group>
  ) : (
    pitchChip
  );
  /*
    No handler, no toggle: a bar rendered without a layout around it has no
    inspector to show or hide. React Native reports and tints the toggle
    while the inspector shows; the web's tooltip says which way it goes.
  */
  const inspectorControl = onToggleInspector ? (
    <IconButton
      label={t('editor.toggleInspector')}
      hint={
        inspectorVisible ? t('editor.hideInspector') : t('editor.showInspector')
      }
      tooltipPlacement='bottom'
      {...(IS_WEB ? {} : { pressed: inspectorVisible })}
      onClick={onToggleInspector}
    >
      {tone => (
        <ToneIcon
          name={inspectorVisible ? 'chevronDoubleRight' : 'chevronDoubleLeft'}
          {...(tone ? { tone } : {})}
        />
      )}
    </IconButton>
  ) : null;

  // The prompts React Native's controls open, shared by both arrangements.
  const sheets = ownsDialogs ? (
    <>
      <ChoiceDialog
        open={addTrackOpen}
        title={t('editor.addTrack')}
        message={t('editor.addTrackPrompt')}
        choices={trackChoices.map((choice, index) => ({
          value: choice.value,
          label: t(choice.labelKey),
          detail: t(choice.hintKey),
          ...(index === 0 ? { primary: true } : {}),
          ...(choice.disabled ? { disabled: true } : {}),
        }))}
        onChoose={(choice: AddTrackChoice) => {
          setAddTrackOpen(false);
          handleAddTrackChoice(choice);
        }}
        onCancel={() => setAddTrackOpen(false)}
      />
      <GoToBarDialog
        open={goToBarOpen}
        barCount={barCount}
        onClose={() => setGoToBarOpen(false)}
        onGo={(text: string) => goToBarFromInput(editing, text)}
      />
      <InsertBarsDialog
        open={insertBarsOpen}
        onClose={() => setInsertBarsOpen(false)}
        onSubmit={insertBars}
        submitting={inserting.pending}
      />
    </>
  ) : null;

  // --- the arrangements ----------------------------------------------------

  if (IS_WEB) {
    return (
      // Two parts on one row: the tools scroll, the view controls and the
      // inspector toggle do not. Inside the scroller a `flex-1` spacer
      // collapses once the tools overflow, pushing them past the right edge
      // where they can only be reached by scrolling the bar.
      <Box className='border-border flex shrink-0 flex-row items-stretch border-b'>
        <Region
          role='toolbar'
          aria-label={t('editor.toolbar')}
          // `flex-nowrap` + horizontal scroll, NOT `flex-wrap`: a wrapping
          // bar grows without limit as the window narrows (475px tall at
          // 800px wide, overflowing the app root).
          className='flex min-w-0 flex-1 flex-row items-center gap-1 overflow-x-auto px-2 py-1'
        >
          <Group label={t('editor.tracks')}>
            {addTrackControl}
            {lineDrawingControl}
            {voiceRecordControl}
          </Group>
          <BarDivider />
          {/* No group around the duration control: there is one control, and
              a group sharing its name makes both ambiguous to a screen
              reader. */}
          {noteDurationControl}
          {durationModifierControls}
          <BarDivider />
          {accidentalControl}
          <BarDivider />
          {articulationControl}
          {ornamentControl}
          {tieChip}
          <BarDivider />
          {editModeControls}
          {insertNoteChip}
          {slurChip}
          {crescendoChip}
          {diminuendoChip}
          {arpeggiateChip}
          {beamBreakChip}
          {beamNoneChip}
          {fermataChip}
          {noteInputControl}
          {insertRestChip}
          <BarDivider />
          {quantizeControls}
          <BarDivider />
          <BarDivider />
          {voiceControls}
          <BarDivider />
          {moreControl}
          <BarDivider />
        </Region>
        {/* Pinned outside the scroller: these change how you look at the
            score, and they were the first things to disappear behind the
            horizontal scroll. */}
        <Box className='border-border flex shrink-0 flex-row items-center gap-0.5 border-l pl-1'>
          {zoomControls}
          {layoutControls}
          {trackInfoControl}
          {pitchControl}
        </Box>
        {inspectorControl ? (
          <Box className='flex shrink-0 flex-row items-center pr-1'>
            {inspectorControl}
          </Box>
        ) : null}
      </Box>
    );
  }

  if (compact) {
    /*
      A compact window keeps the note-entry essentials on the bar (add a
      track, the note value, note input and accidentals) plus the inspector
      toggle, and moves everything else into a "more tools" sheet so the
      full-size controls fit without three rows of wrapping.
    */
    const toolRows: ControlRow[] = [
      {
        key: 'duration-modifier',
        label: t('editor.durationModifier'),
        control: durationModifierControls,
      },
      {
        key: 'insert',
        label: t('editor.insertNote'),
        control: insertControls,
      },
      {
        key: 'articulation',
        label: t('editor.articulation'),
        control: articulationControl,
      },
      {
        key: 'ornament',
        label: t('editor.ornament'),
        control: ornamentControl,
      },
      { key: 'marks', label: t('editor.slur'), control: markControls },
      { key: 'beam', label: t('editor.beamBreak'), control: beamControls },
      {
        key: 'edit-mode',
        label: t('editor.editMode'),
        control: editModeControls,
      },
      // Only where the host offers them: a named row with nothing in it is
      // worse than none.
      ...(lineDrawingControl
        ? [
            {
              key: 'line-drawing',
              label: t('editor.lineDrawing'),
              control: lineDrawingControl,
            },
          ]
        : []),
      ...(voiceRecordControl
        ? [
            {
              key: 'voice-record',
              label: t('editor.recordVoice'),
              control: voiceRecordControl,
            },
          ]
        : []),
      {
        key: 'quantize',
        label: t('editor.quantizeGrid'),
        control: (
          <Group label={t('editor.quantizeGrid')}>{quantizeControls}</Group>
        ),
      },
      { key: 'voice', label: t('editor.voice'), control: voiceControls },
      { key: 'more', label: t('editor.moreActions'), control: moreControl },
      { key: 'zoom', label: t('editor.currentZoom'), control: zoomControls },
      {
        key: 'layout',
        label: t('editor.layoutMode'),
        control: layoutControls,
      },
      {
        key: 'track-info',
        label: t('editor.trackInfoHint'),
        control: trackInfoControl,
      },
      {
        key: 'pitch',
        label: t('editor.pitchDisplayHint'),
        control: pitchControl,
      },
    ];
    return (
      <Region
        role='toolbar'
        aria-label={t('editor.toolbar')}
        onSize={onBarSize}
        className='bg-card flex flex-row items-center gap-1 px-2 py-1'
      >
        {addTrackControl}
        {noteDurationControl}
        {noteInputControl}
        {accidentalControl}
        <IconButton
          label={t('editor.moreActions')}
          onClick={() => setMoreToolsOpen(true)}
        >
          <ToneIcon name='more' />
        </IconButton>
        <Region className='flex-1' />
        {inspectorControl}
        <ControlsSheet
          open={moreToolsOpen}
          title={t('editor.moreActions')}
          onClose={() => setMoreToolsOpen(false)}
          rows={toolRows}
        />
        {sheets}
      </Region>
    );
  }

  return (
    <Region
      role='toolbar'
      aria-label={t('editor.toolbar')}
      onSize={onBarSize}
      // A wide window has room for every control, so they all show inline;
      // it wraps to a second row only if the window is a little narrow, and
      // collapses to the compact arrangement once it crosses the size-class
      // threshold.
      className='bg-card flex flex-row flex-wrap items-center gap-1 px-2 py-1'
    >
      {addTrackControl}
      {lineDrawingControl}
      {voiceRecordControl}
      <BarDivider />
      {noteDurationControl}
      {durationModifierControls}
      <BarDivider />
      {accidentalControl}
      <BarDivider />
      {articulationControl}
      {ornamentControl}
      {tieChip}
      <BarDivider />
      {editModeControls}
      {insertNoteChip}
      {slurChip}
      {crescendoChip}
      {diminuendoChip}
      {arpeggiateChip}
      {beamBreakChip}
      {beamNoneChip}
      {fermataChip}
      {noteInputControl}
      {insertRestChip}
      <BarDivider />
      <Group label={t('editor.quantizeGrid')}>{quantizeControls}</Group>
      <BarDivider />
      {voiceControls}
      <BarDivider />
      {moreControl}
      {/* The view controls: a left rule sets them apart from the tools. */}
      <Box className='border-border flex flex-row items-center gap-0.5 border-l pl-1'>
        {zoomControls}
        {layoutControls}
        {trackInfoControl}
        {pitchControl}
      </Box>
      {inspectorControl ? (
        <Box className='flex shrink-0 flex-row items-center pr-1'>
          {inspectorControl}
        </Box>
      ) : null}
      {sheets}
    </Region>
  );
}

/**
 * Several controls that belong together, under one name: `role="group"` on
 * the web, which binds them for a screen reader without claiming to be a
 * control itself. React Native has no counterpart, so there it is a labelled
 * view with the role left off rather than borrowed from something this is
 * not. The toolbar role sits on the bar, once.
 */
function Group({ label, children }: { label: string; children: ReactNode }) {
  return (
    <Region
      role='group'
      aria-label={label}
      className={
        IS_WEB
          ? 'flex flex-row items-center gap-0.5'
          : 'flex flex-row items-center gap-1'
      }
    >
      {children}
    </Region>
  );
}

/**
 * A word drawn on a bar control. On the web it takes the control's own ink
 * (which a pressed toggle inverts); React Native text inherits nothing, so
 * it is given its ink.
 */
function BarLabel({
  tone = 'foreground',
  className,
  children,
  'aria-hidden': ariaHidden,
}: {
  tone?: 'foreground' | 'onPrimary';
  className?: string;
  'aria-hidden'?: boolean;
  children: ReactNode;
}) {
  const label = (
    <Text
      as='span'
      className={[
        IS_WEB
          ? 'text-inherit'
          : tone === 'onPrimary'
            ? 'text-primary-foreground'
            : 'text-foreground',
        className ?? 'text-sm',
      ].join(' ')}
    >
      {children}
    </Text>
  );
  return ariaHidden ? (
    <Region aria-hidden className='flex flex-row items-center'>
      {label}
    </Region>
  ) : (
    label
  );
}

/** The ink of a chip's content on React Native: inverse on a filled chip. */
function chipTone(pressed: boolean): 'foreground' | 'onPrimary' {
  return pressed ? 'onPrimary' : 'foreground';
}

/** A bar control showing one notation glyph: an action, or a toggle. */
function GlyphChip({
  icon,
  label,
  hint,
  pressed,
  disabled = false,
  loading = false,
  webShape = 'text',
  outlined = false,
  onClick,
}: {
  icon: NotationIconName;
  label: string;
  hint?: string;
  /** For a toggle: whether it is on. Left out, the chip is an action. */
  pressed?: boolean;
  disabled?: boolean;
  /** The chip's work is under way: it spins and refuses a second press. */
  loading?: boolean;
  /** The web control's box: the bar's toggles are `text`, plain actions `icon`. */
  webShape?: 'icon' | 'text';
  /** Web: a bordered button, for an action that writes a note. */
  outlined?: boolean;
  onClick: () => void;
}) {
  return (
    <IconButton
      label={label}
      {...(hint ? { hint } : {})}
      tooltipPlacement='bottom'
      shape={IS_WEB ? webShape : 'icon'}
      {...(outlined ? { outlined } : {})}
      {...(pressed === undefined ? {} : { pressed })}
      disabled={disabled}
      loading={loading}
      onClick={onClick}
    >
      {IS_WEB ? (
        <NotationIcon name={icon} />
      ) : (
        /*
          React Native: the selection is a filled chip around the glyph, in
          inverse ink. Two complete class strings rather than one with a hole
          in it: Tailwind extracts classes by scanning source text.
        */
        <Box className={pressed ? 'bg-primary rounded p-0.5' : 'rounded p-0.5'}>
          <NotationIcon name={icon} tone={chipTone(pressed === true)} />
        </Box>
      )}
    </IconButton>
  );
}

/** A bar control showing a word. */
function TextChip({
  label,
  name,
  hint,
  pressed = false,
  disabled = false,
  onClick,
}: {
  /** The word drawn on the chip. */
  label: string;
  /** Its accessible name, when the drawn word is not one (`Wrt`). */
  name?: string;
  hint?: string;
  pressed?: boolean;
  disabled?: boolean;
  onClick: () => void;
}) {
  return (
    <IconButton
      label={name ?? label}
      {...(hint ? { hint } : {})}
      tooltipPlacement='bottom'
      shape={IS_WEB ? 'text' : 'icon'}
      pressed={pressed}
      disabled={disabled}
      onClick={onClick}
    >
      {IS_WEB ? (
        <BarLabel>{label}</BarLabel>
      ) : (
        <Box className={pressed ? 'bg-primary rounded px-1' : 'rounded px-1'}>
          <BarLabel tone={chipTone(pressed)}>{label}</BarLabel>
        </Box>
      )}
    </IconButton>
  );
}
