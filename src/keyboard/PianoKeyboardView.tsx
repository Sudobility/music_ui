/**
 * A piano keyboard, bound to a document: its keys light up as the active
 * track plays, so a musician can watch which keys to press, and pressing one
 * auditions it and writes it.
 *
 * Pressing a key auditions it through the player and nothing else: no caret
 * move, no transport change. On release the whole group goes to
 * `playKeyGroup`, which is music_editing's: it decides whether the keys join
 * a chord, replace a selected note, or enter at the caret, and turns the held
 * time into a note value. Keys pressed together are one group: a chord is
 * keys that overlap in time, so the group closes when the last finger lifts
 * rather than the first.
 *
 * What is drawn is `PianoKeyboard` (the keys) inside a `KineticViewport` (the
 * scrolling box and its drag strip), both beside this file. Everything else
 * (which keys, what is lit, what a press means, where it is scrolled to) is
 * here, once.
 */
import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  auditionVoiceFor,
  chordSelection,
  midiIsInRange,
  pitchToMidi,
} from '@sudobility/music_types';
import type {
  KeyGroup,
  MidiInput,
  SoundingNote,
  ThemeMode,
  UUID,
} from '@sudobility/music_types';
import {
  EMPTY_GROUP,
  playKeyGroup,
  pressKey as pressGroupKey,
  releaseKey as releaseGroupKey,
  selectActiveTrackId,
  selectSelectedNotes,
} from '@sudobility/music_editing';
import type { EditingState, EditingStoreApi } from '@sudobility/music_editing';
import {
  DARK_RENDER_THEME,
  KEYBOARD_MAX_HEIGHT,
  KEYBOARD_SCROLL_INDICATOR_HEIGHT,
  KineticScroller,
  LIGHT_RENDER_THEME,
  keyboardKeys,
  keyboardScrollIndicator,
  keyboardScrollStart,
  litKeys,
} from '@sudobility/music_drawing';
import type { PianoKey, RenderTheme } from '@sudobility/music_drawing';
import { getMusicPlayerIfInitialized } from '@sudobility/music_player/core';
import { useT } from '../host';
import { IS_WEB, Region } from '../controls';
import { useResolvedColorScheme, useThemeMode } from '../theme';
import { usePlayingPitches } from '../hooks/usePlayback';
import { KineticViewport } from './KineticViewport';
import type { KineticViewportHandle } from './KineticViewport';
import { PianoKeyboard } from './PianoKeyboard';

/**
 * How long an assistive activation sounds for.
 *
 * A press auditions for as long as the finger is down; an activation is an
 * instant, so the note has to be given a length of its own. Unrelated to what
 * gets *written*, which is the toolbar's note value: this is only long enough
 * to be heard.
 */
const TAP_AUDITION_MS = 300;

/** Used on the web when the panel isn't measurable (jsdom reports 0), so tests get real geometry. */
const FALLBACK_WIDTH = 1000;
const FALLBACK_KEY_HEIGHT = 96;

/**
 * What the keyboard reads from a document's store: the editing state, the
 * transport's state, and (the web's store) the reader's theme setting.
 */
type KeyboardState = EditingState & {
  state: string;
  themeMode?: ThemeMode;
};

/**
 * Any store carrying the editing state: the web app's store
 * (`EditorStoreApi` of music_lib) and a document's (`DocumentStore`) both do.
 */
export type KeyboardStore = EditingStoreApi<any>;

export type PianoKeyboardViewProps = {
  /** The document's store. */
  store: KeyboardStore;
  /**
   * Whether the panel is collapsed.
   *
   * Only to skip the work of drawing when it is: the *control* is the
   * transport bar's, so this view offers none.
   */
  collapsed?: boolean;
  /**
   * The panel's whole height, label gutter included: music_drawing's
   * `keyboardPanelHeight` of the room the score and the keyboard share, which
   * only the host layout can measure. Left out, the web keyboard fills (and
   * measures) the box it is given; React Native's is `KEYBOARD_MAX_HEIGHT`.
   */
  height?: number;
  /**
   * The platform's MIDI input, injected by the host. Omitted where there is
   * none, in which case the on-screen keys still play; only the
   * hardware-keyboard route is absent.
   */
  midiInput?: MidiInput;
};

