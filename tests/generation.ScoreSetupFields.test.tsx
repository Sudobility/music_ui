/**
 * The New Project form's fields, as the web draws them: the names, roles and
 * structure the web app's dialog has always had (its own test drives the
 * whole dialog; this pins what the library now owns).
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { useReducer } from 'react';
import {
  initialNewProjectDraft,
  reduceNewProjectDraft,
} from '@sudobility/music_lib';
import type {
  NewProjectDraftAction,
  NewProjectFormDraft,
} from '@sudobility/music_lib';
import { ScoreSetupFields } from '../src/generation';
import type { ScoreSetupFieldsProps } from '../src/generation';
import { DEFAULT_MUSIC_TEXTS } from '../src';
import { renderWithHost } from './render';

const { useScorePresets, useScoreStyleSettings } = vi.hoisted(() => ({
  useScorePresets: vi.fn(),
  useScoreStyleSettings: vi.fn(),
}));
vi.mock('@sudobility/music_client', async importOriginal => ({
  ...(await importOriginal<typeof import('@sudobility/music_client')>()),
  useScorePresets,
  useScoreStyleSettings,
}));

const TEMPO_INVALID = DEFAULT_MUSIC_TEXTS.generateScore.tempoInvalid;
const SERVER = {} as ScoreSetupFieldsProps['serverContext'];

function Harness({
  generating = false,
  onAction,
  ...props
}: Partial<ScoreSetupFieldsProps> & {
  generating?: boolean;
  onAction?: (action: NewProjectDraftAction) => void;
}) {
  const [draft, dispatch] = useReducer(
    (state: NewProjectFormDraft, action: NewProjectDraftAction) => {
      onAction?.(action);
      return reduceNewProjectDraft(state, action);
    },
    undefined,
    () =>
      generating
        ? reduceNewProjectDraft(initialNewProjectDraft(), {
            type: 'setGenerating',
            generating: true,
          })
        : initialNewProjectDraft()
  );
  return (
    <ScoreSetupFields
      draft={draft}
      dispatch={dispatch}
      serverContext={SERVER}
      {...props}
    />
  );
}

beforeEach(() => {
  useScorePresets.mockReturnValue({ data: undefined });
  useScoreStyleSettings.mockReturnValue({ data: undefined });
});

describe('ScoreSetupFields (web)', () => {
  it('keeps the AI half collapsed, hidden and inert until a model writes the music', () => {
    renderWithHost(<Harness />);
    expect(screen.queryByRole('group', { name: 'AI settings' })).toBeNull();
    expect(screen.queryByRole('textbox', { name: 'Prompt' })).toBeNull();
    const region = screen.getByLabelText('Prompt').closest('[aria-hidden]');
    expect(region).toHaveAttribute('aria-hidden', 'true');
    expect(region).toHaveAttribute('inert');
    expect(region?.firstElementChild).toHaveClass('overflow-hidden');
  });

  it('shows the AI half as a named group, unclipped once it has grown', async () => {
    renderWithHost(
      <Harness
        generating
        model={{
          options: [
            { value: 'standard', label: 'Open AI' },
            { value: 'other', label: 'Other' },
          ],
          onChange: vi.fn(),
        }}
      />
    );
    const group = screen.getByRole('group', { name: 'AI settings' });
    expect(group).not.toHaveAttribute('inert');
    expect(
      within(group).getByRole('textbox', { name: 'Prompt' })
    ).toBeInTheDocument();
    for (const name of ['Style', 'Mood', 'Complexity', 'Model'])
      expect(
        within(group).getByRole('combobox', { name }),
        name
      ).toBeInTheDocument();
    await waitFor(() =>
      expect(group.firstElementChild).not.toHaveClass('overflow-hidden')
    );
  });

  it('offers a model only when the host has some, and tells the host the choice', () => {
    const onChange = vi.fn();
    const onAction = vi.fn();
    const { unmount } = renderWithHost(<Harness generating />);
    expect(screen.queryByRole('combobox', { name: 'Model' })).toBeNull();
    unmount();

    renderWithHost(
      <Harness
        generating
        onAction={onAction}
        model={{
          options: [
            { value: 'standard', label: 'Open AI' },
            { value: 'other', label: 'Other' },
          ],
          onChange,
        }}
      />
    );
    fireEvent.click(screen.getByLabelText('Model'));
    fireEvent.click(screen.getByRole('option', { name: 'Other' }));
    expect(onChange).toHaveBeenCalledWith('other');
    expect(onAction).toHaveBeenCalledWith({
      type: 'setVariant',
      variant: 'other',
    });
  });

  it('says what the generation is quoted at, only while generating', () => {
    const { unmount } = renderWithHost(<Harness estimatedCredits={16} />);
    expect(
      screen.getByText('This will use about 16 credits.').closest('[inert]')
    ).not.toBeNull();
    unmount();
    renderWithHost(<Harness generating estimatedCredits={16} />);
    expect(
      screen.getByText('This will use about 16 credits.').closest('[inert]')
    ).toBeNull();
  });

  it('puts the caller’s generate control under the title', () => {
    renderWithHost(
      <Harness
        generateToggle={<button type='button'>Generate for me</button>}
      />
    );
    const title = screen.getByLabelText('Title');
    const toggle = screen.getByRole('button', { name: 'Generate for me' });
    expect(
      title.compareDocumentPosition(toggle) & Node.DOCUMENT_POSITION_FOLLOWING
    ).toBeTruthy();
    // A press on the field's name focuses the field: the name is its label.
    expect(title.closest('label')).toHaveTextContent('Title');
  });

  it('offers the server’s briefs as a menu, and writes the chosen one into the prompt', () => {
    useScorePresets.mockReturnValue({
      data: ['lullaby', 'someBriefFromTheFuture'],
    });
    renderWithHost(<Harness generating />);
    fireEvent.click(screen.getByRole('button', { name: 'Preset prompts' }));
    expect(screen.getAllByRole('menuitem')).toHaveLength(1);
    fireEvent.click(
      screen.getByRole('menuitem', { name: 'A lullaby, slow and simple' })
    );
    expect(screen.getByLabelText('Prompt')).toHaveValue(
      'A lullaby, slow and simple'
    );
    expect(screen.queryByRole('menuitem')).toBeNull();
  });

  it('offers no Presets button until the server has sent briefs', () => {
    renderWithHost(<Harness generating />);
    expect(screen.queryByRole('button', { name: 'Preset prompts' })).toBeNull();
  });

  it('builds the roster with a picker and Add, numbered, the melody named, each removable', () => {
    renderWithHost(<Harness />);
    const roster = screen.getByRole('group', { name: 'Instrumentation' });
    const items = () => within(roster).getAllByRole('listitem');
    const before = items().length;
    expect(items()[0]).toHaveTextContent(/^1\. .*\(melody\)/);

    fireEvent.click(within(roster).getByLabelText('Add instrument'));
    fireEvent.click(screen.getByRole('option', { name: 'Choir Aahs' }));
    fireEvent.click(within(roster).getByRole('button', { name: 'Add' }));
    expect(items()).toHaveLength(before + 1);
    expect(items()[before]).toHaveTextContent(`${before + 1}. Choir Aahs`);

    fireEvent.click(
      within(roster).getByRole('button', { name: /^Remove Choir Aahs/ })
    );
    expect(items()).toHaveLength(before);
  });

  it('bounds the bars and the tempo as numbers, and takes a length as text', () => {
    renderWithHost(<Harness />);
    const bars = screen.getByLabelText('Bars');
    expect(bars).toHaveAttribute('type', 'number');
    expect(bars).toHaveAttribute('min', '1');
    const tempo = screen.getByLabelText('Tempo');
    expect(tempo).toHaveAttribute('type', 'number');
    expect(tempo).toHaveAttribute('min', '40');
    expect(tempo).toHaveAttribute('max', '240');
    expect(screen.getByLabelText('Duration')).toHaveAttribute('type', 'text');
    expect(screen.queryByRole('slider')).toBeNull();
    for (const name of ['Key', 'Mode', 'Time signature'])
      expect(screen.getByRole('combobox', { name })).toBeInTheDocument();
  });

  it('adds a tempo slider while a model writes the music, moving the number with it', () => {
    renderWithHost(<Harness generating />);
    const slider = screen.getByRole('slider', { name: 'Fast to slow' });
    fireEvent.change(slider, { target: { value: '90' } });
    expect(screen.getByLabelText('Tempo')).toHaveValue(90);
    expect(screen.getByText('90 BPM')).toBeInTheDocument();
  });

  it('says so under a tempo it refuses', () => {
    renderWithHost(<Harness />);
    fireEvent.change(screen.getByLabelText('Tempo'), {
      target: { value: '0' },
    });
    expect(screen.getByText(TEMPO_INVALID)).toHaveClass('text-warning');
  });
});
