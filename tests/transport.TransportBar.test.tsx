/**
 * The playback bar, on the web side of its leaves (jsdom): what each control
 * is called, what it moves, and what the bar says while the engine loads.
 * The React Native arrangement (compact sheet, seek on release) is held down
 * by `music_app_rn`'s `transport-mirror.test.tsx`.
 */
import './web-host';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, screen } from '@testing-library/react';
import {
  initializeMusicPlayer,
  resetMusicPlayer,
} from '@sudobility/music_player/core';
import { MockMusicPlayer } from '@sudobility/music_player/mocks';
import { createAppStore } from '@sudobility/music_lib';
import { twinkleScore } from '@sudobility/music_types/test';
import {
  AudioOutputSelect,
  SpatialSection,
  TransportBar,
  audioOutputSelectable,
} from '../src/transport';
import type { TransportController } from '../src/transport';
import { KEY_TEXTS, renderWithHost } from './render';

function makeStore(withScore = true) {
  const store = createAppStore({ context: {} });
  if (withScore) store.getState().setScore(twinkleScore());
  return store;
}

function makeController(): TransportController {
  return {
    // A real bus: the scrubber and the readouts read the playhead from it.
    bus: new MockMusicPlayer().bus,
    togglePlay: vi.fn(),
    pause: vi.fn(),
    goToStart: vi.fn(),
    toggleLoop: vi.fn(),
    setMetronome: vi.fn(),
    seek: vi.fn(),
    setTempoMultiplier: vi.fn(),
    setMasterVolume: vi.fn(),
  };
}

afterEach(() => {
  resetMusicPlayer();
  vi.unstubAllGlobals();
});