/** A clock for timing a hold: monotonic on the web, as it always was. */
function now(): number {
  if (IS_WEB) {
    const clock = (globalThis as { performance?: { now?: () => number } })
      .performance;
    if (clock?.now) return clock.now();
  }
  return Date.now();
}

type KeyRowProps = {
  store: EditingStoreApi<KeyboardState>;
  keys: readonly PianoKey[];
  width: number;
  height: number;
  activeTrackId: string | null;
  heldKeys: ReadonlySet<number>;
  selectedMidis: ReadonlySet<number>;
  theme: RenderTheme;
  onKeyDown: (midi: number, shiftKey: boolean) => void;
  onKeyUp: (midi: number, shiftKey: boolean) => void;
  onKeyTap: (midi: number) => void;
};

/**
 * The keys, and the ONLY part of the keyboard that subscribes to the sounding
 * notes.
 *
 * Same rule the playback caret and the transport readouts follow: sounding
 * notes are reported on every note-on and note-off, and reading that in the
 * panel above re-rendered the whole component for each one, on the same
 * thread the audio is scheduled from. The keys themselves are `memo`'d on
 * primitives, so only the one or two that actually change do any work.
 */
const PianoKeyRow = memo(function PianoKeyRow({
  store,
  keys,
  width,
  height,
  activeTrackId,
  heldKeys,
  selectedMidis,
  theme,
  onKeyDown,
  onKeyUp,
  onKeyTap,
}: KeyRowProps) {
  /*
    The active track's sounding notes, not every track's: the keyboard shows
    one track, so lighting whatever sounded anywhere made the keys flicker
    with parts the reader cannot see. The set keeps its identity until one of
    this track's keys changes, so a note starting on another part renders
    nothing here; and the hook re-reads what is sounding now whenever the
    track changes.
  */
  const playing = usePlayingPitches(activeTrackId);
  const playbackState = store(s => s.state);

  /*
    What is drawn pressed is music_drawing's `litKeys`: the active track's
    sounding pitches **only while playing** (the engine clears sounding notes
    on stop but not on pause, so without the gate a paused chord stayed lit)
    plus the keys a finger holds. Memoized on the kept set, so the lit set
    only changes identity when one of this track's keys does.
  */
  const lit = useMemo(
    () =>
      litKeys(
        asSounding(playing, activeTrackId),
        activeTrackId,
        playbackState as Parameters<typeof litKeys>[2],
        heldKeys
      ),
    [playing, activeTrackId, playbackState, heldKeys]
  );

  return (
    <PianoKeyboard
      keys={keys}
      width={width}
      height={height}
      theme={theme}
      lit={lit}
      selected={selectedMidis}
      onKeyDown={onKeyDown}
      onKeyUp={onKeyUp}
      onKeyTap={onKeyTap}
    />
  );
});

/** The kept pitch set, in the shape `litKeys` reads: already this track's. */
function asSounding(
  pitches: ReadonlySet<number>,
  trackId: UUID | null
): SoundingNote[] {
  if (!trackId) return [];
  return [...pitches].map(midi => ({ noteId: '', trackId, midi }));
}

const NO_PITCHES: ReadonlySet<number> = new Set();

