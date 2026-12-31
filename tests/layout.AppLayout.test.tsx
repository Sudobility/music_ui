/**
 * The editor's layout as the web draws it: `AppLayout` (the arrangement) and
 * `ProjectEditor` (the web app's composition around it), over a real store.
 * Regions and their order, the app bar's title field and menus, the panels
 * that open and close, and what a job owning the score switches off.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ReactElement } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { createAppStore } from '@sudobility/music_lib';
import { twinkleScore } from '@sudobility/music_types/test';
import type { Score } from '@sudobility/music_types';
import {
  initializeMusicPlayer,
  resetMusicPlayer,
} from '@sudobility/music_player/core';
import { MockMusicPlayer } from '@sudobility/music_player/mocks';
import { createMusicIo } from '@sudobility/music_io/mocks';
import { NavigatorProvider } from '../src/navigation/navigator';
import { KEY_TEXTS, renderWithHost } from './render';

vi.mock('@sudobility/music_client', async importOriginal => ({
  ...(await importOriginal<Record<string, unknown>>()),
  useProjectGeneration: vi.fn(),
}));
// The 3D stage needs a WebGL context jsdom has none of; what is pinned here
// is the swap, not the scene.
vi.mock('@sudobility/music_spatial', () => ({
  SpatialView: () => <div data-testid='spatial-view-stub' />,
}));

import { useProjectGeneration } from '@sudobility/music_client';
import {
  AppLayout,
  ProjectEditor,
  trackInfoShown,
  type AppLayoutProps,
  type AppLayoutScoreSlot,
  type ProjectEditorProps,
} from '../src/layout';

const IDLE = {
  status: 'ready',
  generating: false,
  error: null,
  progress: null,
  live: 'off',
  start: vi.fn(),
  cancel: vi.fn(),
};

function makeStore(score: Score | null = twinkleScore()) {
  const store = createAppStore({ context: {} });
  if (score) store.getState().setScore(score);
  return store;
}
type Store = ReturnType<typeof makeStore>;

const libraryCopy = {
  selection: () => ({
    none: 'No selection',
    notes: (n: number) => `${n} notes`,
    measures: (n: number) => `${n} bars`,
    tracks: (n: number) => `${n} tracks`,
    regenerated: (text: string) => `${text}, regenerated`,
  }),
} as never;

function makeController() {
  return {
    bus: new MockMusicPlayer().bus,
    togglePlay: vi.fn(),
    stop: vi.fn(),
    seek: vi.fn(),
    seekToMeasure: vi.fn(),
    goToStart: vi.fn(),
    previousMeasure: vi.fn(),
    nextMeasure: vi.fn(),
    setLoopFromSelection: vi.fn(),
    clearLoop: vi.fn(),
    toggleLoop: vi.fn(),
    setTempoMultiplier: vi.fn(),
    setMetronome: vi.fn(),
    setMasterVolume: vi.fn(),
  };
}

/** A score view that shows what it was handed and can toggle the inspector. */
function ScoreStub(slot: {
  readOnly?: boolean | undefined;
  inspectorOpen?: boolean | undefined;
  onToggleInspector?: (() => void) | undefined;
}) {
  return (
    <div
      data-testid='score-slot'
      data-readonly={String(slot.readOnly)}
      data-inspector={String(slot.inspectorOpen)}
    >
      <button type='button' onClick={slot.onToggleInspector}>
        toggle-inspector
      </button>
    </div>
  );
}

function wrap(ui: ReactElement, go = vi.fn()) {
  return renderWithHost(
    <NavigatorProvider value={{ go } as never}>
      <QueryClientProvider
        client={
          new QueryClient({
            defaultOptions: { queries: { retry: false, gcTime: 0 } },
          })
        }
      >
        {ui}
      </QueryClientProvider>
    </NavigatorProvider>,
    { texts: KEY_TEXTS }
  );
}

