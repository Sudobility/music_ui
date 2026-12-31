/**
 * The playback bar (spec §22): reset (pause and go to start), play/pause,
 * loop, metronome, the bar:beat readout, the tempo, the playback speed, the
 * audio output, the master volume, the position scrubber and the timecode,
 * the Spatial and keyboard toggles, and the load indicator last so it never
 * shifts the rest. One bar for the web and React Native: the same controls
 * in the same order, drawn with the same glyphs.
 *
 * **Every control that moves the transport reaches the player, never
 * `store.dispatchCommand`**: playback is real-time device control, not score
 * history. The host injects what they move, one of two ways:
 *
 * - `controller` (the web app): its `playbackController`, bound to the
 *   app-wide store, or a published page's own `PlayerBinding` plus the raw
 *   player's `bus`;
 * - `transport` (the React Native apps): `usePlayerBinding(store)`, the
 *   player bound to one document, carrying its own position subscription.
 *
 * **Tempo is the one control that edits the score.** Editing the BPM number
 * is persisted with the score (unlike the ephemeral playback-speed
 * multiplier), so it goes through `commitOpeningTempoText` (music_editing:
 * blank is no change, the rest rounded and bounded to the tempos the
 * validator accepts), which is why `readOnly` turns that one control back
 * into plain text.
 *
 * **Every setting is read back from the store.** The binding writes loop,
 * metronome, speed, volume and the load state into the store as it tells the
 * player, so this bar holds none of them in `useState`: a second document's
 * bar cannot show the metronome off while the one player still ticks.
 *
 * **Every position-driven readout is its own subscriber.** Position arrives
 * about thirty times a second; reading it at the bar's top level would
 * re-render the whole bar (and, through it, the notation) at that rate. The
 * web app learned this by profiling (124 renders in 4s) and split
 * `MeasureBeatReadout`, `PositionScrubber` and `Timecode` out for exactly
 * this reason.
 *
 * **Two arrangements.** The web bar is one row, scrolled, never wrapped. A
 * React Native bar wraps where it has to, and in a compact window (always on
 * a phone; a narrow tablet or desktop window) keeps the transport proper on
 * the bar and moves the settings into a "more" sheet, so the full-size touch
 * targets fit one row instead of three.
 */
import { memo, useEffect, useMemo, useState } from 'react';
import type { ReactNode } from 'react';
import { UI_PLATFORM } from '@sudobility/ui';
import { Input, LevelSlider, Text, cn } from '@sudobility/ui/components';
import type { UiChangeEvent, UiKeyboardEvent } from '@sudobility/ui/components';
import { useAppStore } from '@sudobility/music_lib';
import { getMusicPlayerIfInitialized } from '@sudobility/music_player/core';
import { usePlaybackReadiness } from '@sudobility/music_player/react';
import {
  commitOpeningTempoText,
  openingTempoBpm,
} from '@sudobility/music_editing';
import type { EditingState, EditingStoreApi } from '@sudobility/music_editing';
import {
  PLAYBACK_SPEEDS,
  TempoMap,
  barBeatForTick,
  formatBarBeat,
  formatTimecode,
  transportExtent,
} from '@sudobility/music_types';
import type {
  PlaybackBus,
  PlaybackLoadState,
  Score,
  ScoreRange,
  TransportState,
} from '@sudobility/music_types';
import {
  BAR_TEXT_CLASS,
  ControlsSheet,
  IS_WEB,
  IconButton,
  Region,
  ToolbarSelect,
  useContainerSize,
} from '../controls';
import type { ControlRow } from '../controls';
import { useT } from '../host';
import { NotationIcon } from '../icons/index';
import { ToneIcon } from '../icons/ToneIcon';
import { useBarsCompact } from '../layout/useBarsCompact';
import { Hint } from '../controls/Hint';
import { AudioOutputSelect, audioOutputSelectable } from './AudioOutputSelect';
import { SynthLoadIndicator } from './SynthLoadIndicator';
import type { TransportBinding } from './usePlayerBinding';
import { useOnPositionFrame, usePositionReadout } from './usePositionReadout';
import type { PositionSource } from './usePositionReadout';

/**
 * The master fader's step: a whole percent. Stated because a native slider's
 * default is continuous: without it the store's `masterVolume` held whatever
 * fraction the finger stopped on (0.4273…).
 */
const VOLUME_STEP = 0.01;

