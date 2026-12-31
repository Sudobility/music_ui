/**
 * The generation forms and the strip, on their web sides: what each control
 * is called, what a press hands the host, and what the leaves
 * (`OptionSelect`, `MultilineInput`, `ChoiceMenu`) render.
 */
import { fireEvent, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ReactElement } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { createStore } from 'zustand/vanilla';
import type { ReplacementRegion } from '@sudobility/music_types';
import { KEY_TEXTS, renderWithHost } from './render';
import {
  GenerateTrackDialog,
  GenerationStatusStrip,
  ProjectOriginPanel,
  ReplaceMusicDialog,
  type GenerationModelStore,
} from '../src/generation';

// jsdom has no layout: Radix scrolls the chosen option into view on open.
Element.prototype.scrollIntoView = vi.fn();

const render = (ui: ReactElement) => renderWithHost(ui, { texts: KEY_TEXTS });

function prefs(initial = 'deepseek') {
  const store = createStore<{
    generationVariant: string;
    setGenerationVariant: (variant: string) => void;
  }>(set => ({
    generationVariant: initial,
    setGenerationVariant: generationVariant => set({ generationVariant }),
  }));
  return store as unknown as GenerationModelStore & typeof store;
}

function region(over: Partial<ReplacementRegion> = {}): ReplacementRegion {
  return {
    range: { startTick: 0, endTick: 1920, trackIds: ['trk-1'] },
    measureAligned: true,
    noteCount: 4,
    unselectedNoteCount: 0,
    ...over,
  };
}

describe('ReplaceMusicDialog', () => {
  it('is titled for its scope and names every control', () => {
    render(
      <ReplaceMusicDialog
        open
        scope='measures'
        region={region()}
        store={prefs()}
        onClose={vi.fn()}
        onSubmit={vi.fn()}
      />
    );
    expect(
      screen.getByRole('dialog', { name: 'replace.measuresTitle' })
    ).toBeInTheDocument();
    for (const name of [
      'replace.instruction',
      'generateScore.style',
      'generateScore.mood',
      'generateScore.complexity',
      'generateScore.model',
    ])
      expect(screen.getByLabelText(name)).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: 'common.closeDialog' })
    ).toBeInTheDocument();
  });

  it('keeps Replace off until there is an instruction, and off with no region', async () => {
    const onSubmit = vi.fn();
    const { rerender } = render(
      <ReplaceMusicDialog
        open
        scope='notes'
        region={region()}
        store={prefs()}
        onClose={vi.fn()}
        onSubmit={onSubmit}
      />
    );
    const replace = () =>
      screen.getByRole('button', { name: 'replace.action' });
    expect(replace()).toBeDisabled();
    await userEvent.type(
      screen.getByLabelText('replace.instruction'),
      'make it swing'
    );
    expect(replace()).toBeEnabled();
    await userEvent.click(
      screen.getByRole('checkbox', { name: 'replace.preserveMelody' })
    );
    await userEvent.click(replace());
    expect(onSubmit).toHaveBeenCalledTimes(1);
    expect(onSubmit.mock.calls[0][0]).toMatchObject({
      instruction: 'make it swing',
      variant: 'deepseek',
      constraints: { preserveMelody: true, preserveHarmony: false },
    });

    rerender(
      <ReplaceMusicDialog
        open
        scope='notes'
        region={null}
        store={prefs()}
        onClose={vi.fn()}
        onSubmit={onSubmit}
      />
    );
    expect(replace()).toBeDisabled();
  });

  it('gates on canSubmit for a host with no region to hand over', async () => {
    render(
      <ReplaceMusicDialog
        open
        scope='notes'
        canSubmit={false}
        store={prefs()}
        onClose={vi.fn()}
        onSubmit={vi.fn()}
      />
    );
    await userEvent.type(screen.getByLabelText('replace.instruction'), 'x');
    expect(
      screen.getByRole('button', { name: 'replace.action' })
    ).toBeDisabled();
  });

  it('fills the instruction from a preset, chosen from a menu', async () => {
    render(
      <ReplaceMusicDialog
        open
        scope='notes'
        region={region()}
        store={prefs()}
        onClose={vi.fn()}
        onSubmit={vi.fn()}
      />
    );
    const trigger = screen.getByRole('button', {
      name: 'replace.presetInstructions',
    });
    expect(trigger).toHaveTextContent('generate.presets');
    await userEvent.click(trigger);
    const items = within(screen.getByRole('menu')).getAllByRole('menuitem');
    expect(items.length).toBeGreaterThan(1);
    const words = items[0]!.textContent!;
    await userEvent.click(items[0]!);
    expect(screen.queryByRole('menu')).not.toBeInTheDocument();
    expect(screen.getByLabelText('replace.instruction')).toHaveValue(words);
  });

  it('says what is replaced, what it costs, and waits while submitting', () => {
    render(
      <ReplaceMusicDialog
        open
        scope='notes'
        region={region({ unselectedNoteCount: 2 })}
        trackLabel='Piano'
        estimatedCredits={8}
        submitting
        store={prefs()}
        onClose={vi.fn()}
        onSubmit={vi.fn()}
      />
    );
    expect(screen.getByText(/replace\.summary/)).toBeVisible();
    expect(screen.getByText(/replace\.unselected/)).toBeVisible();
    expect(screen.getByText('generate.estimate')).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: 'common.starting' })
    ).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: 'common.cancel' })
    ).toBeDisabled();
  });

  it('writes the chosen model back to the store', async () => {
    const store = prefs();
    render(
      <ReplaceMusicDialog
        open
        scope='notes'
        region={region()}
        store={store}
        onClose={vi.fn()}
        onSubmit={vi.fn()}
      />
    );
    fireEvent.click(screen.getByLabelText('generateScore.model'));
    fireEvent.click(screen.getByRole('option', { name: 'Claude' }));
    expect(store.getState().generationVariant).toBe('claude');
  });
});

