/**
 * The web host's platform services, as `music_app` registers them
 * (`src/config/musicUiServices.ts` there is the same code). The library holds
 * no browser code; its tests register these so the shared components run as
 * they do in the web app.
 */
import { getMusicPlayerIfInitialized } from '@sudobility/music_player/core';
import { groovePreviewSchedule } from '@sudobility/music_lib';
import type { GroovePreview } from '@sudobility/music_lib';
import type { ForegroundPort } from '@sudobility/music_client';
import type {
  AudioOutputs,
  MusicServices,
  StartGrooveAudition,
  SystemAppearance,
  SystemColorScheme,
} from '../src/services';

const PREFERS_DARK_QUERY = '(prefers-color-scheme: dark)';
const PREFERS_REDUCED_MOTION_QUERY = '(prefers-reduced-motion: reduce)';

/** `null` where there is no `matchMedia` (SSR, older jsdom). */
function prefersDarkQuery(): MediaQueryList | null {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function')
    return null;
  return window.matchMedia(PREFERS_DARK_QUERY);
}

export const getSystemColorScheme: SystemAppearance['getSystemColorScheme'] =
  (): SystemColorScheme => (prefersDarkQuery()?.matches ? 'dark' : 'light');

export const subscribeSystemColorScheme: SystemAppearance['subscribeSystemColorScheme'] =
  onChange => {
    const media = prefersDarkQuery();
    if (!media) return () => undefined;
    media.addEventListener('change', onChange);
    return () => media.removeEventListener('change', onChange);
  };

export const prefersReducedMotion: SystemAppearance['prefersReducedMotion'] =
  () => {
    if (
      typeof window === 'undefined' ||
      typeof window.matchMedia !== 'function'
    )
      return false;
    try {
      return window.matchMedia(PREFERS_REDUCED_MOTION_QUERY).matches;
    } catch {
      return false;
    }
  };

export const APP_FOREGROUND: ForegroundPort = {
  isForeground: () => !document.hidden,
  subscribe: onForeground => {
    const handler = (): void => {
      if (!document.hidden) onForeground();
    };
    document.addEventListener('visibilitychange', handler);
    return () => document.removeEventListener('visibilitychange', handler);
  },
};

type OutputPlayer = {
  setAudioOutputDevice?: (deviceId: string) => Promise<void>;
  getAudioOutputDeviceId?: () => string;
};
type SelectableMediaDevices = MediaDevices & {
  selectAudioOutput?: () => Promise<MediaDeviceInfo>;
};

/** The system default: the player's is the empty device id. */
const DEFAULT_DEVICE = '__default_audio_output__';

function outputPlayer(): OutputPlayer | null {
  return getMusicPlayerIfInitialized() as OutputPlayer | null;
}

function mediaDevices(): SelectableMediaDevices | undefined {
  return typeof navigator === 'undefined'
    ? undefined
    : (navigator.mediaDevices as SelectableMediaDevices | undefined);
}

export const audioOutputs: AudioOutputs = {
  supported: () =>
    typeof AudioContext !== 'undefined' &&
    'setSinkId' in AudioContext.prototype &&
    !!mediaDevices() &&
    !!outputPlayer()?.setAudioOutputDevice,
  list: async () => {
    const devices = mediaDevices();
    // A browser that refuses to list still has its default to offer.
    const found = devices
      ? await devices.enumerateDevices().catch(() => [] as MediaDeviceInfo[])
      : [];
    return [
      { id: DEFAULT_DEVICE, name: '', isDefault: true },
      ...found
        .filter(
          device =>
            device.kind === 'audiooutput' &&
            !!device.deviceId &&
            device.deviceId !== 'default'
        )
        .map(device => ({ id: device.deviceId, name: device.label })),
    ];
  },
  selected: () => outputPlayer()?.getAudioOutputDeviceId?.() || DEFAULT_DEVICE,
  select: async id => {
    const player = outputPlayer();
    if (!player?.setAudioOutputDevice) throw new Error('no audio output');
    await player.setAudioOutputDevice(id === DEFAULT_DEVICE ? '' : id);
  },
  canChoose: () => !!mediaDevices()?.selectAudioOutput,
  choose: async () => {
    const chosen = await mediaDevices()?.selectAudioOutput?.();
    return chosen ? chosen.deviceId : null;
  },
  onDevicesChange: listener => {
    const devices = mediaDevices();
    if (!devices) return () => undefined;
    devices.addEventListener?.('devicechange', listener);
    return () => devices.removeEventListener?.('devicechange', listener);
  },
  reportFailure: () => undefined,
};

/** Schedules the groove on `context`; answers how long it sounds, in ms. */
export async function playGroovePreview(
  context: AudioContext,
  groove: GroovePreview,
  bpm: number
): Promise<number> {
  if (context.state === 'suspended') await context.resume();
  const { hits, durationMs } = groovePreviewSchedule(groove, bpm);
  const time = context.currentTime + 0.04;
  const noise = context.createBuffer(
    1,
    Math.ceil(context.sampleRate / 5),
    context.sampleRate
  );
  const samples = noise.getChannelData(0);
  for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1;
  for (const { midi, atMs } of hits) {
    const at = time + atMs / 1000;
    const gain = context.createGain();
    gain.connect(context.destination);
    const kick = midi === 36;
    const snare = midi === 38;
    gain.gain.setValueAtTime(kick ? 0.16 : snare ? 0.1 : 0.045, at);
    gain.gain.exponentialRampToValueAtTime(0.001, at + 0.12);
    if (kick) {
      const tone = context.createOscillator();
      tone.frequency.setValueAtTime(110, at);
      tone.frequency.exponentialRampToValueAtTime(48, at + 0.09);
      tone.connect(gain);
      tone.start(at);
      tone.stop(at + 0.13);
    } else {
      const sound = context.createBufferSource();
      sound.buffer = noise;
      const filter = context.createBiquadFilter();
      filter.type = 'highpass';
      filter.frequency.value = snare ? 900 : 5200;
      sound.connect(filter).connect(gain);
      sound.start(at);
      sound.stop(at + 0.13);
    }
  }
  return Math.ceil(durationMs + 200);
}

export const startGrooveAudition: StartGrooveAudition = (
  groove,
  { bpm, onFinish }
) => {
  const context = new AudioContext();
  let timer: ReturnType<typeof setTimeout> | null = null;
  let cancelled = false;
  const close = (): void => {
    if (context.state !== 'closed') void context.close();
  };
  const ready = playGroovePreview(context, groove, bpm).then(
    duration => {
      if (cancelled) return;
      timer = setTimeout(() => {
        timer = null;
        close();
        onFinish();
      }, duration);
    },
    error => {
      close();
      throw error;
    }
  );
  return {
    ready,
    cancel: () => {
      cancelled = true;
      if (timer) clearTimeout(timer);
      timer = null;
      close();
    },
  };
};

export const WEB_MUSIC_SERVICES: MusicServices = {
  appearance: {
    getSystemColorScheme,
    subscribeSystemColorScheme,
    prefersReducedMotion,
  },
  foreground: APP_FOREGROUND,
  audioOutputs,
  startGrooveAudition,
};
