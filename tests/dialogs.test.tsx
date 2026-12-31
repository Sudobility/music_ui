/**
 * The editor's dialogs (`src/dialogs`), as the web draws them: each is one
 * component for both platforms, and under jsdom its web branch and the web
 * sides of its leaves (`RadioList`, `PointerMenu`) run.
 */
import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { SHORTCUTS, scoreContextMenuModel } from '@sudobility/music_editing';
import type { ClipboardData } from '@sudobility/music_types';
import type { ScoreSelection } from '@sudobility/music_types';
import {
  AS_TYPED_INPUT_CLASS,
  ChoiceDialog,
  ChoiceSheet,
  ConfirmDialog,
  ConfirmSheet,
  ExportScopeDialog,
  ExportScopeSheet,
  GoToBarDialog,
  GoToBarSheet,
  InsertBarsDialog,
  ScoreActionsSheet,
  ScoreContextMenu,
  SelectableText,
  ShortcutHelpDialog,
  TrackerFitDialog,
  shortcutSections,
} from '../src/dialogs';
import { PointerMenu } from '../src/controls/PointerMenu';
import { KEY_TEXTS, renderWithHost } from './render';

describe('ConfirmDialog', () => {
  it('asks, and confirms once', async () => {
    const onConfirm = vi.fn();
    const onCancel = vi.fn();
    renderWithHost(
      <ConfirmDialog
        open
        title='Delete project?'
        message='This cannot be undone.'
        confirmLabel='Delete'
        onConfirm={onConfirm}
        onCancel={onCancel}
      />
    );
    expect(screen.getByText('Delete project?')).toBeInTheDocument();
    expect(screen.getByText('This cannot be undone.')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Delete' }));
    expect(onConfirm).toHaveBeenCalledTimes(1);
    await userEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(onCancel).toHaveBeenCalledTimes(1);
  });

  it('names the confirm button "Confirm" unless told otherwise', () => {
    renderWithHost(
      <ConfirmDialog
        open
        title='Sure?'
        message='m'
        onConfirm={() => {}}
        onCancel={() => {}}
      />
    );
    expect(screen.getByRole('button', { name: 'Confirm' })).toBeEnabled();
  });

  it('renders nothing when closed', () => {
    renderWithHost(
      <ConfirmDialog
        open={false}
        title='Sure?'
        message='m'
        onConfirm={() => {}}
        onCancel={() => {}}
      />
    );
    expect(screen.queryByText('Sure?')).toBeNull();
  });

  it('while busy: the confirm reads its busy label, nothing can be pressed', async () => {
    const onConfirm = vi.fn();
    const onCancel = vi.fn();
    renderWithHost(
      <ConfirmDialog
        open
        title='Delete?'
        message='m'
        confirmLabel='Delete'
        busy
        busyLabel='Deleting…'
        onConfirm={onConfirm}
        onCancel={onCancel}
      />
    );
    expect(screen.getByRole('button', { name: 'Deleting…' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Cancel' })).toBeDisabled();
    fireEvent.click(screen.getByRole('button', { name: 'Deleting…' }));
    fireEvent.keyDown(document.body, { key: 'Escape' });
    expect(onConfirm).not.toHaveBeenCalled();
    expect(onCancel).not.toHaveBeenCalled();
  });
});

describe('ConfirmSheet', () => {
  it('is a notice with only a way out when no confirm is named', () => {
    renderWithHost(
      <ConfirmSheet
        open
        title='Heads up'
        message='Something happened.'
        secondaryMessage='Nothing to do about it.'
        onCancel={() => {}}
      />
    );
    expect(screen.getByText('Something happened.')).toBeInTheDocument();
    expect(screen.getByText('Nothing to do about it.')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Confirm' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Cancel' })).toBeEnabled();
  });
});

describe('ChoiceDialog', () => {
  function open(onChoose = vi.fn(), onCancel = vi.fn()) {
    renderWithHost(
      <ChoiceDialog
        open
        title='A question'
        message='Something is true.'
        choices={[
          { value: 'a', label: 'Do A', detail: 'What A does', primary: true },
          { value: 'b', label: 'Do B' },
          { value: 'c', label: 'Do C', disabled: true },
        ]}
        onChoose={onChoose}
        onCancel={onCancel}
      />
    );
    return { onChoose, onCancel };
  }

  it('shows the question and each answer, with its detail', () => {
    open();
    expect(screen.getByText('A question')).toBeInTheDocument();
    expect(screen.getByText('Something is true.')).toBeInTheDocument();
    expect(screen.getByLabelText('Do A')).toBeInTheDocument();
    expect(screen.getByLabelText('Do B')).toBeInTheDocument();
    expect(screen.getByText('What A does')).toBeInTheDocument();
  });

  it('answers with the chosen value', async () => {
    const { onChoose } = open();
    await userEvent.click(screen.getByLabelText('Do B'));
    expect(onChoose).toHaveBeenCalledWith('b');
  });

  it('keeps an unavailable answer in place, disabled', () => {
    open();
    expect(screen.getByLabelText('Do C')).toBeDisabled();
  });

  it('cancel answers nothing', async () => {
    const { onChoose, onCancel } = open();
    await userEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(onCancel).toHaveBeenCalled();
    expect(onChoose).not.toHaveBeenCalled();
  });

  it('is one component under both names', () => {
    expect(ChoiceSheet).toBe(ChoiceDialog);
  });
});

describe('ExportScopeDialog', () => {
  it('says how many tracks are hidden, pluralised', () => {
    renderWithHost(
      <ExportScopeDialog
        open
        hiddenCount={6}
        onChoose={() => {}}
        onCancel={() => {}}
      />
    );
    expect(screen.getByText(/6 hidden tracks/)).toBeInTheDocument();
  });

  it('answers with the scope', async () => {
    const onChoose = vi.fn();
    renderWithHost(
      <ExportScopeDialog
        open
        hiddenCount={2}
        onChoose={onChoose}
        onCancel={() => {}}
      />
    );
    await userEvent.click(screen.getByRole('button', { name: 'Whole score' }));
    expect(onChoose).toHaveBeenCalledWith('all');
    await userEvent.click(
      screen.getByRole('button', { name: 'Visible tracks only' })
    );
    expect(onChoose).toHaveBeenLastCalledWith('visible');
  });

  it('while exporting: that button says so, and nothing can be pressed', () => {
    const onChoose = vi.fn();
    const onCancel = vi.fn();
    renderWithHost(
      <ExportScopeDialog
        open
        hiddenCount={2}
        busy='all'
        onChoose={onChoose}
        onCancel={onCancel}
      />
    );
    expect(screen.getByRole('button', { name: 'Exporting…' })).toBeDisabled();
    expect(
      screen.getByRole('button', { name: 'Visible tracks only' })
    ).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Cancel' })).toBeDisabled();
    fireEvent.click(screen.getByRole('button', { name: 'Exporting…' }));
    expect(onChoose).not.toHaveBeenCalled();
    expect(onCancel).not.toHaveBeenCalled();
  });

  it('is one component under both names', () => {
    expect(ExportScopeSheet).toBe(ExportScopeDialog);
  });
});

describe('ShortcutHelpDialog', () => {
  it('renders nothing when closed', () => {
    renderWithHost(
      <ShortcutHelpDialog open={false} onClose={vi.fn()} lang='en' />
    );
    expect(screen.queryByText('Keyboard shortcuts')).toBeNull();
  });

  it('lists the shortcut table when open', () => {
    renderWithHost(<ShortcutHelpDialog open onClose={vi.fn()} lang='en' />, {
      texts: KEY_TEXTS,
    });
    expect(
      screen.getByRole('table', { name: 'editor.keyboardShortcuts' })
    ).toBeInTheDocument();
    // Every row of music_editing's table: its keys (one line per
    // alternative) beside its action. The action texts are the host's (the
    // music libraries name them by key), and here every text reads as its key.
    const rows = screen.getAllByRole('row');
    expect(rows).toHaveLength(SHORTCUTS.length);
    SHORTCUTS.forEach((shortcut, index) => {
      const row = within(rows[index]!);
      expect(row.getByRole('cell')).toHaveTextContent(shortcut.actionKey);
      for (const line of (shortcut.keys ?? shortcut.keysKey!).split(' / '))
        expect(row.getByRole('rowheader')).toHaveTextContent(line);
    });
    expect(screen.getByText('Ctrl/Cmd+Shift+Z')).toBeInTheDocument();
  });

  it('stacks alternative keys one per line', () => {
    renderWithHost(<ShortcutHelpDialog open onClose={vi.fn()} lang='en' />);
    const row = screen
      .getByText('Ctrl/Cmd+Home')
      .closest('[role="row"]') as HTMLElement;
    expect(within(row).getByText('Ctrl/Cmd+End')).toBeInTheDocument();
    // The separator is gone, which is what proves they are on separate lines
    // rather than in one run of text.
    expect(
      within(row).queryByText(/Ctrl\/Cmd\+Home \/ Ctrl\/Cmd\+End/)
    ).toBeNull();
    expect(within(row).getByRole('rowheader')).toBeInTheDocument();
    expect(within(row).getByRole('cell')).toBeInTheDocument();
  });

  it('links to the docs in the active language, in a new tab', () => {
    renderWithHost(<ShortcutHelpDialog open onClose={vi.fn()} lang='fr' />);
    const link = screen.getByRole('link', {
      name: 'Read the full documentation →',
    });
    expect(link).toHaveAttribute('href', '/fr/docs/shortcuts');
    expect(link).toHaveAttribute('target', '_blank');
    expect(link.getAttribute('rel')).toContain('noopener');
  });

  it('offers the host a button for the docs instead, when given one', async () => {
    const onOpenDocs = vi.fn();
    renderWithHost(
      <ShortcutHelpDialog open onClose={vi.fn()} onOpenDocs={onOpenDocs} />
    );
    await userEvent.click(
      screen.getByRole('button', { name: 'Read the full documentation →' })
    );
    expect(onOpenDocs).toHaveBeenCalledTimes(1);
  });

  it('close button calls onClose, and every control has a name', async () => {
    const onClose = vi.fn();
    renderWithHost(<ShortcutHelpDialog open onClose={onClose} lang='en' />);
    for (const button of within(screen.getByRole('dialog')).getAllByRole(
      'button'
    ))
      expect(button).toHaveAccessibleName();
    await userEvent.click(screen.getByRole('button', { name: 'Close' }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('groups every shortcut once, leaving out empty groups', () => {
    const sections = shortcutSections();
    expect(sections.length).toBeGreaterThan(0);
    for (const section of sections)
      expect(section.rows.length).toBeGreaterThan(0);
  });
});

describe('TrackerFitDialog', () => {
  const report = {
    clampedNotes: 12,
    droppedVoices: 0,
    droppedShortNotes: 0,
    quantisedNotes: 3,
  };

  it('names each loss of a fit report, and no loss that did not happen', () => {
    renderWithHost(
      <TrackerFitDialog
        open
        format='MOD'
        report={report}
        onConfirm={() => {}}
        onCancel={() => {}}
      />
    );
    const items = screen.getAllByRole('listitem');
    expect(items).toHaveLength(2);
    expect(items[0]).toHaveTextContent('12');
    expect(items[1]).toHaveTextContent('3');
  });

  it('takes the losses a host has already read', () => {
    renderWithHost(
      <TrackerFitDialog
        open
        format='MOD'
        losses={[{ kind: 'clampedNotes', count: 5 }]}
        onConfirm={() => {}}
        onCancel={() => {}}
      />
    );
    const items = screen.getAllByRole('listitem');
    expect(items).toHaveLength(1);
    expect(items[0]).toHaveTextContent('5');
  });

  it('exports anyway once, and not while busy', async () => {
    const onConfirm = vi.fn();
    const { rerender } = renderWithHost(
      <TrackerFitDialog
        open
        format='MOD'
        report={report}
        onConfirm={onConfirm}
        onCancel={() => {}}
      />
    );
    await userEvent.click(
      screen.getByRole('button', { name: 'Export anyway' })
    );
    expect(onConfirm).toHaveBeenCalledTimes(1);
    rerender(
      <TrackerFitDialog
        open
        format='MOD'
        report={report}
        busy
        onConfirm={onConfirm}
        onCancel={() => {}}
      />
    );
    const exporting = screen.getByRole('button', { name: 'Exporting…' });
    expect(exporting).toBeDisabled();
    fireEvent.click(exporting);
    expect(onConfirm).toHaveBeenCalledTimes(1);
  });
});

describe('GoToBarDialog', () => {
  function open(onGo: (text: string) => boolean) {
    const onClose = vi.fn();
    renderWithHost(
      <GoToBarDialog open barCount={8} onClose={onClose} onGo={onGo} />
    );
    return onClose;
  }

  it('hands over the text as typed and closes', async () => {
    const onGo = vi.fn(() => true);
    const onClose = open(onGo);
    await userEvent.type(screen.getByLabelText('Bar number'), ' 3 {Enter}');
    expect(onGo).toHaveBeenCalledWith(' 3 ');
    expect(onClose).toHaveBeenCalled();
  });

  it('stays open and says the range when the text names no bar', async () => {
    const onClose = open(() => false);
    await userEvent.type(screen.getByLabelText('Bar number'), 'abc{Enter}');
    expect(onClose).not.toHaveBeenCalled();
    expect(screen.getByText('This score has bars 1 to 8.')).toBeInTheDocument();
  });

  it('is one component under both names', () => {
    expect(GoToBarSheet).toBe(GoToBarDialog);
  });
});

describe('InsertBarsDialog', () => {
  it('submits the count, the position and whether to generate', async () => {
    const onSubmit = vi.fn();
    renderWithHost(
      <InsertBarsDialog open onClose={() => {}} onSubmit={onSubmit} />
    );
    const count = screen.getByLabelText('Number of bars');
    await userEvent.clear(count);
    await userEvent.type(count, '2');
    await userEvent.click(screen.getByRole('radio', { name: /before/i }));
    await userEvent.click(screen.getByRole('switch'));
    await userEvent.click(screen.getByRole('button', { name: 'Insert bars' }));
    expect(onSubmit).toHaveBeenCalledWith({
      count: 2,
      position: 'before',
      generate: true,
    });
  });

  it('defaults to four bars after the caret, not generated', async () => {
    const onSubmit = vi.fn();
    renderWithHost(
      <InsertBarsDialog open onClose={() => {}} onSubmit={onSubmit} />
    );
    expect(screen.getByRole('radio', { name: /after/i })).toBeChecked();
    await userEvent.click(screen.getByRole('button', { name: 'Insert bars' }));
    expect(onSubmit).toHaveBeenCalledWith({
      count: 4,
      position: 'after',
      generate: false,
    });
  });

  it('refuses a count that is not 1 to 999', async () => {
    const onSubmit = vi.fn();
    renderWithHost(
      <InsertBarsDialog open onClose={() => {}} onSubmit={onSubmit} />
    );
    const count = screen.getByLabelText('Number of bars');
    await userEvent.clear(count);
    await userEvent.type(count, '0');
    await userEvent.click(screen.getByRole('button', { name: 'Insert bars' }));
    expect(onSubmit).not.toHaveBeenCalled();
  });
});

describe('ScoreContextMenu', () => {
  const ids = (prefix: string, n: number) =>
    Array.from({ length: n }, (_, i) => `${prefix}${i}`);
  const noteSelection = (n: number): ScoreSelection => ({
    eventIds: ids('n', n),
    measureIds: [],
    trackIds: [],
  });
  const NOTES_CLIPBOARD: ClipboardData = {
    kind: 'notes',
    events: [],
    anchorTick: 0,
  };

  function open(
    input: {
      selection?: ScoreSelection;
      clipboard?: ClipboardData | null;
      playing?: boolean;
    } = {}
  ) {
    const onAction = vi.fn();
    const onClose = vi.fn();
    renderWithHost(
      <ScoreContextMenu
        x={10}
        y={10}
        model={scoreContextMenuModel({
          selection: input.selection ?? noteSelection(1),
          clipboard: input.clipboard ?? null,
          playing: input.playing ?? false,
        })}
        onAction={onAction}
        onClose={onClose}
      />
    );
    return { onAction, onClose };
  }
  /*
    The entries' labels and the subject are the host's texts, named by key in
    music_editing's model, so an unhosted render reads the key.
  */
  const item = (action: string) =>
    screen.getByRole('menuitem', { name: `editor.${action}` });

  it('is a menu, named, that says what it is about', () => {
    open({
      selection: { eventIds: [], measureIds: ids('m', 4), trackIds: [] },
    });
    const model = scoreContextMenuModel({
      selection: { eventIds: [], measureIds: ids('m', 4), trackIds: [] },
      clipboard: null,
      playing: false,
    });
    const menu = screen.getByRole('menu');
    expect(menu).toHaveAccessibleName();
    expect(model.subject).not.toBeNull();
    // Before the verbs: the subject is the menu's first line.
    expect(menu.firstElementChild).not.toHaveAttribute('role');
    expect(menu.firstElementChild?.textContent).not.toBe('');
    expect(screen.getAllByRole('menuitem')).toHaveLength(model.entries.length);
  });

  it('runs the action, then closes', async () => {
    const { onAction, onClose } = open();
    await userEvent.click(item('clear'));
    expect(onAction).toHaveBeenCalledWith('clear');
    expect(onClose).toHaveBeenCalled();
    expect(onAction.mock.invocationCallOrder[0]).toBeLessThan(
      onClose.mock.invocationCallOrder[0]!
    );
  });

  it('disables an entry that would do nothing rather than hiding it', () => {
    open();
    expect(item('paste')).toBeDisabled();
    expect(item('copy')).toBeEnabled();
  });

  it('offers Paste once something is on the clipboard', () => {
    open({ clipboard: NOTES_CLIPBOARD });
    expect(item('paste')).toBeEnabled();
  });

  it('closes on Escape and on a press elsewhere, not on a press inside', () => {
    const { onAction, onClose } = open();
    const menu = screen.getByRole('menu');
    fireEvent.pointerDown(menu);
    fireEvent.click(menu);
    expect(onClose).not.toHaveBeenCalled();
    // Elsewhere is the page itself: the menu's layer takes no press.
    fireEvent.pointerDown(document.body);
    expect(onClose).toHaveBeenCalledTimes(1);
    fireEvent.keyDown(menu, { key: 'Escape' });
    expect(onClose).toHaveBeenCalledTimes(2);
    // A dismissal is not a choice.
    expect(onAction).not.toHaveBeenCalled();
  });

  it('closes once for a choice, in the same turn', async () => {
    const { onAction, onClose } = open();
    await userEvent.click(item('copy'));
    expect(onAction).toHaveBeenCalledTimes(1);
    // The caller's close after the action, and no second one from the menu.
    expect(onClose).toHaveBeenCalledTimes(1);
    await Promise.resolve();
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('draws nothing while not open', () => {
    renderWithHost(
      <ScoreActionsSheet
        open={false}
        model={scoreContextMenuModel({
          selection: noteSelection(1),
          clipboard: null,
          playing: false,
        })}
        onAction={() => {}}
        onClose={() => {}}
      />
    );
    expect(screen.queryByRole('menu')).toBeNull();
  });
});

describe('PointerMenu (web)', () => {
  const ENTRIES = [
    { key: 'cut', label: 'Cut' },
    { key: 'paste', label: 'Paste', disabled: true },
  ];

  it('reports a choice as a choice alone, and a dismissal as a close alone', async () => {
    const onChoose = vi.fn();
    const onClose = vi.fn();
    renderWithHost(
      <PointerMenu
        open
        x={10}
        y={20}
        title='Score actions'
        entries={ENTRIES}
        onChoose={onChoose}
        onClose={onClose}
      />
    );
    // Closing after a choice is the caller's: the menu's own close for a
    // choice (`'select'`) is not passed on, now or later in the turn.
    await userEvent.click(screen.getByRole('menuitem', { name: 'Cut' }));
    await Promise.resolve();
    expect(onChoose).toHaveBeenCalledExactlyOnceWith('cut');
    expect(onClose).not.toHaveBeenCalled();

    fireEvent.keyDown(screen.getByRole('menu'), { key: 'Escape' });
    expect(onClose).toHaveBeenCalledTimes(1);
    fireEvent.pointerDown(document.body);
    expect(onClose).toHaveBeenCalledTimes(2);
    fireEvent.contextMenu(document.body);
    expect(onClose).toHaveBeenCalledTimes(3);
    expect(onChoose).toHaveBeenCalledTimes(1);
  });

  it('is named without a drawn heading, with a pointer`s rows', () => {
    renderWithHost(
      <PointerMenu
        open
        x={10}
        y={20}
        title='Score actions'
        subject='2 bars'
        entries={ENTRIES}
        hint='Hold to open'
        onChoose={() => {}}
        onClose={() => {}}
      />
    );
    const menu = screen.getByRole('menu', { name: 'Score actions' });
    expect(screen.queryByText('Score actions')).toBeNull();
    // The subject is the first line, then the entries, then the hint.
    expect(menu.firstElementChild?.textContent).toBe('2 bars');
    expect(menu.lastElementChild?.textContent).toBe('Hold to open');
    expect(menu).toHaveClass('w-52', 'rounded-md', 'py-1');
    expect(menu.className).not.toContain('[&>');
    for (const row of screen.getAllByRole('menuitem'))
      expect(row).toHaveClass('px-3', 'py-1.5', 'text-sm');
    expect(screen.getByRole('menuitem', { name: 'Paste' })).toBeDisabled();
  });

  it('leaves the page under it live: a click elsewhere closes it and lands', async () => {
    function Host() {
      const [at, setAt] = useState<{ x: number; y: number } | null>({
        x: 10,
        y: 20,
      });
      const [clicks, setClicks] = useState(0);
      return (
        <>
          <button type='button' onClick={() => setClicks(n => n + 1)}>
            Under {clicks}
          </button>
          {at ? (
            <PointerMenu
              open
              x={at.x}
              y={at.y}
              title='Score actions'
              entries={ENTRIES}
              onChoose={() => {}}
              onClose={() => setAt(null)}
            />
          ) : null}
        </>
      );
    }
    renderWithHost(<Host />);
    const menu = screen.getByRole('menu');
    // The layer the menu floats on takes no press; the menu does.
    expect((menu.parentElement as HTMLElement).style.pointerEvents).toBe(
      'none'
    );
    expect(menu.style.pointerEvents).toBe('auto');
    await userEvent.click(screen.getByRole('button', { name: 'Under 0' }));
    expect(screen.queryByRole('menu')).toBeNull();
    expect(screen.getByRole('button', { name: 'Under 1' })).toBeDefined();
  });

  it('reopens at the new point on a right click elsewhere', () => {
    // As `ScoreEditorView` hosts it: mounted for the press that opened it,
    // unmounted on close, opened by the target's own context-menu handler.
    function Host() {
      const [at, setAt] = useState<{ x: number; y: number } | null>(null);
      return (
        <>
          <div
            data-testid='score'
            onContextMenu={event => {
              event.preventDefault();
              setAt({ x: event.clientX, y: event.clientY });
            }}
          />
          {at ? (
            <PointerMenu
              open
              x={at.x}
              y={at.y}
              title='Score actions'
              entries={ENTRIES}
              onChoose={() => {}}
              onClose={() => setAt(null)}
            />
          ) : null}
        </>
      );
    }
    renderWithHost(<Host />);
    const score = screen.getByTestId('score');
    const rightClick = (clientX: number, clientY: number) => {
      // A browser's right click: the press, then the context-menu event.
      fireEvent.pointerDown(score, { button: 2, clientX, clientY });
      fireEvent.contextMenu(score, { button: 2, clientX, clientY });
    };
    rightClick(30, 40);
    expect(screen.getByRole('menu').style.left).toBe('30px');
    expect(screen.getByRole('menu').style.top).toBe('40px');

    rightClick(70, 90);
    expect(screen.getAllByRole('menu')).toHaveLength(1);
    expect(screen.getByRole('menu').style.left).toBe('70px');
    expect(screen.getByRole('menu').style.top).toBe('90px');

    // The context-menu event alone (the keyboard's menu key): the menu's
    // close and the target's open land in one event, and the open wins.
    fireEvent.contextMenu(score, { button: 2, clientX: 15, clientY: 16 });
    expect(screen.getByRole('menu').style.left).toBe('15px');
    expect(screen.getByRole('menu').style.top).toBe('16px');

    // A plain press elsewhere just closes it.
    fireEvent.pointerDown(score, { button: 0 });
    expect(screen.queryByRole('menu')).toBeNull();
  });
});

describe('field helpers', () => {
  it('shows what was typed as typed on the web', () => {
    expect(AS_TYPED_INPUT_CLASS).toBe('normal-case tracking-normal');
  });

  it('draws selectable text', () => {
    renderWithHost(
      <SelectableText className='font-mono'>sk-123</SelectableText>
    );
    expect(screen.getByText('sk-123')).toHaveClass('font-mono');
  });
});