/** React Native's minimum touch target: 48dp on Android, 44pt elsewhere. */
const TOUCH_TARGET = UI_PLATFORM === 'android' ? 48 : 44;

/**
 * The transport methods this bar actually calls, plus the `bus` its
 * position-driven readouts read from. A `Pick` rather than the whole
 * `PlaybackAdapter`, so a host with its own `PlayerBinding` (music_lib's
 * `bindPlayer`) plus the raw player's own `bus` satisfies this structurally,
 * with no adapter shim of its own: the published-snapshot page does exactly
 * that.
 */
export type TransportController = {
  togglePlay: () => void | Promise<void>;
  pause: () => void;
  goToStart: () => void;
  toggleLoop: () => void;
  setMetronome: (enabled: boolean) => void;
  seek: (tick: number) => void;
  setTempoMultiplier: (multiplier: number) => void;
  setMasterVolume: (volume: number) => void;
  bus: PlaybackBus;
};

/** The transport settings a player binding mirrors into the store it binds. */
export type TransportSettings = {
  state: TransportState;
  loopRange: ScoreRange | null;
  tempoMultiplier: number;
  metronome: boolean;
  masterVolume: number;
  synthLoad: PlaybackLoadState;
};

/** What the bar reads from a store: the score being edited and the settings. */
export type TransportBarState = EditingState & TransportSettings;

/** A store read as a hook, for a control that only reads one setting. */
type SettingsStore = <U>(selector: (state: TransportSettings) => U) => U;

/**
 * How the bar is driven: `controller` (operations plus a `PlaybackBus`), or
 * the per-document binding `transport` (`usePlayerBinding`), which carries
 * its own position subscription. Exactly one.
 */
type TransportDrive =
  | { controller: TransportController; transport?: undefined }
  | { transport: TransportBinding; controller?: undefined };

export type TransportBarProps<T extends TransportBarState = TransportBarState> =
  TransportDrive & {
    /**
     * The store whose settings are read and whose tempo is written: the
     * app-wide store by default (`useAppStore`), a document's, a published
     * page's own, or a test's isolated one.
     */
    store?: EditingStoreApi<T>;
    /**
     * The score the readouts measure. Defaults to the store's own; a host
     * that already holds it (a document screen) may pass it.
     */
    score?: Score | null;
    /**
     * Whether the piano keyboard below is collapsed, and how to toggle it.
     *
     * The keyboard's own header bar used to carry this. Optional so the bar
     * still renders standalone in a test, and so a host with no keyboard
     * below it simply does not offer the control rather than offering a dead
     * one.
     */
    keyboardCollapsed?: boolean;
    onToggleKeyboard?: () => void;
    /**
     * The Spatial 3D view: whether it is showing in place of the notation,
     * and how to toggle it. Optional for the same reasons as the keyboard's:
     * a host with nothing to swap the view with does not offer a dead
     * control.
     */
    spatialActive?: boolean;
    onToggleSpatial?: () => void;
    /**
     * On a page nobody edits (a published score). The tempo is the one
     * control on this bar that changes the *score* rather than the playback,
     * so it is shown as a readout, not the button that opens a field;
     * everything else is playback and stays.
     */
    readOnly?: boolean;
    /**
     * Keeps Play off while something else owns the score (a generation job
     * writing it live). Everything else on the bar still works: reset, the
     * position controls, loop, metronome, tempo and volume change nothing
     * the job is about to replace.
     */
    playDisabled?: boolean;
    /**
     * Reports a transport button press to the host's analytics. Optional (a
     * no-op by default) so the bar reaches no app analytics of its own.
     */
    trackButtonClick?: (name: string) => void;
  };

/** The operations and positions the bar's parts use, however it was driven. */
type Transport = Omit<TransportController, 'bus'> & PositionSource;