function renderEditor(store: Store, over: Partial<ProjectEditorProps> = {}) {
  const onNavigate = vi.fn();
  const go = vi.fn();
  const props = {
    store,
    onNavigate,
    lang: 'en',
    siteOrigin: 'http://test.local',
    hookContext: {
      networkClient: { request: async () => ({ ok: false, status: 500 }) },
      baseUrl: 'http://test.local',
      getToken: async () => 'tok',
      token: 'tok',
    },
    controller: makeController(),
    io: createMusicIo(),
    renderAudio: async () => ({ samples: new Float32Array(0), sampleRate: 1 }),
    libraryCopy,
    reportError: vi.fn(),
    generationClient: {},
    generationGetToken: async () => 'tok',
    generationLive: false,
    onGenerationStartError: () => false,
    midiService: { analyze: vi.fn(), import: vi.fn() },
    musicXmlService: { import: vi.fn() },
    onImportError: vi.fn(),
    renderScoreEditor: (slot: Parameters<typeof ScoreStub>[0]) => (
      <ScoreStub {...slot} />
    ),
    creditBadge: <span data-testid='credit-badge' />,
    renderDeveloperSettings: (p: { open: boolean }) => (
      <div data-testid='dev-settings' data-open={String(p.open)} />
    ),
    ...over,
  } as unknown as ProjectEditorProps;
  const view = wrap(<ProjectEditor {...props} />, go);
  return { ...view, onNavigate, go };
}

function renderLayout(store: Store, over: Partial<AppLayoutProps> = {}) {
  return wrap(
    <AppLayout
      store={store}
      libraryCopy={libraryCopy}
      controller={makeController() as never}
      renderScore={(slot: AppLayoutScoreSlot) => <ScoreStub {...slot} />}
      {...over}
    />
  );
}

const follows = (a: Element, b: Element) =>
  Boolean(a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING);

beforeEach(() => {
  initializeMusicPlayer(new MockMusicPlayer());
  vi.mocked(useProjectGeneration).mockReturnValue(IDLE as never);
});
afterEach(() => resetMusicPlayer());

describe('AppLayout: regions', () => {
  it('arranges bar, score, inspector, transport, keyboard and status bar in that order', () => {
    renderEditor(makeStore());
    const bar = screen.getByRole('banner');
    const score = screen.getByTestId('score-slot');
    const inspector = screen.getByLabelText('editor.inspectorPanel');
    const transport = screen.getByRole('toolbar', {
      name: 'transport.transport',
    });
    const keyboard = screen.getByRole('img', { name: 'editor.pianoKeyboard' });
    const status = screen.getByRole('status', { name: 'editor.statusBar' });
    expect(follows(bar, score)).toBe(true);
    expect(follows(score, inspector)).toBe(true);
    expect(follows(inspector, transport)).toBe(true);
    // The keyboard is the one row whose height changes: it is below the
    // transport, so opening it never moves the row a hand goes to.
    expect(follows(transport, keyboard)).toBe(true);
    expect(follows(keyboard, status)).toBe(true);
    expect(screen.getByTestId('credit-badge')).toBeInTheDocument();
  });

  it('bounds the editor to the viewport', () => {
    const { container } = renderEditor(makeStore());
    expect(container.firstElementChild).toHaveClass(
      'flex',
      'h-screen',
      'min-h-0',
      'flex-col'
    );
  });

  it('draws no app bar when the host passes none', () => {
    renderLayout(makeStore());
    expect(screen.queryByRole('banner')).toBeNull();
    expect(
      screen.getByRole('toolbar', { name: 'transport.transport' })
    ).toBeInTheDocument();
  });

  it('leaves out the regions a host switches off', () => {
    renderLayout(makeStore(), {
      inspector: null,
      keyboard: false,
      spatial: false,
      statusBar: false,
    });
    expect(screen.queryByLabelText('editor.inspectorPanel')).toBeNull();
    expect(
      screen.queryByRole('img', { name: 'editor.pianoKeyboard' })
    ).toBeNull();
    expect(
      screen.queryByRole('button', { name: 'editor.hideKeyboard' })
    ).toBeNull();
    expect(
      screen.queryByRole('button', { name: 'editor.showSpatial' })
    ).toBeNull();
    expect(
      screen.queryByRole('status', { name: 'editor.statusBar' })
    ).toBeNull();
    expect(screen.getByTestId('score-slot')).toHaveAttribute(
      'data-inspector',
      'false'
    );
  });

  it('puts a host’s tabs, toolbar row, lyric row and job strip in their places', () => {
    renderLayout(makeStore(), {
      tabs: <div data-testid='tabs' />,
      renderToolbar: () => <div data-testid='toolbar-row' />,
      belowScore: <div data-testid='below-score' />,
      statusStrip: <div data-testid='strip' />,
    });
    const order = ['tabs', 'toolbar-row', 'score-slot', 'below-score', 'strip'];
    const nodes = order.map(id => screen.getByTestId(id));
    nodes.slice(1).forEach((node, i) => {
      expect(follows(nodes[i]!, node)).toBe(true);
    });
    expect(
      follows(
        screen.getByTestId('strip'),
        screen.getByRole('toolbar', { name: 'transport.transport' })
      )
    ).toBe(true);
  });
});

