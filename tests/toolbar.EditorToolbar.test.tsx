/**
 * The editing bar, as the web draws it (jsdom resolves the web sides of the
 * platform pairs). The edits each control makes are music_editing's and are
 * tested there and in the apps; this holds the bar's own shape: what is
 * offered, how it is named, what state it reports, and what stays outside
 * the scroller.
 */
import { describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, within } from '@testing-library/react';
import type { ComponentProps, ReactElement } from 'react';
import { createAppStore, stressScore } from '@sudobility/music_lib';
import type { EditorStoreApi } from '@sudobility/music_lib';
import { TOOLBAR_CONTROLS } from '@sudobility/music_types';
import { KEY_TEXTS, renderWithHost } from './render';
import { EditorToolbar } from '../src/toolbar/EditorToolbar';

const render = (ui: ReactElement) => renderWithHost(ui, { texts: KEY_TEXTS });

function makeStore(withScore = true): EditorStoreApi {
  const store = createAppStore({ context: {} });
  if (withScore) store.getState().setScore(stressScore(2, 4));
  return store;
}

function setup(
  props: Partial<ComponentProps<typeof EditorToolbar>> = {},
  store = makeStore()
) {
  const onLayoutModeChange = vi.fn();
  const view = render(
    <EditorToolbar
      store={store}
      layoutMode='page'
      onLayoutModeChange={onLayoutModeChange}
      {...props}
    />
  );
  return { store, onLayoutModeChange, view };
}

/** Each control's accessible name, by its music_types id. */
const NAME_OF: Partial<Record<(typeof TOOLBAR_CONTROLS)[number], string>> = {
  addTrack: 'editor.addTrack',
  noteDuration: 'editor.noteDuration',
  dotted: 'editor.dotted',
  triplet: 'editor.triplet',
  accidental: 'editor.accidental',
  articulation: 'editor.articulation',
  ornament: 'editor.ornament',
  tie: 'editor.toggleTie',
  insertMode: 'editor.insertMode',
  replaceMode: 'editor.replaceMode',
  stackMode: 'editor.stackMode',
  insertNote: 'editor.insertNote',
  slur: 'editor.slur',
  crescendo: 'editor.crescendo',
  diminuendo: 'editor.diminuendo',
  arpeggiate: 'editor.arpeggiate',
  beamBreak: 'editor.beamBreak',
  beamNone: 'editor.beamNone',
  fermata: 'editor.fermata',
  noteInput: 'editor.noteInput',
  insertRest: 'editor.insertRest',
  quantizeGrid: 'editor.quantizeGrid',
  quantize: 'editor.quantize',
  moreActions: 'editor.moreActions',
};