export function PianoKeyboardView({
  store: anyStore,
  collapsed = false,
  height,
  midiInput,
}: PianoKeyboardViewProps) {
  const t = useT();
  // Read as a hook (`store(selector)`), which both stores are.
  const store = anyStore as EditingStoreApi<KeyboardState>;
  const activeTrackId = store(selectActiveTrackId);
  /*
    What the staff is showing, which is the only thing that moves the key
    LETTERING. Its own narrow subscription, like every other read here.
  */
  const pitchDisplay = store(s => s.pitchDisplay);

  /*
    The key fills are literal colours a class cannot reach. The web resolves
    its store's theme setting itself, observed rather than resolved once: in
    system mode an OS flip does not change `themeMode`. React Native's host
    resolves it and provides it (`ThemeModeProvider`).
  */
  const themeMode = store(s => s.themeMode ?? 'system');
  const scheme = useResolvedColorScheme(themeMode);
  const provided = useThemeMode();
  const theme =
    (IS_WEB ? scheme : provided) === 'dark'
      ? DARK_RENDER_THEME
      : LIGHT_RENDER_THEME;

  /*
    The viewport's box. The web keyboard is as tall as the box it is given, so
    it measures both; the raw box, with the label gutter subtracted by
    `keyboardKeys` rather than here: a drum track labels its black keys too, on
    a second row, which is not known at measure time. React Native measures
    the width only and draws nothing before it has.
  */
  const [box, setBox] = useState(
    IS_WEB
      ? { width: FALLBACK_WIDTH, height: FALLBACK_KEY_HEIGHT }
      : { width: 0, height: 0 }
  );
  const onSize = useCallback((size: { width: number; height: number }) => {
    const next = IS_WEB
      ? {
          width: size.width || FALLBACK_WIDTH,
          height: Math.max(1, size.height || FALLBACK_KEY_HEIGHT),
        }
      : size;
    setBox(previous =>
      previous.width === next.width && previous.height === next.height
        ? previous
        : next
    );
  }, []);
  const measured = IS_WEB || box.width > 0;
  const panelHeight = height ?? (IS_WEB ? box.height : KEYBOARD_MAX_HEIGHT);

  const activeTrack = store(
    s => s.score?.tracks.find(track => track.id === activeTrackId) ?? null
  );

  /*
    The keys, their size, their names and where the labels go: one call,
    `keyboardKeys` in music_drawing. It folds in:

    - the range: the active track's instrument, not always all 88 keys,
      widened to reach every note the track holds (an import can hold notes
      the instrument cannot play) and snapped to whole white keys. Keys
      outside the compass are marked. Through the track, not the program
      alone: on a percussion track `midiProgram` is a drum kit;
    - the naming: a drum track's keys are drums, every one labelled on two
      rows;
    - the label gutter, taken out of the panel's height;
    - the lettering of a transposing part read in written pitch. Only the
      names move: the midi numbers stay sounding, because that is what the
      store holds, what the audition plays, what lights and what note entry
      writes;
    - the width of *this* range: white keys are `WHITE_KEY_WIDTH` on every
      platform, so a keyboard narrower than the panel is centred and a wider
      one scrolls.

    Recomputed when the track changes, which a note edit does; it walks the
    track's notes once, which is nothing next to drawing the keys.
  */
  const keyboard = useMemo(
    () =>
      keyboardKeys({ height: panelHeight, track: activeTrack, pitchDisplay }),
    [panelHeight, activeTrack, pitchDisplay]
  );
  const { playable, keys } = keyboard;

  /**
   * The voice a key auditions on, as primitives, so the press handler is not
   * rebuilt on every score edit. `auditionVoiceFor` reads the clef as well as
   * the program (`midiProgram` means a drum kit or an instrument depending on
   * it) and resolves a percussion address to the kit playback would use.
   */
  const { program: auditionProgram, isPercussion: auditionPercussion } =
    auditionVoiceFor(activeTrack);

  /**
   * The chord being played: which keys, which are still down, and when it
   * began. The rule is `pressKey`/`releaseKey` of music_editing. A ref
   * because nothing renders from it; the *held* set is state, so a held key
   * can be drawn pressed.
   */
  const groupRef = useRef<KeyGroup>(EMPTY_GROUP);
  /** Whether the group was shifted (a web pointer's modifier): toggles a selected chord's pitches. */
  const shiftGroupRef = useRef(false);

  /**
   * The pitches of the selected chord, when the selection is exactly one:
   * the keyboard's second job. `chordSelection` is the same rule
   * `playKeyGroup` applies, asked here so the keys show the state that rule
   * is about.
   */
  const selectedNotes = store(selectSelectedNotes);
  const selectedMidis = useMemo(
    () =>
      new Set<number>(
        (chordSelection(selectedNotes)?.notes ?? []).map(note =>
          pitchToMidi(note.pitch)
        )
      ),
    [selectedNotes]
  );
  const [heldKeys, setHeldKeys] = useState<ReadonlySet<number>>(NO_PITCHES);

  /**
   * A key went down. Answers whether it took: the compass refusal is stated
   * here once, and an assistive activation reads it rather than repeating it.
   */
  const pressKey = useCallback(
    (midi: number, shiftKey = false): boolean => {
      // Out of the instrument's compass: neither sounded nor written. The
      // drawn key is inert already; this is the MIDI keyboard's route in.
      if (playable && !midiIsInRange(midi, playable)) return false;
      if (groupRef.current.down.length === 0) shiftGroupRef.current = shiftKey;
      groupRef.current = pressGroupKey(groupRef.current, midi, now());
      setHeldKeys(held => new Set(held).add(midi));
      // Sound it immediately. This is an audition, not transport playback: it
      // must be heard whether or not a score is loaded or playing.
      getMusicPlayerIfInitialized()?.noteOn(
        midi,
        auditionProgram,
        auditionPercussion
      );
      return true;
    },
    [auditionProgram, auditionPercussion, playable]
  );

  /**
   * The key is no longer down.
   *
   * `timed` is whether there was a hold to measure at all: a pointer lifting
   * has one, an assistive activation has none. Handing `heldMs: null` over is
   * what makes the second write the toolbar's note value, and it is the same
   * call either way.
   */
  const release = useCallback(
    (midi: number, shiftKey: boolean, timed: boolean) => {
      // Desktop browsers report modifiers on both ends of a pointer gesture.
      // Keep either report so a shifted release still edits the chord.
      shiftGroupRef.current ||= shiftKey;
      setHeldKeys(held => {
        if (!held.has(midi)) return held;
        const next = new Set(held);
        next.delete(midi);
        return next;
      });

      // `finished` is set only once the last finger lifts: until then the
      // player may still be adding notes to the same chord.
      const { group, finished } = releaseGroupKey(
        groupRef.current,
        midi,
        now()
      );
      groupRef.current = group;
      if (!finished) return;

      // One call, because it is one user action. Which of the two things it
      // means (writing a chord at the caret, or toggling the pitches of a
      // selected one) is a rule about editing, and lives with the editing.
      playKeyGroup(store, {
        ...finished,
        ...(timed ? {} : { heldMs: null }),
        ...(IS_WEB ? { toggleSelected: shiftGroupRef.current } : {}),
      });
      shiftGroupRef.current = false;
    },
    [store]
  );

  const releaseKey = useCallback(
    (midi: number, shiftKey = false) => {
      getMusicPlayerIfInitialized()?.noteOff(midi);
      release(midi, shiftKey, true);
    },
    [release]
  );
  const onKeyDown = useCallback(
    (midi: number, shiftKey: boolean) => {
      pressKey(midi, shiftKey);
    },
    [pressKey]
  );

  /**
   * Auditions still ringing from an assistive activation, so unmounting can
   * silence them: nothing else ever switches them off.
   */
  const soundingTaps = useRef(new Set<ReturnType<typeof setTimeout>>());
  useEffect(
    () => () => {
      for (const timer of soundingTaps.current) clearTimeout(timer);
      soundingTaps.current.clear();
    },
    []
  );

  /*
    An assistive activation: one event, no press and no release.

    It runs the press and the release the ordinary gesture runs (the same
    range refusal, the same audition, the same `playKeyGroup`). The two
    differences are forced by the event's shape: there is no held time, so the
    note takes the toolbar's value, and there is no moment the finger lifts,
    so the audition is switched off on a timer instead. Without that timer
    the note would be stopped in the instant it started.
  */
  const onKeyTap = useCallback(
    (midi: number) => {
      if (!pressKey(midi)) return;
      release(midi, false, false);
      const timer = setTimeout(() => {
        soundingTaps.current.delete(timer);
        getMusicPlayerIfInitialized()?.noteOff(midi);
      }, TAP_AUDITION_MS);
      soundingTaps.current.add(timer);
    },
    [pressKey, release]
  );

  /**
   * A MIDI keyboard plays into exactly the same handlers as the on-screen
   * one, so everything the on-screen keys do comes with it: the note sounds
   * while held, a chord struck together is grouped, the held time becomes the
   * duration, and the caret advances past what was written.
   *
   * Subscribing is harmless where there is no MIDI: an unsupported platform
   * returns an unsubscribe that never delivered anything.
   */
  useEffect(() => {
    if (!midiInput || !midiInput.isSupported()) return;
    return midiInput.subscribe(event => {
      if (event.type === 'on') pressKey(event.note);
      else releaseKey(event.note);
    });
  }, [midiInput, pressKey, releaseKey]);

  /*
    Where the keyboard is scrolled to, for the indicator under the strip. The
    platform's scrollbar is hidden: across a panel 160 high it was a full bar
    of chrome for something a drag in the strip already does.
  */
  const [scrollX, setScrollX] = useState(0);

  /*
    Drag-scrolling, from the strip under the keys (`labelGutter` in
    music_drawing): the one part of the board no key covers. A finger or a
    mouse on a key plays it, so this is the only way a touch screen scrolls a
    keyboard wider than the panel, and the only way a mouse drags one.

    With momentum, as a touch screen scrolls: music_drawing's
    `KineticScroller` keeps it going after the pointer lets go, slowing down,
    and springs back from past either end. Neither a browser nor Android
    scrolls past an end, so that overscroll is drawn by shifting the board.
  */
  const viewport = useRef<KineticViewportHandle | null>(null);
  const geometry = useRef({ view: box.width, content: keyboard.width });
  geometry.current = { view: box.width, content: keyboard.width };
  const kinetic = useMemo(
    () =>
      new KineticScroller({
        max: () =>
          Math.max(0, geometry.current.content - geometry.current.view),
        viewport: () => geometry.current.view,
        apply: position => {
          const handle = viewport.current;
          if (IS_WEB && !handle) return;
          const max = Math.max(
            0,
            geometry.current.content - geometry.current.view
          );
          const x = Math.min(Math.max(position, 0), max);
          handle?.scrollTo(x);
          handle?.setOvershoot(x - position);
          setScrollX(x);
        },
      }),
    []
  );
  useEffect(() => () => kinetic.stop(), [kinetic]);

  /*
    A keyboard wider than the panel opens on its middle, as a narrower one is
    centred; again when its width changes, which a new instrument's range
    does, but not on every render: a reader who scrolled to the bass keeps it.
  */
  useEffect(() => {
    if (collapsed || !measured) return;
    kinetic.jumpTo(keyboardScrollStart(box.width, keyboard.width));
  }, [kinetic, measured, box.width, keyboard.width, collapsed]);

  // A wheel or trackpad scroll, which the next drag must start from.
  const onScroll = useCallback(
    (x: number) => {
      if (!IS_WEB && kinetic.active) return;
      kinetic.sync(x);
      setScrollX(x);
    },
    [kinetic]
  );
  const onGrab = useCallback(() => kinetic.grab(), [kinetic]);
  const onDrag = useCallback((dx: number) => kinetic.drag(dx), [kinetic]);
  const onRelease = useCallback(() => kinetic.release(), [kinetic]);

  // Nothing at all when collapsed. The control that brings it back lives on
  // the transport bar, so no part of this has to stay on screen to remain
  // reachable.
  if (collapsed) return null;

  const indicator = measured
    ? keyboardScrollIndicator(box.width, keyboard.width, scrollX)
    : null;

  return (
    // `testID` so the panel is addressable as a whole: React Native's keys
    // are not drawn until it has been measured.
    <Region
      testID='piano-keyboard-panel'
      className={
        IS_WEB
          ? 'relative flex h-full min-h-0 flex-col'
          : 'border-border border-t'
      }
    >
      <KineticViewport
        handleRef={viewport}
        contentWidth={keyboard.width}
        contentHeight={panelHeight}
        stripHeight={keyboard.labelGutter}
        {...(IS_WEB ? {} : { height: panelHeight })}
        label={t('editor.pianoKeyboard')}
        {...(IS_WEB ? { contentTestID: 'piano-keyboard-board' } : {})}
        stripTestID='piano-keyboard-scroll-strip'
        onSize={onSize}
        onScroll={onScroll}
        onGrab={onGrab}
        onDrag={onDrag}
        onRelease={onRelease}
        ready={measured}
      >
        <PianoKeyRow
          store={store}
          keys={keys}
          width={keyboard.width}
          height={panelHeight}
          activeTrackId={activeTrackId}
          heldKeys={heldKeys}
          selectedMidis={selectedMidis}
          theme={theme}
          onKeyDown={onKeyDown}
          onKeyUp={releaseKey}
          onKeyTap={onKeyTap}
        />
      </KineticViewport>
      {indicator ? (
        <Region
          testID='piano-keyboard-scroll-indicator'
          {...(IS_WEB ? { 'aria-hidden': true } : {})}
          className={
            IS_WEB
              ? 'pointer-events-none absolute bottom-0.5 rounded-full bg-muted-foreground/50'
              : 'bg-muted-foreground pointer-events-none absolute rounded-full opacity-50'
          }
          style={{
            ...(IS_WEB ? {} : { bottom: 2 }),
            left: indicator.left,
            width: indicator.width,
            height: KEYBOARD_SCROLL_INDICATOR_HEIGHT,
          }}
        />
      ) : null}
    </Region>
  );
}