describe('AppLayout: panels', () => {
  it('opens with the inspector, a 280px column, and toggles it from the score view', async () => {
    renderEditor(makeStore());
    const user = userEvent.setup();
    const inspector = screen.getByLabelText('editor.inspectorPanel');
    const column = inspector.closest('.border-l') as HTMLElement;
    expect(column.style.width).toBe('280px');
    expect(screen.getByTestId('score-slot')).toHaveAttribute(
      'data-inspector',
      'true'
    );

    await user.click(screen.getByText('toggle-inspector'));
    expect(screen.queryByLabelText('editor.inspectorPanel')).toBeNull();
    await user.click(screen.getByText('toggle-inspector'));
    expect(screen.getByLabelText('editor.inspectorPanel')).toBeInTheDocument();
  });

  it('collapses the keyboard as the store’s device preference and unmounts it', async () => {
    const store = makeStore();
    renderEditor(store);
    const user = userEvent.setup();
    expect(
      screen.getByRole('img', { name: 'editor.pianoKeyboard' })
    ).toBeInTheDocument();
    await user.click(
      screen.getByRole('button', { name: 'editor.hideKeyboard' })
    );
    expect(store.getState().keyboardCollapsed).toBe(true);
    expect(
      screen.queryByRole('img', { name: 'editor.pianoKeyboard' })
    ).toBeNull();
    // Not a mode switch: the score is untouched.
    expect(screen.getByTestId('score-slot')).toBeInTheDocument();
    await user.click(
      screen.getByRole('button', { name: 'editor.showKeyboard' })
    );
    expect(
      screen.getByRole('img', { name: 'editor.pianoKeyboard' })
    ).toBeInTheDocument();
  });

  it('takes the keyboard preference from the host when it holds it', async () => {
    const store = makeStore();
    const onToggleKeyboard = vi.fn();
    renderLayout(store, { keyboardCollapsed: true, onToggleKeyboard });
    expect(
      screen.queryByRole('img', { name: 'editor.pianoKeyboard' })
    ).toBeNull();
    await userEvent
      .setup()
      .click(screen.getByRole('button', { name: 'editor.showKeyboard' }));
    expect(onToggleKeyboard).toHaveBeenCalledTimes(1);
    expect(store.getState().keyboardCollapsed).toBe(false);
  });

  it('shows the Spatial stage in the score’s place and mixes through it for as long', async () => {
    const store = makeStore();
    const onSpatialActiveChange = vi.fn();
    const view = renderLayout(store, { onSpatialActiveChange });
    const user = userEvent.setup();
    expect(store.getState().unpluggedActive).toBe(false);

    await user.click(
      screen.getByRole('button', { name: 'editor.showSpatial' })
    );
    expect(screen.queryByTestId('score-slot')).toBeNull();
    expect(screen.getByTestId('spatial-view-stub')).toBeInTheDocument();
    expect(store.getState().unpluggedActive).toBe(true);
    expect(onSpatialActiveChange).toHaveBeenLastCalledWith(true);

    await user.click(
      screen.getByRole('button', { name: 'editor.hideSpatial' })
    );
    expect(screen.getByTestId('score-slot')).toBeInTheDocument();
    expect(store.getState().unpluggedActive).toBe(false);

    // Never left on with nothing to show it: leaving the editor clears it.
    await user.click(
      screen.getByRole('button', { name: 'editor.showSpatial' })
    );
    view.unmount();
    expect(store.getState().unpluggedActive).toBe(false);
  });

  it('keeps the notation while there is no score to stage', async () => {
    renderLayout(makeStore(null));
    await userEvent
      .setup()
      .click(screen.getByRole('button', { name: 'editor.showSpatial' }));
    expect(screen.getByTestId('score-slot')).toBeInTheDocument();
  });

  it('hands the score view the track gutter the host chose', () => {
    let seen: AppLayoutScoreSlot | null = null;
    renderLayout(makeStore(), {
      trackInfo: 'full',
      renderScore: slot => {
        seen = slot;
        return <ScoreStub {...slot} />;
      },
    });
    // The web never trades the gutter for the inspector.
    expect(seen!.trackInfo).toBe('full');
    expect(seen!.rightInset).toBe(0);
  });

  it('trades the full gutter for the inspector only where the two cannot share the screen', () => {
    expect(trackInfoShown('full', true, true)).toBe('hidden');
    expect(trackInfoShown('full', true, false)).toBe('full');
    expect(trackInfoShown('icon', true, true)).toBe('icon');
    expect(trackInfoShown('hidden', false, true)).toBe('hidden');
    expect(trackInfoShown('full', false, true)).toBe('full');
  });
});