export function TransportBar<T extends TransportBarState = TransportBarState>({
  store = useAppStore as unknown as EditingStoreApi<T>,
  score: scoreProp,
  transport: binding,
  controller,
  keyboardCollapsed,
  onToggleKeyboard,
  spatialActive,
  onToggleSpatial,
  readOnly = false,
  playDisabled = false,
  trackButtonClick,
}: TransportBarProps<T>) {
  const t = useT();
  /*
    One shape for the rest of the bar, whichever way it was driven: the
    operations, and a position source. A binding is both already; a
    controller's positions are its bus's, which is a `PositionSource` as it
    stands (`onPosition` and the `positionTick` snapshot).
  */
  const transport = useMemo<Transport>(() => {
    if (binding) return binding;
    const { bus, ...operations } = controller;
    return {
      ...operations,
      onPosition: fn => bus.onPosition(fn),
      get positionTick() {
        return bus.positionTick;
      },
    };
  }, [binding, controller]);
  // Measured from the bar's own width, so the compact arrangement follows a
  // window resize rather than being decided by the device.
  const { size: barSize, onSize: onBarSize } = useContainerSize();
  const compact = useBarsCompact(barSize.width);
  const [moreOpen, setMoreOpen] = useState(false);

  const storeScore = store(s => s.score);
  const score = scoreProp === undefined ? storeScore : scoreProp;
  // `state` is deliberately not read here on the web: `PlayPauseButton` is
  // the only control that needs it, and it subscribes for itself.
  const loop = store(s => s.loopRange !== null);
  const metronome = store(s => s.metronome);
  const speed = store(s => s.tempoMultiplier);
  const settings = store as unknown as SettingsStore;

  const hasScore = score !== null;
  // Rounded for display as well as on commit: a score can arrive carrying a
  // fractional tempo from a MIDI file or a detected one from audio import,
  // and "119.87421 BPM" in the transport is noise, not precision.
  const currentBpm = openingTempoBpm(score);
  // To the end of the *longest* track, floored at one tick: music_types'
  // rule.
  const { maxTick, totalSeconds } = useMemo(
    () => transportExtent(score),
    [score]
  );
  // Score-time seconds via the same TempoMap the playback engine schedules
  // with, so the elapsed readout advances exactly 1 second per wall-clock
  // second at 1x speed: a live check that playback runs at the score's real
  // tempo.
  const tempoMap = useMemo(
    () => (score ? new TempoMap([...score.tempoMap], score.ppq) : null),
    [score]
  );

  const [tempoDraft, setTempoDraft] = useState('');
  const [editingTempo, setEditingTempo] = useState(false);

  const beginEditTempo = (): void => {
    if (!hasScore) return;
    setTempoDraft(String(currentBpm));
    setEditingTempo(true);
  };

  const commitTempo = (): void => {
    setEditingTempo(false);
    // The field's rule: blank is no change, the rest is rounded (a stepper or
    // a paste can put "104.5" here, and a tempo shown rounded but stored
    // unrounded reads back differently next time) and bounded to the tempos
    // the validator accepts, and the tempo already there is not an undo
    // entry.
    commitOpeningTempoText(store, tempoDraft);
  };

  const handleTempoKeyDown = (event: UiKeyboardEvent): void => {
    if (event.key === 'Enter') {
      // Commit directly rather than delegating to onBlur: the field unmounts
      // immediately after (editingTempo -> false), so a real blur may never
      // arrive in time to fire it.
      commitTempo();
    } else if (event.key === 'Escape') {
      setEditingTempo(false);
    }
  };

  // Each control, defined once and placed either on the bar or in the "more"
  // sheet, so the two arrangements cannot drift.
  const resetButton = (
    <IconButton
      label={t('transport.goToStart')}
      disabled={!hasScore}
      onClick={() => {
        // Reset: stop where you are and go back to the beginning.
        transport.pause();
        transport.goToStart();
      }}
    >
      <NotationIcon name='GoToStartIcon' />
    </IconButton>
  );
  const playButton = (
    <StorePlayPauseButton
      store={settings}
      disabled={!hasScore || playDisabled}
      transport={transport}
      {...(trackButtonClick ? { trackButtonClick } : {})}
    />
  );
  /*
    Loop and metronome are toggles, and say so the way every toggle on a bar
    does: `pressed` reported to the accessibility layer, filled on the web and
    tinted with the accent on React Native. The loop is the binding's rule:
    the selection when there is one, else the whole score.
  */
  const loopButton = (
    <IconButton
      label={t('transport.toggleLoop')}
      pressed={loop}
      disabled={!hasScore}
      onClick={() => transport.toggleLoop()}
    >
      {tone => <ToneIcon name='loop' {...(tone ? { tone } : {})} />}
    </IconButton>
  );
  const metronomeButton = (
    <IconButton
      label={t('transport.toggleMetronome')}
      pressed={metronome}
      disabled={!hasScore}
      onClick={() => transport.setMetronome(!metronome)}
    >
      {tone => (
        <NotationIcon name='MetronomeIcon' {...(tone ? { tone } : {})} />
      )}
    </IconButton>
  );
  const measureBeat = (
    <MeasureBeatReadout score={score} transport={transport} />
  );
  /*
    The BPM, edited in place: a button that becomes a field. A read-only host
    shows it as a readout instead: no score edit is reachable there.
  */
  const tempoText = `${currentBpm} BPM`;
  const tempoControl = readOnly ? (
    <Region
      aria-label={t('transport.tempoBpm')}
      className={
        IS_WEB
          ? cn(BAR_TEXT_CLASS, 'min-w-[72px] justify-center')
          : 'justify-center px-2'
      }
      {...(IS_WEB ? {} : { style: { minHeight: TOUCH_TARGET } })}
    >
      <Text
        as='span'
        className={
          IS_WEB
            ? 'text-sm leading-none text-foreground'
            : 'text-foreground text-sm tabular-nums'
        }
      >
        {tempoText}
      </Text>
    </Region>
  ) : editingTempo ? (
    <Hint content={t('transport.tempoHint')}>
      <Input
        type='number'
        // The digits-only pad on a touch keyboard.
        {...(IS_WEB ? {} : { inputMode: 'numeric' as const })}
        aria-label={t('transport.tempoBpm')}
        value={tempoDraft}
        autoFocus
        onChange={(event: UiChangeEvent) => setTempoDraft(event.target.value)}
        onBlur={commitTempo}
        onKeyDown={handleTempoKeyDown}
        className={IS_WEB ? cn(BAR_TEXT_CLASS, 'w-[84px]') : 'w-20'}
      />
    </Hint>
  ) : (
    <IconButton
      label={t('transport.tempoBpm')}
      hint={t('transport.editTempo')}
      disabled={!hasScore}
      onClick={beginEditTempo}
      {...(IS_WEB
        ? {
            shape: 'text' as const,
            className:
              'min-w-[72px] justify-center disabled:cursor-default enabled:cursor-pointer',
          }
        : {})}
    >
      {IS_WEB ? (
        tempoText
      ) : (
        <Text className='text-foreground text-sm tabular-nums'>
          {tempoText}
        </Text>
      )}
    </IconButton>
  );
  const speedSelect = (
    <ToolbarSelect
      label={t('transport.speed')}
      hint={t('transport.speedMultiplier')}
      options={PLAYBACK_SPEEDS.map(value => ({
        value: String(value),
        label: `${value}x`,
      }))}
      value={String(speed)}
      onChange={value => transport.setTempoMultiplier(Number(value))}
      // Opens *upward*: the bar sits at the bottom of the window, so a menu
      // dropping below the trigger is clipped by the viewport.
      side='top'
      {...(IS_WEB ? { className: 'min-w-[64px]' } : {})}
    >
      {IS_WEB ? undefined : (
        <Text className='text-foreground text-sm'>{`${speed}x`}</Text>
      )}
    </ToolbarSelect>
  );
  const outputSelect = <AudioOutputSelect />;
  const volumeControl = <MasterVolume store={settings} transport={transport} />;
  const positionScrubber = (
    <PositionScrubber
      maxTick={maxTick}
      disabled={!hasScore}
      transport={transport}
    />
  );
  const timecode = (
    <Timecode
      transport={transport}
      tempoMap={tempoMap}
      maxTick={maxTick}
      totalSeconds={totalSeconds}
    />
  );
  /*
    The Spatial and keyboard toggles: on/off switches for something on screen,
    filled with the accent while on. They are views you step into, not
    settings, so a compact bar keeps them on the bar rather than in the sheet.
    The keyboard toggle is here, rightmost, rather than on a bar of the
    keyboard's own: that cost a whole row to hold one button, and put the
    control that *reveals* the keyboard inside the thing it reveals.
  */
  const spatialLabel = spatialActive
    ? t('editor.hideSpatial')
    : t('editor.showSpatial');
  const spatialButton = onToggleSpatial ? (
    <IconButton
      label={spatialLabel}
      pressed={spatialActive === true}
      fill
      onClick={onToggleSpatial}
    >
      {tone => <ToneIcon name='spatial' {...(tone ? { tone } : {})} />}
    </IconButton>
  ) : null;
  const keyboardLabel = keyboardCollapsed
    ? t('editor.showKeyboard')
    : t('editor.hideKeyboard');
  const keyboardButton = onToggleKeyboard ? (
    <IconButton
      label={keyboardLabel}
      pressed={!keyboardCollapsed}
      fill
      onClick={onToggleKeyboard}
    >
      {tone => (
        <NotationIcon name='PianoKeysIcon' {...(tone ? { tone } : {})} />
      )}
    </IconButton>
  ) : null;
  // Self-effacing: renders nothing once the engine is ready. Last, so it
  // never shifts the controls.
  const loadIndicator = <SynthLoadIndicator store={settings} />;

  if (compact) {
    /*
      A compact window keeps the transport proper (reset, play, the readouts,
      the scrubber, the 3D stage toggle and the keyboard toggle) on the bar,
      and moves the settings (loop, metronome, tempo, speed, output, volume)
      into a "more" sheet, so the full-size controls fit one row instead of
      three.
    */
    const rows: ControlRow[] = [
      { key: 'loop', label: t('transport.toggleLoop'), control: loopButton },
      {
        key: 'metronome',
        label: t('transport.toggleMetronome'),
        control: metronomeButton,
      },
      { key: 'tempo', label: t('transport.tempoBpm'), control: tempoControl },
      { key: 'speed', label: t('transport.speed'), control: speedSelect },
      // Only where there is an output to choose: the control draws nothing
      // on a phone, and a labelled row with nothing in it is worse than none.
      ...(audioOutputSelectable()
        ? [
            {
              key: 'output',
              label: t('transport.audioOutput'),
              control: outputSelect,
            },
          ]
        : []),
      {
        key: 'volume',
        label: t('transport.masterVolume'),
        control: <MasterVolume store={settings} transport={transport} bare />,
      },
    ];
    return (
      <Region
        role='toolbar'
        aria-label={t('transport.transport')}
        onSize={onBarSize}
        className='bg-card flex-row items-center gap-1 px-2 py-1'
      >
        {resetButton}
        {playButton}
        {measureBeat}
        {positionScrubber}
        {timecode}
        <IconButton
          label={t('editor.moreActions')}
          onClick={() => setMoreOpen(true)}
        >
          <ToneIcon name='more' />
        </IconButton>
        {spatialButton}
        {keyboardButton}
        {loadIndicator}
        <ControlsSheet
          open={moreOpen}
          title={t('editor.moreActions')}
          onClose={() => setMoreOpen(false)}
          rows={rows}
        />
      </Region>
    );
  }

  return (
    <Region
      role='toolbar'
      aria-label={t('transport.transport')}
      // Measured only where the arrangement depends on it.
      {...(IS_WEB ? {} : { onSize: onBarSize })}
      className={
        IS_WEB
          ? // One row, scrolled, never wrapped (as the editor toolbar).
            'flex shrink-0 flex-row items-center gap-2 overflow-x-auto border-t border-border px-2 py-1'
          : // Wraps to a second row only where it has to; a window narrow
            // enough crosses the size-class threshold and collapses.
            'bg-card flex-row flex-wrap items-center gap-1 px-2 py-1'
      }
    >
      {resetButton}
      {playButton}
      {loopButton}
      {metronomeButton}
      {measureBeat}
      {tempoControl}
      {speedSelect}
      {outputSelect}
      {volumeControl}
      {positionScrubber}
      {timecode}
      {spatialButton}
      {keyboardButton}
      {loadIndicator}
    </Region>
  );
}

