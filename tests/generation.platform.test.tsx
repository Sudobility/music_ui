/** The generation area's platform leaves, on their web sides. */
import './web-host';
import { fireEvent, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { groovePreviews } from '@sudobility/music_lib';
import type { GenerationRecord } from '@sudobility/music_types';
import { KEY_TEXTS, renderWithHost } from './render';
import { GenerationChoices } from '../src/generation';
import { APP_FOREGROUND } from '../src/generation/app-foreground';
import { startGrooveAudition } from '../src/generation/groove-audition';

const [groove] = groovePreviews('funk', null, '4/4');

/** Enough of an `AudioContext` to schedule on; records what was built. */
function fakeAudioContext() {
  const node = () => {
    const self: Record<string, unknown> = {
      connect: vi.fn(() => self),
      start: vi.fn(),
      stop: vi.fn(),
      gain: { setValueAtTime: vi.fn(), exponentialRampToValueAtTime: vi.fn() },
      frequency: {
        setValueAtTime: vi.fn(),
        exponentialRampToValueAtTime: vi.fn(),
        value: 0,
      },
    };
    return self;
  };
  const instances: Array<{ state: string; close: () => Promise<void> }> = [];
  class FakeAudioContext {
    state = 'running';
    currentTime = 0;
    sampleRate = 8000;
    destination = {};
    constructor() {
      instances.push(this);
    }
    resume = vi.fn(async () => undefined);
    close = vi.fn(async () => {
      this.state = 'closed';
    });
    createBuffer = () => ({ getChannelData: () => new Float32Array(1600) });
    createGain = node;
    createOscillator = node;
    createBufferSource = node;
    createBiquadFilter = node;
  }
  return { FakeAudioContext, instances };
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe('grooveAudition (web)', () => {
  it('plays on a context of its own, finishes, and closes it', async () => {
    vi.useFakeTimers();
    const { FakeAudioContext, instances } = fakeAudioContext();
    vi.stubGlobal('AudioContext', FakeAudioContext);
    const onFinish = vi.fn();
    const audition = startGrooveAudition(groove!, {
      program: 0,
      bpm: 120,
      onFinish,
    });
    await audition.ready;
    expect(instances).toHaveLength(1);
    expect(onFinish).not.toHaveBeenCalled();
    vi.runAllTimers();
    expect(onFinish).toHaveBeenCalledTimes(1);
    expect(instances[0]!.state).toBe('closed');
  });

  it('cancels without finishing', async () => {
    vi.useFakeTimers();
    const { FakeAudioContext, instances } = fakeAudioContext();
    vi.stubGlobal('AudioContext', FakeAudioContext);
    const onFinish = vi.fn();
    const audition = startGrooveAudition(groove!, {
      program: 0,
      bpm: 120,
      onFinish,
    });
    await audition.ready;
    audition.cancel();
    vi.runAllTimers();
    expect(onFinish).not.toHaveBeenCalled();
    expect(instances[0]!.state).toBe('closed');
  });

  it('is reported unavailable by the panel where there is no audio', () => {
    const record = {
      request: {
        prompt: 'Funk',
        style: 'funk',
        durationMeasures: 16,
        tracks: [
          {
            name: 'Kit',
            instrumentName: 'Standard Kit',
            midiProgram: 0,
            clef: 'percussion',
          },
        ],
      },
      choices: {
        formShape: null,
        cycle: null,
        hook: null,
        groove: groove!.name,
        arcEntry: null,
        arcIntensity: null,
        moment: null,
        carrier: null,
        carrierName: null,
        lyric: null,
      },
    } as unknown as GenerationRecord;
    renderWithHost(
      <GenerationChoices
        record={record}
        generating={false}
        onGenerateAgain={vi.fn()}
      />,
      { texts: KEY_TEXTS }
    );
    // jsdom has no AudioContext.
    fireEvent.click(
      screen.getByRole('button', { name: 'generationChoices.preview' })
    );
    expect(screen.getByRole('status')).toHaveTextContent(
      'generationChoices.previewUnavailable'
    );
    expect(
      screen.getByRole('button', { name: 'generationChoices.preview' })
    ).toBeInTheDocument();
    expect(
      screen.getByRole('checkbox', { name: 'generationChoices.lock' })
    ).not.toBeChecked();
  });
});

describe('appForeground (web)', () => {
  it('follows the tab: in front while not hidden, told when it returns', () => {
    expect(APP_FOREGROUND.isForeground()).toBe(true);
    const onForeground = vi.fn();
    const unsubscribe = APP_FOREGROUND.subscribe(onForeground);
    document.dispatchEvent(new Event('visibilitychange'));
    expect(onForeground).toHaveBeenCalledTimes(1);
    unsubscribe();
    document.dispatchEvent(new Event('visibilitychange'));
    expect(onForeground).toHaveBeenCalledTimes(1);
  });
});