describe('app bar: title', () => {
  function renderTitled(name: string) {
    const store = makeStore();
    act(() => store.setState({ projectName: name } as never));
    const onRename = vi.fn((next: string) =>
      store.setState({ projectName: next } as never)
    );
    renderLayout(store, { appBar: { onSave: vi.fn(), onRename } });
    return { store, onRename };
  }

  it('names the project and edits it in a field', async () => {
    const { onRename } = renderTitled('My Song');
    const user = userEvent.setup();
    const title = screen.getByRole('button', {
      name: 'editor.editProjectTitle',
    });
    expect(title).toHaveTextContent('My Song');

    await user.click(title);
    const field = screen.getByLabelText('editor.projectTitle');
    expect(field).toHaveFocus();
    expect(field).toHaveValue('My Song');
    await user.clear(field);
    await user.type(field, '  New Title ');
    // Leaving the field commits, trimmed.
    await user.tab();

    expect(onRename).toHaveBeenCalledWith('New Title');
    expect(
      screen.getByRole('button', { name: 'editor.editProjectTitle' })
    ).toHaveTextContent('New Title');
  });

  it('commits on Enter, abandons on Escape and ignores a blank or unchanged name', async () => {
    const { onRename } = renderTitled('My Song');
    const user = userEvent.setup();
    const open = () =>
      user.click(
        screen.getByRole('button', { name: 'editor.editProjectTitle' })
      );

    await open();
    await user.clear(screen.getByLabelText('editor.projectTitle'));
    await user.type(screen.getByLabelText('editor.projectTitle'), 'Second');
    await user.keyboard('{Enter}');
    expect(onRename).toHaveBeenLastCalledWith('Second');
    expect(onRename).toHaveBeenCalledTimes(1);

    await open();
    await user.type(screen.getByLabelText('editor.projectTitle'), ' again');
    await user.keyboard('{Escape}');
    expect(screen.queryByLabelText('editor.projectTitle')).toBeNull();

    await open();
    await user.clear(screen.getByLabelText('editor.projectTitle'));
    await user.keyboard('{Enter}');

    await open();
    await user.keyboard('{Enter}');
    expect(onRename).toHaveBeenCalledTimes(1);
  });

  it('shows the title as text where the host cannot rename', () => {
    const store = makeStore();
    act(() => store.setState({ projectName: 'My Song' } as never));
    renderLayout(store, { appBar: { onSave: vi.fn() } });
    expect(screen.getByRole('banner')).toHaveTextContent('My Song');
    expect(
      screen.queryByRole('button', { name: 'editor.editProjectTitle' })
    ).toBeNull();
  });

  it('says so when the project has no name', () => {
    renderEditor(makeStore());
    expect(
      screen.getByRole('button', { name: 'editor.editProjectTitle' })
    ).toHaveTextContent('editor.untitledProject');
  });

  it('shows the save state and goes back through the shared navigator', async () => {
    const { go } = renderEditor(makeStore());
    expect(screen.getByLabelText('editor.saveState')).toBeInTheDocument();
    await userEvent
      .setup()
      .click(screen.getByRole('button', { name: 'editor.backToDashboard' }));
    expect(go).toHaveBeenCalledWith('projects');
  });
});