/**
 * The bar's own Play/Pause: reads `state` from the store for itself, so a
 * change of it re-renders one button rather than the bar.
 */
function StorePlayPauseButton({
  store,
  disabled,
  transport,
  trackButtonClick,
}: {
  store: SettingsStore;
  disabled: boolean;
  transport: Pick<TransportController, 'togglePlay'>;
  trackButtonClick?: (name: string) => void;
}) {
  const playing = store(s => s.state) === 'playing';
  return (
    <PlayPauseButton
      playing={playing}
      disabled={disabled}
      onClick={() => {
        trackButtonClick?.(playing ? 'pause' : 'play');
        void transport.togglePlay();
      }}
    />
  );
}

/**
 * Play/Pause, and the only control that knows the synth may not be ready.
 *
 * Its own subscriber for the reason the position readouts are: the load
 * reports per percent, and read at the bar's top level each of those would
 * re-render every control in the row. Here it touches one button.
 *
 * Busy and refusing a press while preparing, rather than showing a Play the
 * engine cannot honour. The transport used to claim "playing" through the
 * whole first load, and the caret (which interpolates from elapsed real time
 * between position reports) ran on ahead through several silent bars before
 * snapping back when the music actually started.
 *
 * Whether the engine is up is the player's own readiness, read by
 * music_player's `usePlaybackReadiness`, not the store's load state: the
 * store only hears about a load that something started.
 *
 * - **React Native** lets the hook start the load the moment this button is
 *   on screen, so the spinner is the first thing shown and Play the second,
 *   on every path in. Only the first bring-up blocks: once up, the engine
 *   stays `ready` for the session.
 * - **The web** cannot: audio activation needs a user gesture, so an idle
 *   Play button stays enabled and `togglePlay` starts the load from its
 *   click. An active load still shows the spinner until the engine is ready.
 */
