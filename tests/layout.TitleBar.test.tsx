/**
 * The title bar's shared controls, as the web draws them: the buttons the
 * web shell arranges around its own menus, and the whole-row arrangements
 * React Native uses, which read the same store.
 */
import type { ReactElement } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createStore } from 'zustand/vanilla';
import {
  ExportButton,
  RedoButton,
  SaveButton,
  SaveStatePill,
  SettingsButton,
  SnapshotsButton,
  TitleBar,
  TitleBarActions,
  TitleBarDocumentActions,
  UndoButton,
} from '../src/layout';
import type { TitleBarState } from '../src/layout';
import { NavigatorProvider } from '../src/navigation/navigator';
import { KEY_TEXTS, renderWithHost } from './render';

function makeStore(over: Partial<TitleBarState> = {}) {
  const undo = vi.fn();
  const redo = vi.fn();
  const store = createStore<TitleBarState>(() => ({
    saveState: 'saved',
    canUndo: true,
    canRedo: false,
    undoLabel: 'Add note',
    redoLabel: null,
    state: 'stopped',
    editLocked: false,
    undo,
    redo,
    title: 'My Song',
    ...over,
  }));
  return { store, undo, redo };
}

function renderBar(ui: ReactElement) {
  const go = vi.fn();
  renderWithHost(
    <NavigatorProvider value={{ go } as never}>{ui}</NavigatorProvider>,
    { texts: KEY_TEXTS }
  );
  return go;
}

describe('title bar buttons', () => {
  it('names Save "Save" and spins for the store\'s own write', () => {
    const { store } = makeStore({ saveState: 'saving' });
    renderBar(<SaveButton store={store} onSave={vi.fn()} />);
    const save = screen.getByRole('button', { name: 'editor.save' });
    expect(save).toHaveAttribute('aria-busy', 'true');
    expect(save).toBeDisabled();
  });

  it('lets the holder say when a save is in flight', async () => {
    const { store } = makeStore({ saveState: 'saving' });
    const onSave = vi.fn();
    renderBar(<SaveButton store={store} onSave={onSave} saving={false} />);
    const save = screen.getByRole('button', { name: 'editor.save' });
    expect(save).toBeEnabled();
    await userEvent.setup().click(save);
    expect(onSave).toHaveBeenCalledTimes(1);
  });

  it('enables undo and disables redo from the store', async () => {
    const { store, undo } = makeStore();
    renderBar(
      <>
        <UndoButton store={store} />
        <RedoButton store={store} />
      </>
    );
    const undoButton = screen.getByRole('button', { name: 'editor.undo' });
    expect(undoButton).toBeEnabled();
    expect(screen.getByRole('button', { name: 'editor.redo' })).toBeDisabled();
    await userEvent.setup().click(undoButton);
    expect(undo).toHaveBeenCalledTimes(1);
  });

  it('refuses undo while a job owns the score, or while it plays', () => {
    const locked = makeStore({ editLocked: true });
    renderBar(<UndoButton store={locked.store} />);
    expect(screen.getByRole('button', { name: 'editor.undo' })).toBeDisabled();
  });

  it("takes the holder's own lock over the store's", () => {
    const playing = makeStore({ state: 'playing' });
    renderBar(<UndoButton store={playing.store} locked={false} />);
    expect(screen.getByRole('button', { name: 'editor.undo' })).toBeEnabled();
  });

  it('is a menu trigger where it opens a menu', () => {
    renderBar(
      <>
        <ExportButton onExport={vi.fn()} expanded={false} />
        <SnapshotsButton onSnapshots={vi.fn()} expanded />
        <SettingsButton onSettings={vi.fn()} expanded={false} />
      </>
    );
    const exportMenu = screen.getByRole('button', {
      name: 'editor.exportMenu',
    });
    expect(exportMenu).toHaveAttribute('aria-haspopup', 'menu');
    expect(exportMenu).toHaveAttribute('aria-expanded', 'false');
    expect(
      screen.getByRole('button', { name: 'editor.projectMenu' })
    ).toHaveAttribute('aria-expanded', 'true');
    expect(
      screen.getByRole('button', { name: 'editor.settingsMenu' })
    ).toHaveAttribute('aria-haspopup', 'menu');
  });

  it('spins and refuses while an export is written', () => {
    renderBar(<ExportButton onExport={vi.fn()} exporting />);
    const button = screen.getByRole('button', { name: 'editor.export' });
    expect(button).toHaveAttribute('aria-busy', 'true');
    expect(button).toBeDisabled();
    expect(button).not.toHaveAttribute('aria-haspopup');
  });

  it('goes to Settings through the navigator when it opens no menu', async () => {
    const go = renderBar(<SettingsButton />);
    await userEvent
      .setup()
      .click(screen.getByRole('button', { name: 'nav.settings' }));
    expect(go).toHaveBeenCalledWith('settings');
  });

  it('names the save state', () => {
    renderBar(<SaveStatePill state='unsaved' />);
    expect(screen.getByLabelText('editor.saveState')).toHaveTextContent(
      'editor.unsaved'
    );
  });
});

describe('title bar arrangements', () => {
  it('shows the title, the save state and every action in a row', () => {
    const { store } = makeStore();
    renderBar(
      <TitleBar
        document={{ store }}
        onSave={vi.fn()}
        onExport={vi.fn()}
        onPrint={vi.fn()}
        onSnapshots={vi.fn()}
        onShortcuts={vi.fn()}
      />
    );
    expect(screen.getByText('My Song')).toBeInTheDocument();
    expect(screen.getByText('editor.saved')).toBeInTheDocument();
    for (const name of [
      'editor.save',
      'editor.undo',
      'editor.redo',
      'editor.export',
      'editor.print',
      'snapshot.openTitle',
      'editor.keyboardShortcuts',
      'nav.settings',
    ])
      expect(screen.getByRole('button', { name })).toBeInTheDocument();
  });

  it('offers no Print or Snapshots without a handler for one', () => {
    const { store } = makeStore();
    renderBar(
      <TitleBarDocumentActions
        document={{ store }}
        onSave={vi.fn()}
        onExport={vi.fn()}
      />
    );
    expect(screen.queryByRole('button', { name: 'editor.print' })).toBeNull();
    expect(
      screen.queryByRole('button', { name: 'snapshot.openTitle' })
    ).toBeNull();
  });

  it('keeps Save, Undo and Redo on a phone and folds the rest away', () => {
    const { store } = makeStore();
    renderBar(
      <TitleBarActions
        phone
        document={{ store }}
        onSave={vi.fn()}
        onExport={vi.fn()}
        onPrint={vi.fn()}
      />
    );
    expect(
      screen.getByRole('button', { name: 'editor.save' })
    ).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: 'editor.undo' })
    ).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'editor.export' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'editor.print' })).toBeNull();
  });
});