describe('app bar: menus', () => {
  it('opens the export menu on its formats and closes it on a press elsewhere', async () => {
    renderEditor(makeStore());
    const user = userEvent.setup();
    const trigger = screen.getByRole('button', { name: 'editor.exportMenu' });
    expect(trigger).toHaveAttribute('aria-haspopup', 'menu');
    expect(trigger).toHaveAttribute('aria-expanded', 'false');

    await user.click(trigger);
    expect(trigger).toHaveAttribute('aria-expanded', 'true');
    const menu = screen.getByRole('menu');
    expect(within(menu).getAllByRole('menuitem').length).toBeGreaterThan(3);
    // Print is not an export: it is its own button.
    expect(
      within(menu).queryByRole('menuitem', { name: 'editor.print' })
    ).toBeNull();

    // A press inside the menu's own wrapper keeps it; one outside closes it.
    await user.click(menu);
    expect(screen.getByRole('menu')).toBeInTheDocument();
    await user.click(screen.getByRole('status', { name: 'editor.statusBar' }));
    expect(screen.queryByRole('menu')).toBeNull();
    expect(trigger).toHaveAttribute('aria-expanded', 'false');
  });

  it('shows one menu at a time, and a trigger closes its own', async () => {
    renderEditor(makeStore());
    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: 'editor.exportMenu' }));
    await user.click(screen.getByRole('button', { name: 'editor.themeMenu' }));
    expect(screen.getAllByRole('menu')).toHaveLength(1);
    expect(
      screen.getByRole('menuitem', { name: 'settings.themeDark' })
    ).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'editor.themeMenu' }));
    expect(screen.queryByRole('menu')).toBeNull();
  });

  it('writes the chosen export and closes the menu', async () => {
    const io = createMusicIo();
    const saveMidi = vi.spyOn(io, 'saveMidi');
    const store = makeStore();
    renderEditor(store, { io });
    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: 'editor.exportMenu' }));
    const items = screen.getAllByRole('menuitem');
    await user.click(items[0]!);
    expect(screen.queryByRole('menu')).toBeNull();
    await vi.waitFor(() => expect(saveMidi).toHaveBeenCalledTimes(1));
  });

  it('sets the theme chosen and marks the one in use', async () => {
    const store = makeStore();
    renderEditor(store);
    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: 'editor.themeMenu' }));
    expect(
      screen.getAllByRole('menuitem').map(item => item.textContent)
    ).toEqual([
      'settings.themeLight',
      'settings.themeDark',
      'settings.themeSystem',
    ]);
    await user.click(
      screen.getByRole('menuitem', { name: 'settings.themeDark' })
    );
    expect(store.getState().themeMode).toBe('dark');
    expect(screen.queryByRole('menu')).toBeNull();

    await user.click(screen.getByRole('button', { name: 'editor.themeMenu' }));
    expect(
      screen.getByRole('menuitem', { name: 'settings.themeDark' })
    ).toHaveClass('bg-accent', 'text-accent-foreground');
    expect(
      screen.getByRole('menuitem', { name: 'settings.themeLight' })
    ).not.toHaveClass('bg-accent');
  });

  it('offers the snapshot commands, and only for a project with a score', async () => {
    renderEditor(makeStore(null));
    const user = userEvent.setup();
    await user.click(
      screen.getByRole('button', { name: 'editor.projectMenu' })
    );
    const names = [
      'editor.createSnapshot',
      'editor.openSnapshot',
      'editor.managePublished',
    ];
    expect(
      screen.getAllByRole('menuitem').map(item => item.textContent)
    ).toEqual(names);
    for (const name of names) {
      expect(screen.getByRole('menuitem', { name })).toBeDisabled();
    }
    expect(screen.getByRole('button', { name: 'editor.print' })).toBeDisabled();
  });

  it('opens the snapshot dialog chosen', async () => {
    renderEditor(makeStore());
    const user = userEvent.setup();
    await user.click(
      screen.getByRole('button', { name: 'editor.projectMenu' })
    );
    await user.click(
      screen.getByRole('menuitem', { name: 'editor.createSnapshot' })
    );
    expect(screen.queryByRole('menu')).toBeNull();
    expect(await screen.findByRole('dialog')).toBeInTheDocument();
  });

  it('switches developer mode in the settings menu, which unlocks the developer settings', async () => {
    const store = makeStore();
    renderEditor(store);
    const user = userEvent.setup();
    expect(screen.queryByTestId('dev-settings')).toBeNull();

    await user.click(
      screen.getByRole('button', { name: 'editor.settingsMenu' })
    );
    const settings = screen.getByRole('menuitem', {
      name: 'editor.developerSettings',
    });
    expect(settings).toBeDisabled();
    const mode = screen.getByRole('checkbox', {
      name: 'editor.developerMode',
    });
    expect(mode).not.toBeChecked();

    await user.click(mode);
    expect(store.getState().developerMode).toBe(true);
    // The menu stays open to show the switch it just made.
    expect(screen.getByRole('menu')).toBeInTheDocument();
    expect(
      screen.getByRole('checkbox', { name: 'editor.developerMode' })
    ).toBeChecked();
    expect(screen.getByTestId('dev-settings')).toHaveAttribute(
      'data-open',
      'false'
    );

    await user.click(
      screen.getByRole('menuitem', { name: 'editor.developerSettings' })
    );
    expect(screen.queryByRole('menu')).toBeNull();
    expect(screen.getByTestId('dev-settings')).toHaveAttribute(
      'data-open',
      'true'
    );
  });

  it('links the documentation in a new tab and opens the shortcut help', async () => {
    const store = makeStore();
    renderEditor(store);
    const docs = screen.getByRole('link', { name: 'editor.openDocs' });
    expect(docs).toHaveAttribute('href', '/en/docs');
    expect(docs).toHaveAttribute('target', '_blank');
    expect(docs).toHaveAttribute('rel', 'noopener noreferrer');

    await userEvent
      .setup()
      .click(screen.getByRole('button', { name: 'editor.keyboardShortcuts' }));
    expect(store.getState().dialogs.shortcutHelp).toBe(true);
  });

  it('prints through the host’s navigation', async () => {
    const store = makeStore();
    const { onNavigate } = renderEditor(store);
    await userEvent
      .setup()
      .click(screen.getByRole('button', { name: 'editor.print' }));
    expect(onNavigate).toHaveBeenCalledWith(
      `/project/${store.getState().projectId ?? ''}/print`
    );
  });
});