export function PlayPauseButton({
  playing,
  disabled = false,
  onClick,
}: {
  playing: boolean;
  disabled?: boolean;
  onClick: () => void;
}) {
  const t = useT();
  const player = getMusicPlayerIfInitialized();
  const readiness = usePlaybackReadiness(player, READINESS_OPTIONS);
  // The player package maps an idle engine to `preparing` even when the host
  // opts out of preloading. The web keeps Play available for the gesture.
  const preparing =
    readiness === 'preparing' && !(IS_WEB && player?.readiness === 'notReady');
  const label = preparing
    ? t('transport.preparingUnknown')
    : playing
      ? t('transport.pause')
      : t('transport.play');
  return (
    <IconButton
      label={label}
      loading={preparing}
      disabled={disabled}
      onClick={onClick}
    >
      <ToneIcon name={playing ? 'pause' : 'play'} />
    </IconButton>
  );
}

/** The web does not preload: its engine starts from the Play gesture. */
const READINESS_OPTIONS = IS_WEB ? { prepare: false } : {};

/** A readout on the bar: named for assistive technology, hinted on hover. */
function Readout({
  label,
  hint,
  testID,
  className,
  textClassName,
  children,
}: {
  label: string;
  hint: string;
  testID?: string;
  className: string;
  textClassName: string;
  children: ReactNode;
}) {
  return (
    <Hint content={hint}>
      {/* The name sits on the wrapper: a text takes no test id of its own. */}
      <Region
        aria-label={label}
        {...(testID ? { testID } : {})}
        className={className}
      >
        <Text as='span' className={textClassName}>
          {children}
        </Text>
      </Region>
    </Hint>
  );
}

