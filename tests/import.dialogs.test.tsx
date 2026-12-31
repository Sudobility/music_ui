/**
 * The import sheets for a host that has read the file, as the web draws them
 * (the ARIA table, the library checkboxes, the web side of `FieldSelect`).
 */
import { describe, expect, it, vi } from 'vitest';
import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { MidiImportOptions, MidiSummary } from '@sudobility/music_lib';
import type { Score } from '@sudobility/music_types';
import { MidiImportWizard, MusicXmlImportDialog } from '../src/import';
import { renderWithHost } from './render';

const summary = {
  ppq: 480,
  durationSeconds: 12.34,
  tracks: [
    {
      index: 0,
      name: 'Right hand',
      instrumentName: 'Piano',
      channel: 0,
      program: 0,
      noteCount: 40,
    },
    {
      index: 1,
      name: 'Left hand',
      instrumentName: 'Piano',
      channel: 1,
      program: 0,
      noteCount: 22,
    },
  ],
} as unknown as MidiSummary;

const defaultOptions = (): MidiImportOptions =>
  ({
    trackSelections: [
      { sourceIndex: 0, include: true, clef: 'treble' },
      { sourceIndex: 1, include: true, clef: 'bass' },
    ],
    quantizeGrid: null,
    tripletDetection: false,
    minDurationTicks: 30,
    mergeNearDuplicates: true,
    sustainPedal: 'extend',
    pianoStaffSplit: false,
    splitPointMidi: 60,
    detectKey: true,
  }) as unknown as MidiImportOptions;

describe('MidiImportWizard', () => {
  const setup = () => {
    const onImport = vi.fn();
    renderWithHost(
      <MidiImportWizard
        open
        summary={summary}
        defaultOptions={defaultOptions}
        onCancel={vi.fn()}
        onImport={onImport}
      />
    );
    return onImport;
  };

  it('shows the file as a named table of its tracks', () => {
    setup();
    const table = screen.getByRole('table', { name: 'MIDI track summary' });
    // A header row and one per track.
    expect(within(table).getAllByRole('row')).toHaveLength(3);
    expect(within(table).getAllByRole('columnheader')).toHaveLength(6);
    expect(within(table).getByText('Right hand')).toBeInTheDocument();
    expect(screen.getByText(/performance timing/i)).toBeInTheDocument();
    expect(screen.getByText(/2 tracks?,/)).toBeInTheDocument();
  });

  it('imports with the options as edited, through the shared patch rules', async () => {
    const user = userEvent.setup();
    const onImport = setup();
    const table = screen.getByRole('table', { name: 'MIDI track summary' });
    await user.click(within(table).getAllByRole('checkbox')[1]!);
    await user.click(
      screen.getByRole('checkbox', { name: 'Piano staff split' })
    );
    const split = screen.getByLabelText('Split point (MIDI note number)');
    await user.clear(split);
    // Emptied is "no change", not MIDI 0.
    expect(split).toHaveValue(null);
    await user.type(split, '200');
    await user.click(screen.getByRole('button', { name: 'Import MIDI' }));
    const options = onImport.mock.calls[0]![0] as MidiImportOptions;
    expect(options.trackSelections[1]!.include).toBe(false);
    expect(options.pianoStaffSplit).toBe(true);
    expect(options.splitPointMidi).toBe(127);
  });

  it('offers no preview without a previewer, and renders nothing without a file', () => {
    setup();
    expect(screen.queryByRole('button', { name: 'Preview import' })).toBeNull();
    const { container } = renderWithHost(
      <MidiImportWizard
        open
        summary={null}
        defaultOptions={defaultOptions}
        onCancel={vi.fn()}
        onImport={vi.fn()}
      />
    );
    expect(container).toBeEmptyDOMElement();
  });

  it('reports a preview that throws instead of showing a stale one', async () => {
    const user = userEvent.setup();
    renderWithHost(
      <MidiImportWizard
        open
        summary={summary}
        defaultOptions={defaultOptions}
        onCancel={vi.fn()}
        onImport={vi.fn()}
        onPreview={() => {
          throw new Error('corrupt track data');
        }}
      />
    );
    await user.click(screen.getByRole('button', { name: 'Preview import' }));
    expect(screen.getByText('corrupt track data')).toBeInTheDocument();
  });
});

describe('MusicXmlImportDialog', () => {
  const score = {
    tracks: [{ measures: [] }],
    metadata: { title: 'Song' },
  } as unknown as Score;

  it('summarises the file and reports what will be skipped', async () => {
    const user = userEvent.setup();
    const onImport = vi.fn();
    renderWithHost(
      <MusicXmlImportDialog
        open
        score={score}
        warnings={['Skipped: figured bass']}
        fileName='song.musicxml'
        importing={false}
        onClose={vi.fn()}
        onImport={onImport}
      />
    );
    expect(screen.getByText('song.musicxml')).toBeInTheDocument();
    expect(screen.getByText(/track\(s\)/)).toBeInTheDocument();
    expect(screen.getByText('Skipped: figured bass')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Import MusicXML' }));
    expect(onImport).toHaveBeenCalled();
  });
});
