/**
 * The web sides of the transport's platform pairs: `Hint` and the audio
 * outputs service. Their React Native sides run in `music_app_rn` (jest).
 */
import './web-host';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import {
  initializeMusicPlayer,
  resetMusicPlayer,
} from '@sudobility/music_player/core';
import { MockMusicPlayer } from '@sudobility/music_player/mocks';
import { Hint } from '../src/controls/Hint';
import { audioOutputs } from '../src/transport/audio-outputs';

afterEach(() => {
  resetMusicPlayer();
  vi.unstubAllGlobals();
});

describe('Hint (web)', () => {
  it('wraps its control, full width when asked', () => {
    render(
      <Hint content='Scrub' fill>
        <button type='button'>Seek</button>
      </Hint>
    );
    const button = screen.getByRole('button', { name: 'Seek' });
    // The tooltip's own wrapper takes no class through the contract: a
    // full-width column around it stretches it.
    expect(button.parentElement?.parentElement).toHaveClass(
      'flex',
      'w-full',
      'flex-col'
    );
  });
});

describe('audioOutputs (web)', () => {
  function stubBrowser(devices: Array<Partial<MediaDeviceInfo>>) {
    vi.stubGlobal(
      'AudioContext',
      class {
        setSinkId() {}
      }
    );
    vi.stubGlobal('navigator', {
      mediaDevices: { enumerateDevices: async () => devices },
    });
  }

  it('is unsupported without `setSinkId`, devices and a routable player', () => {
    expect(audioOutputs.supported()).toBe(false);
    stubBrowser([]);
    // A browser that could, but no player that can be routed.
    expect(audioOutputs.supported()).toBe(false);
  });

  it('lists the default first, then the real outputs, and routes through the player', async () => {
    stubBrowser([
      { kind: 'audioinput', deviceId: 'mic', label: 'Mic' },
      { kind: 'audiooutput', deviceId: 'default', label: 'Default' },
      { kind: 'audiooutput', deviceId: 'usb', label: 'USB DAC' },
    ]);
    const setAudioOutputDevice = vi.fn(async () => {});
    const player = Object.assign(new MockMusicPlayer(), {
      setAudioOutputDevice,
      getAudioOutputDeviceId: () => '',
    });
    initializeMusicPlayer(player);
    expect(audioOutputs.supported()).toBe(true);
    expect(audioOutputs.canChoose()).toBe(false);

    const listed = await audioOutputs.list();
    expect(listed.map(device => device.name)).toEqual(['', 'USB DAC']);
    expect(listed[0]!.isDefault).toBe(true);
    // Nothing chosen yet: the default's id.
    expect(audioOutputs.selected()).toBe(listed[0]!.id);

    await audioOutputs.select('usb');
    expect(setAudioOutputDevice).toHaveBeenLastCalledWith('usb');
    // The default is the player's empty device id.
    await audioOutputs.select(listed[0]!.id);
    expect(setAudioOutputDevice).toHaveBeenLastCalledWith('');
  });
});