/**
 * Bar and beat. Its own subscriber, so a position report re-renders these
 * two numbers and nothing else.
 *
 * `barBeatForTick` numbers bars as the inspector and "go to bar N" do (a
 * pickup is not bar 1), and `formatBarBeat` floors the beat, so the same
 * position reads the same everywhere.
 */
export const MeasureBeatReadout = memo(function MeasureBeatReadout({
  score,
  transport,
}: {
  score: Score | null;
  transport: PositionSource;
}) {
  const t = useT();
  const readout = usePositionReadout(transport, tick =>
    formatBarBeat(score ? barBeatForTick(score, tick) : null)
  );
  return (
    <Readout
      label={t('transport.measureBeat')}
      hint={t('transport.measureBeat')}
      // `tabular-nums` because the digits change under the reader: with
      // proportional figures "1.1" and "1.4" are different widths, so the
      // centred text shuffled on every beat.
      className={IS_WEB ? 'min-w-[40px] text-center' : 'w-20'}
      textClassName={
        IS_WEB
          ? 'text-sm tabular-nums text-foreground'
          : 'text-foreground text-center text-base tabular-nums'
      }
    >
      {readout}
    </Readout>
  );
});

/** Elapsed time over total. Also its own subscriber, for the same reason. */
export const Timecode = memo(function Timecode({
  transport,
  tempoMap,
  maxTick,
  totalSeconds,
}: {
  transport: PositionSource;
  tempoMap: TempoMap | null;
  maxTick: number;
  totalSeconds: number;
}) {
  const t = useT();
  const elapsed = usePositionReadout(transport, tick =>
    formatTimecode(
      tempoMap ? tempoMap.ticksToSeconds(Math.min(tick, maxTick)) : 0
    )
  );
  return (
    <Readout
      label={t('transport.time')}
      hint={t('transport.elapsed')}
      testID='playback-timecode'
      className={IS_WEB ? 'min-w-[104px] text-right' : 'w-32'}
      textClassName={
        IS_WEB
          ? 'text-sm tabular-nums text-foreground'
          : 'text-foreground text-right text-sm tabular-nums'
      }
    >
      {`${elapsed} / ${formatTimecode(totalSeconds)}`}
    </Readout>
  );
});