describe('TransportBar', () => {
  it('is a named toolbar whose buttons reach the controller', () => {
    const controller = makeController();
    renderWithHost(
      <TransportBar store={makeStore()} controller={controller} />
    );
    expect(
      screen.getByRole('toolbar', { name: 'Playback transport' })
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Play' }));
    expect(controller.togglePlay).toHaveBeenCalledTimes(1);

    // Reset: stop where you are and go back to the beginning.
    fireEvent.click(screen.getByRole('button', { name: 'Go to start' }));
    expect(controller.pause).toHaveBeenCalledTimes(1);
    expect(controller.goToStart).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole('button', { name: 'Toggle loop' }));
    expect(controller.toggleLoop).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole('button', { name: 'Toggle metronome' }));
    expect(controller.setMetronome).toHaveBeenCalledWith(true);
  });

  it('reports loop and metronome as toggles, read back from the store', () => {
    const store = makeStore();
    renderWithHost(
      <TransportBar store={store} controller={makeController()} />
    );
    const metronome = screen.getByRole('button', { name: 'Toggle metronome' });
    expect(metronome).toHaveAttribute('aria-pressed', 'false');
    act(() => store.getState().setMetronome(true));
    expect(metronome).toHaveAttribute('aria-pressed', 'true');
  });

  it('disables what needs a score when there is none', () => {
    renderWithHost(
      <TransportBar store={makeStore(false)} controller={makeController()} />
    );
    expect(screen.getByRole('button', { name: 'Play' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Go to start' })).toBeDisabled();
    expect(screen.getByLabelText('Playback position')).toBeDisabled();
  });

  it('keeps Play off while something else owns the score', () => {
    renderWithHost(
      <TransportBar
        store={makeStore()}
        controller={makeController()}
        playDisabled
      />
    );
    expect(screen.getByRole('button', { name: 'Play' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Go to start' })).toBeEnabled();
  });

  it('seeks on every scrub event and paints from the draft', () => {
    const controller = makeController();
    renderWithHost(
      <TransportBar store={makeStore()} controller={controller} />
    );
    const scrubber = screen.getByLabelText('Playback position');
    fireEvent.change(scrubber, { target: { value: '480' } });
    expect(controller.seek).toHaveBeenCalledWith(480);
    expect(scrubber).toHaveValue('480');
    // The transport reporting where it actually is moves the thumb there.
    act(() => controller.bus.publishPosition(960));
    expect(scrubber).toHaveValue('960');
  });

  it('follows the playhead in the bar:beat readout and the timecode', () => {
    const controller = makeController();
    const store = makeStore();
    renderWithHost(<TransportBar store={store} controller={controller} />);
    const readout = screen.getByLabelText('Current bar and beat');
    const before = readout.textContent;
    const timecode = screen.getByTestId('playback-timecode');
    expect(timecode.textContent).toMatch(/^0:00\.0 \/ \d+:\d\d\.\d$/);
    const ppq = store.getState().score!.ppq;
    act(() => controller.bus.publishPosition(ppq * 64));
    expect(readout.textContent).not.toBe(before);
    expect(timecode.textContent).not.toMatch(/^0:00\.0 /);
  });

  it('sets the master volume on every movement, in whole percents', () => {
    const controller = makeController();
    renderWithHost(
      <TransportBar store={makeStore()} controller={controller} />
    );
    const fader = screen.getByRole('slider', { name: 'Master volume' });
    expect(fader).toHaveAttribute('step', '0.01');
    fireEvent.change(fader, { target: { value: '0.4' } });
    expect(controller.setMasterVolume).toHaveBeenCalledWith(0.4);
  });

  it('edits the tempo in place: a button that becomes a field', () => {
    const store = makeStore();
    renderWithHost(
      <TransportBar store={store} controller={makeController()} />
    );
    fireEvent.click(screen.getByRole('button', { name: 'Tempo (BPM)' }));
    const field = screen.getByRole('spinbutton', { name: 'Tempo (BPM)' });
    fireEvent.change(field, { target: { value: '104.5' } });
    fireEvent.keyDown(field, { key: 'Enter' });
    // Rounded on commit, and the field gives way to the button again.
    expect(
      screen.getByRole('button', { name: 'Tempo (BPM)' })
    ).toHaveTextContent('105 BPM');
    expect(store.getState().score!.tempoMap[0]!.bpm).toBe(105);
  });

  it('abandons the tempo edit on Escape', () => {
    const store = makeStore();
    const before = store.getState().score!.tempoMap[0]!.bpm;
    renderWithHost(
      <TransportBar store={store} controller={makeController()} />
    );
    fireEvent.click(screen.getByRole('button', { name: 'Tempo (BPM)' }));
    const field = screen.getByRole('spinbutton', { name: 'Tempo (BPM)' });
    fireEvent.change(field, { target: { value: '33' } });
    fireEvent.keyDown(field, { key: 'Escape' });
    expect(store.getState().score!.tempoMap[0]!.bpm).toBe(before);
  });

  it('shows the tempo as plain text on a read-only host', () => {
    renderWithHost(
      <TransportBar
        store={makeStore()}
        controller={makeController()}
        readOnly
      />
    );
    expect(screen.queryByRole('button', { name: 'Tempo (BPM)' })).toBeNull();
    expect(screen.getByLabelText('Tempo (BPM)')).toHaveTextContent(/\d+ BPM/);
  });

  it('offers the speed as a named select', () => {
    renderWithHost(
      <TransportBar store={makeStore()} controller={makeController()} />
    );
    expect(
      screen.getByRole('combobox', { name: 'Playback speed' })
    ).toHaveTextContent('1x');
  });

  it('offers the Spatial and keyboard toggles only to a host that has them', () => {
    const onToggleSpatial = vi.fn();
    const onToggleKeyboard = vi.fn();
    const { rerender } = renderWithHost(
      <TransportBar store={makeStore()} controller={makeController()} />
    );
    expect(screen.queryByRole('button', { name: /spatial/i })).toBeNull();
    expect(screen.queryByRole('button', { name: /keyboard/i })).toBeNull();
    rerender(
      <TransportBar
        store={makeStore()}
        controller={makeController()}
        spatialActive
        onToggleSpatial={onToggleSpatial}
        keyboardCollapsed
        onToggleKeyboard={onToggleKeyboard}
      />
    );
    const spatial = screen.getByRole('button', { name: 'Hide Spatial view' });
    expect(spatial).toHaveAttribute('aria-pressed', 'true');
    fireEvent.click(spatial);
    expect(onToggleSpatial).toHaveBeenCalledTimes(1);
    const keyboard = screen.getByRole('button', { name: 'Show keyboard' });
    expect(keyboard).toHaveAttribute('aria-pressed', 'false');
    fireEvent.click(keyboard);
    expect(onToggleKeyboard).toHaveBeenCalledTimes(1);
  });

  it('reports a play press to the host analytics', () => {
    const trackButtonClick = vi.fn();
    renderWithHost(
      <TransportBar
        store={makeStore()}
        controller={makeController()}
        trackButtonClick={trackButtonClick}
      />
    );
    fireEvent.click(screen.getByRole('button', { name: 'Play' }));
    expect(trackButtonClick).toHaveBeenCalledWith('play');
  });
});

describe('TransportBar: synth loading', () => {
  it('says nothing while the engine is idle or ready', () => {
    const store = makeStore();
    renderWithHost(
      <TransportBar store={store} controller={makeController()} />
    );
    expect(screen.queryByRole('progressbar')).toBeNull();
    act(() => store.getState().setSynthLoad({ status: 'ready' }));
    expect(screen.queryByRole('progressbar')).toBeNull();
  });

  it('shows how far the download has got', () => {
    const store = makeStore();
    renderWithHost(
      <TransportBar store={store} controller={makeController()} />
    );
    act(() =>
      store.getState().setSynthLoad({ status: 'loading', fraction: 0.4 })
    );
    const bar = screen.getByRole('progressbar', {
      name: 'Preparing instruments',
    });
    expect(bar).toHaveAttribute('aria-valuenow', '40');
    expect(screen.getByText(/Preparing instruments 40%/)).toBeInTheDocument();
  });

  it('drops the percentage when there is no measurable progress', () => {
    const store = makeStore();
    renderWithHost(
      <TransportBar store={store} controller={makeController()} />
    );
    act(() =>
      store.getState().setSynthLoad({ status: 'loading', fraction: null })
    );
    const bar = screen.getByRole('progressbar', {
      name: 'Preparing instruments',
    });
    expect(bar).not.toHaveAttribute('aria-valuenow');
    expect(screen.getByText('Preparing instruments')).toBeInTheDocument();
  });

  it('says so when the instruments cannot be loaded, and leaves Play usable', () => {
    const store = makeStore();
    renderWithHost(
      <TransportBar store={store} controller={makeController()} />
    );
    act(() =>
      store.getState().setSynthLoad({ status: 'failed', message: 'boom' })
    );
    expect(screen.getByText('Instruments failed to load')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Play' })).toBeEnabled();
  });

  it('cannot be told to play while the instruments are still loading', () => {
    const player = new MockMusicPlayer();
    initializeMusicPlayer(player);
    renderWithHost(
      <TransportBar store={makeStore()} controller={makeController()} />
    );
    expect(screen.getByRole('button', { name: 'Play' })).toBeEnabled();
    act(() => player.emitLoadState({ status: 'loading', fraction: 0.4 }));
    const button = screen.getByRole('button', {
      name: 'Preparing instruments',
    });
    expect(button).toBeDisabled();
    expect(button).toHaveAttribute('aria-busy', 'true');
    expect(screen.queryByRole('button', { name: 'Play' })).toBeNull();
    act(() => player.emitLoadState({ status: 'ready' }));
    expect(screen.getByRole('button', { name: 'Play' })).toBeEnabled();
  });

  it('keeps Play available for the gesture that starts a cold web engine', () => {
    const player = new MockMusicPlayer();
    player.readiness = 'notReady';
    initializeMusicPlayer(player);
    const controller = makeController();
    renderWithHost(
      <TransportBar store={makeStore()} controller={controller} />
    );
    expect(player.prepareCalls).toBe(0);
    const play = screen.getByRole('button', { name: 'Play' });
    expect(play).toBeEnabled();
    fireEvent.click(play);
    expect(controller.togglePlay).toHaveBeenCalledTimes(1);
  });
});

describe('AudioOutputSelect', () => {
  it('renders nothing where the browser cannot route the synth', () => {
    // jsdom has no `AudioContext.setSinkId`.
    expect(audioOutputSelectable()).toBe(false);
    const { container } = renderWithHost(<AudioOutputSelect />);
    expect(container).toBeEmptyDOMElement();
  });
});

describe('AudioOutputSelect, where the browser can route', () => {
  it('is a named select that lists the outputs as it mounts', async () => {
    vi.stubGlobal(
      'AudioContext',
      class {
        setSinkId() {}
      }
    );
    const enumerateDevices = vi.fn(async () => [
      { kind: 'audiooutput', deviceId: 'usb', label: 'USB DAC' },
    ]);
    vi.stubGlobal('navigator', { mediaDevices: { enumerateDevices } });
    initializeMusicPlayer(
      Object.assign(new MockMusicPlayer(), {
        setAudioOutputDevice: async () => {},
        getAudioOutputDeviceId: () => '',
      })
    );
    renderWithHost(<AudioOutputSelect />, { texts: KEY_TEXTS });
    // Opening the Radix menu needs layout jsdom does not have; the routing
    // itself is held by `transport.pairs.test.tsx`.
    expect(
      screen.getByRole('combobox', { name: 'transport.audioOutput' })
    ).toBeInTheDocument();
    await vi.waitFor(() => expect(enumerateDevices).toHaveBeenCalled());
  });
});

describe('SpatialSection', () => {
  it('leaves switching the mix to the web host', () => {
    // The stage draws nothing without WebGL; what is held here is that the
    // web section does not switch the Unplugged mix on by mounting.
    vi.stubGlobal(
      'ResizeObserver',
      class {
        observe() {}
        unobserve() {}
        disconnect() {}
      }
    );
    const store = makeStore();
    const setUnpluggedActive = vi.spyOn(store.getState(), 'setUnpluggedActive');
    renderWithHost(<SpatialSection store={store} />);
    expect(setUnpluggedActive).not.toHaveBeenCalled();
  });
});