describe('GenerateTrackDialog', () => {
  it('hands the host the trimmed prompt, the instrument and the model', async () => {
    const onGenerate = vi.fn();
    render(
      <GenerateTrackDialog
        open
        pending={false}
        estimatedCredits={32}
        store={prefs()}
        onGenerate={onGenerate}
        onClose={vi.fn()}
      />
    );
    const generate = screen.getByRole('button', { name: 'generate.action' });
    expect(generate).toBeDisabled();
    expect(screen.getByText('generate.estimate')).toBeInTheDocument();
    await userEvent.type(
      screen.getByLabelText('generate.prompt'),
      '  a walking bass '
    );
    await userEvent.click(generate);
    expect(onGenerate).toHaveBeenCalledTimes(1);
    const [prompt, instrument, variant] = onGenerate.mock.calls[0]!;
    expect(prompt).toBe('a walking bass');
    expect(instrument).toMatchObject({ clef: expect.any(String) });
    expect(variant).toBe('deepseek');
  });

  it('offers the instruments under their group headings', async () => {
    render(
      <GenerateTrackDialog
        open
        pending={false}
        store={prefs()}
        onGenerate={vi.fn()}
        onClose={vi.fn()}
      />
    );
    fireEvent.click(screen.getByLabelText('generate.instrument'));
    expect(
      await screen.findByRole('option', { name: 'Standard Kit' })
    ).toBeInTheDocument();
    expect(screen.getAllByRole('group').length).toBeGreaterThan(2);
  });
});

describe('GenerationStatusStrip', () => {
  it('says which job owns the project, how far it is, and cancels', async () => {
    const onCancel = vi.fn();
    const { rerender } = render(<GenerationStatusStrip onCancel={onCancel} />);
    const strip = screen.getByTestId('generation-status-strip');
    expect(strip).toHaveAttribute('role', 'status');
    expect(strip).toHaveAttribute('aria-live', 'polite');
    expect(screen.getByText('overlay.generatingNotes')).toBeVisible();
    await userEvent.click(
      screen.getByRole('button', { name: 'common.cancel' })
    );
    expect(onCancel).toHaveBeenCalledTimes(1);

    rerender(
      <GenerationStatusStrip
        status='transcribing'
        live='reconnecting'
        error='It failed'
        progress={{ stage: 'plan', done: 0, total: 8, label: '' }}
        onCancel={onCancel}
      />
    );
    expect(screen.getByText('overlay.transcribingNotes')).toBeVisible();
    expect(screen.queryByText('overlay.generatingNotes')).toBeNull();
    expect(screen.getByText('overlay.progress')).toBeVisible();
    expect(screen.getByText('overlay.reconnecting')).toBeVisible();
    expect(screen.getByRole('alert')).toHaveTextContent('It failed');

    rerender(<GenerationStatusStrip visible={false} onCancel={onCancel} />);
    expect(screen.queryByTestId('generation-status-strip')).toBeNull();
  });
});

describe('ProjectOriginPanel', () => {
  it('names the origin and its rows, and asks no server without a context', () => {
    const { rerender } = render(
      <ProjectOriginPanel
        projectId='p1'
        origin={{ kind: 'imported', format: 'midi', fileName: 'tune.mid' }}
      />
    );
    expect(
      screen.getByRole('region', { name: 'projectOrigin.heading' })
    ).toBeInTheDocument();
    expect(screen.getByText('projectOrigin.kind.imported')).toBeTruthy();
    expect(screen.getByText('projectOrigin.file:')).toBeTruthy();
    expect(screen.getByText('tune.mid')).toBeTruthy();

    rerender(<ProjectOriginPanel projectId='p1' origin={null} />);
    expect(screen.getByText('projectOrigin.kind.unknown')).toBeTruthy();

    rerender(
      <ProjectOriginPanel
        projectId='p1'
        origin={{ kind: 'generated', jobId: 'j1' }}
      />
    );
    expect(screen.getByText('projectOrigin.kind.generated')).toBeTruthy();
    expect(screen.queryByText('projectOrigin.jobLoading')).toBeNull();
  });
});