describe('status bar: issues', () => {
  function storeWithIssue() {
    const store = makeStore();
    const score = store.getState().score!;
    const first = score.tracks[0]!.measures[0]!.voices[0]!.events[0]!;
    const invalid = {
      ...score,
      tracks: score.tracks.map(track => ({
        ...track,
        measures: track.measures.map(measure => ({
          ...measure,
          voices: measure.voices.map(voice => ({
            ...voice,
            events: voice.events.map(event =>
              event.id === first.id ? { ...event, velocity: -5 } : event
            ),
          })),
        })),
      })),
    };
    act(() =>
      store.getState().setScore(invalid as never, { resetHistory: false })
    );
    expect(store.getState().validationIssues.length).toBeGreaterThan(0);
    return { store, noteId: first.id };
  }

  it('is off while the score is clean', () => {
    renderEditor(makeStore());
    expect(
      screen.getByRole('button', { name: 'editor.validationIssues' })
    ).toBeDisabled();
  });

  it('lists the issues, selects what one is about and closes', async () => {
    const { store, noteId } = storeWithIssue();
    renderEditor(store);
    const user = userEvent.setup();
    const trigger = screen.getByRole('button', {
      name: 'editor.validationIssues',
    });
    expect(trigger).toHaveTextContent(
      String(store.getState().validationIssues.length)
    );

    await user.click(trigger);
    const list = screen.getByRole('list', { name: 'editor.validationList' });
    await user.click(within(list).getAllByRole('listitem')[0]!);

    expect(store.getState().selection.eventIds).toEqual([noteId]);
    expect(
      screen.queryByRole('list', { name: 'editor.validationList' })
    ).toBeNull();
  });

  it('navigates from the keyboard too', async () => {
    const { store, noteId } = storeWithIssue();
    renderEditor(store);
    const user = userEvent.setup();
    await user.click(
      screen.getByRole('button', { name: 'editor.validationIssues' })
    );
    const row = within(
      screen.getByRole('list', { name: 'editor.validationList' })
    ).getAllByRole('listitem')[0]!;
    within(row).getByRole('button').focus();
    await user.keyboard('{Enter}');
    expect(store.getState().selection.eventIds).toEqual([noteId]);
  });

  it('offers the repair, refused while the transport plays', async () => {
    const { store } = storeWithIssue();
    renderEditor(store);
    const user = userEvent.setup();
    await user.click(
      screen.getByRole('button', { name: 'editor.validationIssues' })
    );
    const fix = screen.getByRole('button', { name: 'editor.fixIssues' });
    expect(fix).toBeEnabled();
    act(() => store.setState({ state: 'playing' } as never));
    expect(
      screen.getByRole('button', { name: 'editor.fixIssues' })
    ).toBeDisabled();
    act(() => store.setState({ state: 'stopped' } as never));

    await user.click(screen.getByRole('button', { name: 'editor.fixIssues' }));
    // What the repair did is said in a toast, whatever it managed.
    expect(store.getState().toasts.length).toBeGreaterThan(0);
  });
});

