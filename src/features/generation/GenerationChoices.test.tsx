import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import type { GenerationRecord } from '@sudobility/music_types';
import { describe, expect, it, vi } from 'vitest';
import { GenerationChoices } from './GenerationChoices';
import { groovePreviews } from '@sudobility/music_lib';

vi.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (key: string, options?: { defaultValue?: string }) => options?.defaultValue ?? key,
  }),
}));

const [first, second] = groovePreviews('funk', null, '4/4');
const record: GenerationRecord = {
  request: {
    prompt: 'Funk quartet',
    style: 'funk',
    durationMeasures: 16,
    tracks: [{ name: 'Kit', instrumentName: 'Standard Kit', midiProgram: 0, clef: 'percussion' }],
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
};

describe('GenerationChoices groove controls', () => {
  it('sends the newly selected groove as a lock on the next score job', async () => {
    const generate = vi.fn();
    render(<GenerationChoices record={record} generating={false} onGenerateAgain={generate} />);
    fireEvent.change(screen.getByRole('combobox', { name: 'Groove family' }), {
      target: { value: second.name },
    });
    fireEvent.click(screen.getByRole('button', { name: 'generationChoices.againKeeping' }));
    fireEvent.click(
      within(screen.getByRole('dialog')).getByRole('button', { name: 'generationChoices.confirm' }),
    );
    await waitFor(() => expect(generate).toHaveBeenCalledWith(['groove'], second.name));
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
      />,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Vary current drums' }));
    expect(vary).not.toHaveBeenCalled();
    fireEvent.click(
      within(screen.getByRole('dialog')).getByRole('button', { name: 'Vary current drums' }),
    );
    await waitFor(() => expect(vary).toHaveBeenCalledTimes(1));
    expect(generate).not.toHaveBeenCalled();
  });
});