describe('EditorToolbar (web)', () => {
  it("sets the controls out in music_types' TOOLBAR_CONTROLS order", () => {
    setup();
    const toolbar = screen.getByRole('toolbar', { name: 'editor.toolbar' });
    const sequence = TOOLBAR_CONTROLS.slice(
      0,
      TOOLBAR_CONTROLS.indexOf('moreActions') + 1
    ).flatMap(control => (NAME_OF[control] ? [NAME_OF[control]] : []));
    expect(sequence).toHaveLength(24);
    const drawn = Array.from(
      toolbar.querySelectorAll('button[aria-label]')
    ).map(node => node.getAttribute('aria-label'));
    expect(drawn.filter(name => sequence.includes(name ?? ''))).toEqual(
      sequence
    );
  });

  it('shows the armed note value on the duration trigger, readable by a test', () => {
    const { store } = setup();
    const trigger = screen.getByLabelText('editor.noteDuration');
    const glyph = within(trigger).getByTestId('duration-glyph');
    expect(glyph).toHaveAttribute(
      'data-duration',
      String(store.getState().snapGrid).replace(/-(dotted|triplet)$/, '')
    );
    expect(glyph.querySelector('svg')).not.toBeNull();
  });

  it('reports the toggles as pressed or not, and the actions as neither', () => {
    setup({ layoutMode: 'continuous' });
    expect(screen.getByLabelText('editor.continuousLayout')).toHaveAttribute(
      'aria-pressed',
      'true'
    );
    expect(screen.getByLabelText('editor.pageLayout')).toHaveAttribute(
      'aria-pressed',
      'false'
    );
    expect(screen.getByLabelText('editor.dotted')).toHaveAttribute(
      'aria-pressed',
      'false'
    );
    expect(screen.getByLabelText('editor.noteInput')).toHaveAttribute(
      'aria-pressed',
      'false'
    );
    for (const action of ['editor.slur', 'editor.insertNote', 'editor.zoomIn'])
      expect(screen.getByLabelText(action)).not.toHaveAttribute('aria-pressed');
  });

  it('switches note input on the store, and the layout through its handler', () => {
    const { store, onLayoutModeChange } = setup();
    fireEvent.click(screen.getByLabelText('editor.noteInput'));
    expect(store.getState().noteInput).toBe(true);
    expect(screen.getByLabelText('editor.noteInput')).toHaveAttribute(
      'aria-pressed',
      'true'
    );
    fireEvent.click(screen.getByLabelText('editor.continuousLayout'));
    expect(onLayoutModeChange).toHaveBeenCalledWith('continuous');
  });

  it('zooms through the store and shows the zoom as a percentage', () => {
    const { store } = setup();
    const before = store.getState().zoom;
    expect(screen.getByLabelText('editor.currentZoom')).toHaveTextContent(
      `${Math.round(before * 100)}%`
    );
    fireEvent.click(screen.getByRole('button', { name: 'editor.zoomIn' }));
    expect(store.getState().zoom).toBeGreaterThan(before);
  });

  it('switches track info and the pitch display on the store itself', () => {
    const { store } = setup();
    fireEvent.click(
      screen.getByRole('button', { name: 'editor.trackInfoIcon' })
    );
    expect(store.getState().trackInfo).toBe('icon');
    expect(
      screen.getByRole('button', { name: 'editor.trackInfoFull' })
    ).toHaveAttribute('aria-pressed', 'true');

    const before = store.getState().pitchDisplay;
    const group = screen.getByRole('group', { name: 'settings.pitchDisplay' });
    fireEvent.click(within(group).getByRole('button'));
    expect(store.getState().pitchDisplay).not.toBe(before);
  });

  it('disables the content controls with no score', () => {
    setup({}, makeStore(false));
    expect(
      screen.getByRole('button', { name: 'editor.insertNote' })
    ).toBeDisabled();
    expect(
      screen.getByRole('button', { name: 'editor.quantize' })
    ).toBeDisabled();
    expect(screen.getByLabelText('editor.accidental')).toBeDisabled();
  });

  it('offers no inspector toggle without a handler, and keeps it outside the scroller', () => {
    const without = setup();
    expect(
      screen.queryByRole('button', { name: 'editor.toggleInspector' })
    ).toBeNull();
    without.view.unmount();

    const onToggleInspector = vi.fn();
    setup({ onToggleInspector, inspectorOpen: true });
    const toggle = screen.getByRole('button', {
      name: 'editor.toggleInspector',
    });
    expect(screen.getByRole('toolbar').contains(toggle)).toBe(false);
    // The web says which way it goes in its tooltip, not as a pressed state.
    expect(toggle).not.toHaveAttribute('aria-pressed');
    fireEvent.click(toggle);
    expect(onToggleInspector).toHaveBeenCalledTimes(1);
  });

  it('offers line drawing and voice recording only to a host that passes them', () => {
    type VoiceOpts = Parameters<
      NonNullable<ComponentProps<typeof EditorToolbar>['renderVoiceRecord']>
    >[0];
    const renderVoiceRecord = vi.fn((_opts: VoiceOpts) => (
      <button type='button'>mic</button>
    ));
    const without = setup({ renderVoiceRecord });
    expect(screen.queryByLabelText('editor.lineDrawing')).toBeNull();
    // The web offers recording with line drawing, not on its own.
    expect(renderVoiceRecord).not.toHaveBeenCalled();
    without.view.unmount();

    const onLineDrawingChange = vi.fn();
    const { store } = setup({
      renderVoiceRecord,
      onLineDrawingChange,
      lineDrawing: false,
    });
    const tracks = screen.getByRole('group', { name: 'editor.tracks' });
    expect(within(tracks).getByText('mic')).toBeInTheDocument();
    const opts =
      renderVoiceRecord.mock.calls[renderVoiceRecord.mock.calls.length - 1]![0];
    expect(opts.store).toBe(store);
    expect(opts.className).toContain('aria-pressed:bg-primary');
    expect(opts.iconClassName).toBe('size-[18px] shrink-0');
    opts.onStart();
    expect(onLineDrawingChange).toHaveBeenLastCalledWith(false);

    store.getState().setNoteInput(true);
    const line = within(tracks).getByLabelText('editor.lineDrawing');
    expect(line).toHaveAttribute('aria-pressed', 'false');
    fireEvent.click(line);
    expect(onLineDrawingChange).toHaveBeenLastCalledWith(true);
    // Line drawing and note input are two answers to what a press does.
    expect(store.getState().noteInput).toBe(false);
  });

  it('draws no sheet of its own: the web host owns the dialogs', () => {
    setup();
    expect(screen.queryByRole('dialog')).toBeNull();
  });
});