describe('a job owns the project: locked, not covered', () => {
  beforeEach(() => {
    vi.mocked(useProjectGeneration).mockReturnValue({
      ...IDLE,
      status: 'generating',
      generating: true,
      progress: { stage: 'part', label: 'Bass', done: 1, total: 3 },
      live: 'live',
    } as never);
  });

  it('shows the strip between the score and the transport, and refuses edits and Play', () => {
    const store = makeStore();
    renderEditor(store);
    const strip = screen.getByTestId('generation-status-strip');
    expect(strip.className).not.toContain('inset-0');
    expect(follows(screen.getByTestId('score-slot'), strip)).toBe(true);
    expect(
      follows(
        strip,
        screen.getByRole('toolbar', { name: 'transport.transport' })
      )
    ).toBe(true);

    expect(screen.getByTestId('score-slot')).toHaveAttribute(
      'data-readonly',
      'true'
    );
    expect(
      screen.getByRole('button', { name: 'transport.play' })
    ).toBeDisabled();
    expect(screen.getByRole('button', { name: 'editor.undo' })).toBeDisabled();
    expect(store.getState().editLocked).toBe(true);
    // Leaving is ordinary navigation.
    expect(
      screen.getByRole('button', { name: 'editor.backToDashboard' })
    ).toBeEnabled();
  });

  it('releases the lock once the job is over', () => {
    const store = makeStore();
    const view = renderEditor(store);
    expect(store.getState().editLocked).toBe(true);
    vi.mocked(useProjectGeneration).mockReturnValue(IDLE as never);
    // Any render picks the hook's new answer up.
    act(() => store.getState().setDeveloperMode(true));
    expect(store.getState().editLocked).toBe(false);
    expect(screen.queryByTestId('generation-status-strip')).toBeNull();
    view.unmount();
  });
});