/**
 * Where you are, and where you can drag to.
 *
 * Painted from a local draft while dragging, so the fill follows the thumb
 * rather than waiting for the engine's next position report: seeking is a
 * round trip (the engine reseeks its queue, silences what was sounding and
 * reports back), and a fill that only moved when that came home trailed the
 * thumb by a visible moment.
 *
 * **When it seeks is the one place the platforms deliberately differ.** The
 * web seeks on every event: scrubbing is meant to be heard as you do it, a
 * mouse drag is cheap, and seeking is not an undo entry. React Native seeks
 * on release: a seek rebuilds the engine's lookahead, and doing that per
 * frame while a finger moves is what makes a scrubber stutter.
 */
export const PositionScrubber = memo(function PositionScrubber({
  maxTick,
  disabled = false,
  transport,
}: {
  maxTick: number;
  disabled?: boolean;
  transport: PositionSource & Pick<TransportController, 'seek'>;
}) {
  const t = useT();
  // From where the playhead already is, not from 0: a scrubber mounted while
  // paused mid-score gets no report to correct it until something plays.
  const [tick, setTick] = useState(() => transport.positionTick ?? 0);
  const [draft, setDraft] = useState<number | null>(null);
  useOnPositionFrame(transport, setTick);
  const reported = Math.min(tick, maxTick);
  // The web's draft follows the reported position whenever that changes, so
  // playback still moves the thumb and letting go leaves it wherever the
  // transport actually is. A touch drag holds its draft until release.
  useEffect(() => {
    if (IS_WEB) setDraft(null);
  }, [reported]);

  return (
    <Region
      className={
        IS_WEB ? 'flex min-w-[120px] flex-1 items-center' : 'min-w-24 flex-1'
      }
    >
      <Hint content={t('transport.scrub')} fill>
        <LevelSlider
          label={t('transport.position')}
          value={draft ?? reported}
          min={0}
          max={maxTick}
          step={1}
          disabled={disabled}
          onChange={next => {
            setDraft(next);
            if (IS_WEB) transport.seek(next);
          }}
          {...(IS_WEB
            ? {}
            : {
                onSlidingComplete: (next: number) => {
                  setDraft(null);
                  transport.seek(next);
                },
              })}
        />
      </Hint>
    </Region>
  );
});

/**
 * The master volume as a self-contained control: its own draft seeded from
 * the store's `masterVolume`, so the fill follows the thumb rather than
 * waiting for the value to come back through the binding and the store. The
 * gain itself is set on every movement: a master fader that only took effect
 * on release would be useless.
 *
 * Exported so a playback-only transport (the player app's) can compose the
 * same control the editor bar uses. `bare` is the slider alone, for a row
 * that already carries the label (the compact bar's "more" sheet).
 */
export const MasterVolume = memo(function MasterVolume({
  store,
  transport,
  bare = false,
}: {
  store: <U>(selector: (state: { masterVolume: number }) => U) => U;
  transport: Pick<TransportController, 'setMasterVolume'>;
  bare?: boolean;
}) {
  const t = useT();
  const masterVolume = store(s => s.masterVolume);
  const [volumeDraft, setVolumeDraft] = useState(masterVolume);
  useEffect(() => setVolumeDraft(masterVolume), [masterVolume]);
  const slider = (
    <LevelSlider
      {...(IS_WEB || bare ? {} : { className: 'flex-1' })}
      label={t('transport.masterVolume')}
      value={volumeDraft}
      min={0}
      max={1}
      step={VOLUME_STEP}
      onChange={next => {
        setVolumeDraft(next);
        transport.setMasterVolume(next);
      }}
    />
  );
  if (bare) return <Region className='w-40'>{slider}</Region>;
  return (
    <Region
      className={
        IS_WEB
          ? 'flex w-[120px] flex-row items-center gap-2'
          : 'w-32 flex-row items-center gap-1'
      }
    >
      <Text as='span' className='text-foreground text-sm'>
        {t('transport.volume')}
      </Text>
      {slider}
    </Region>
  );
});
