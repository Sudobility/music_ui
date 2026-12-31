import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import type { ReactElement } from 'react';
import { KEY_TEXTS, renderWithHost } from './render';
import type { GenerationRecord } from '@sudobility/music_types';
import { describe, expect, it, vi } from 'vitest';
import { GenerationChoices } from '../src/generation/GenerationChoices';
import { groovePreviews } from '@sudobility/music_lib';

// Texts read as their key, except those the component names with an
// English fallback, which a host without them shows as that fallback.
const TEXTS = {
  ...KEY_TEXTS,
  generationChoices: {
    ...KEY_TEXTS.generationChoices,
    grooveFamily: 'Groove family',
    selectGroove: 'Choose a groove',
    stopPreview: 'Stop preview',
    preview: 'Preview groove',
    varyDrums: 'Vary current drums',
    previewUnavailable: 'Groove preview is unavailable.',
    varyTitle: 'Vary the current drum track?',
  },
};
const render = (ui: ReactElement) => renderWithHost(ui, { texts: TEXTS });

const [first, second] = groovePreviews('funk', null, '4/4');
const record = {
  request: {
    prompt: 'Funk quartet',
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
    groove: first.name,
    arcEntry: null,
    arcIntensity: null,
    moment: null,
    carrier: null,
    carrierName: null,
    lyric: null,
  },
} as unknown as GenerationRecord;

describe('GenerationChoices groove controls', () => {
  it('sends the newly selected groove as a lock on the next score job', async () => {
    const generate = vi.fn();
    render(
      <GenerationChoices
        record={record}
        generating={false}
        onGenerateAgain={generate}
      />
    );
    fireEvent.change(screen.getByRole('combobox', { name: 'Groove family' }), {
      target: { value: second.name },
    });
    fireEvent.click(
      screen.getByRole('button', { name: 'generationChoices.againKeeping' })
    );
    fireEvent.click(
      within(screen.getByRole('dialog')).getByRole('button', {
        name: 'generationChoices.confirm',
      })
    );
    await waitFor(() =>
      expect(generate).toHaveBeenCalledWith(['groove'], second.name)
    );
  });

  it('asks before calling the kit-only replacement action', async () => {
    const vary = vi.fn();
    const generate = vi.fn();
    render(
      <GenerationChoices
        record={record}
        generating={false}
        onGenerateAgain={generate}
        onVaryGroove={vary}
      />
    );
    fireEvent.click(screen.getByRole('button', { name: 'Vary current drums' }));
    expect(vary).not.toHaveBeenCalled();
    fireEvent.click(
      within(screen.getByRole('dialog')).getByRole('button', {
        name: 'Vary current drums',
      })
    );
    await waitFor(() => expect(vary).toHaveBeenCalledTimes(1));
    expect(generate).not.toHaveBeenCalled();
  });
});
