/**
 * Typing words under a melody (`src/dialogs/LyricEntryBar`), with the web
 * side of its field (`controls/EntryField`): keys are read and cancelled.
 */
import { describe, expect, it } from 'vitest';
import { act, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { EditingStoreApi } from '@sudobility/music_editing';
import { createAppStore } from '@sudobility/music_lib';
import { twinkleScore } from '@sudobility/music_types/test';
import { allNotes, setLyricCommand } from '@sudobility/music_types';
import type { NoteEvent } from '@sudobility/music_types';
import { LyricEntryBar } from '../src/dialogs';
import { renderWithHost } from './render';

function makeStore(): EditingStoreApi {
  const store = createAppStore({ context: {} });
  store.getState().setScore(twinkleScore());
  return store as unknown as EditingStoreApi;
}

function notesOf(store: EditingStoreApi): NoteEvent[] {
  return allNotes(store.getState().score!).sort(
    (a, b) => a.startTick - b.startTick
  );
}

function lyricsOf(store: EditingStoreApi): Array<string | undefined> {
  return notesOf(store).map(n => n.lyric?.text);
}

function open(store: EditingStoreApi, startIndex = 0, onClose = () => {}) {
  renderWithHost(
    <LyricEntryBar
      store={store}
      notes={notesOf(store)}
      startIndex={startIndex}
      onClose={onClose}
    />
  );
}

describe('LyricEntryBar', () => {
  it('is a named group with the field focused', () => {
    const store = makeStore();
    open(store);
    expect(
      screen.getByRole('group', { name: 'Lyric entry' })
    ).toBeInTheDocument();
    expect(screen.getByLabelText('Syllable')).toHaveFocus();
  });

  it('writes a word and moves to the next note on space', async () => {
    const user = userEvent.setup();
    const store = makeStore();
    open(store);
    await user.keyboard('twinkle ');
    expect(lyricsOf(store)[0]).toBe('twinkle');
    expect(screen.getByText(/Note 2 of/)).toBeInTheDocument();
  });

  it('shows and selects the word already on the note it moves to', async () => {
    const user = userEvent.setup();
    const store = makeStore();
    const notes = notesOf(store);
    act(() => {
      store
        .getState()
        .dispatchCommand(
          setLyricCommand(notes[1]!.id, { text: 'existing' }, 'Lyric')
        );
    });
    open(store);
    await user.keyboard('new ');
    const input = screen.getByLabelText('Syllable');
    expect(input).toHaveValue('existing');
    expect(input).toHaveFocus();
    expect(input).toHaveProperty('selectionStart', 0);
    expect(input).toHaveProperty('selectionEnd', 'existing'.length);
  });

  it('splits a word across notes on hyphens, deriving each join', async () => {
    const user = userEvent.setup();
    const store = makeStore();
    open(store);
    await user.keyboard('beau-ti-ful ');
    const notes = notesOf(store);
    expect(notes[0]!.lyric).toEqual({ text: 'beau', syllabic: 'begin' });
    expect(notes[1]!.lyric).toEqual({ text: 'ti', syllabic: 'middle' });
    expect(notes[2]!.lyric).toEqual({ text: 'ful', syllabic: 'end' });
  });

  it('types through a line', async () => {
    const user = userEvent.setup();
    const store = makeStore();
    open(store);
    await user.keyboard('twin-kle twin-kle little ');
    expect(lyricsOf(store).slice(0, 5)).toEqual([
      'twin',
      'kle',
      'twin',
      'kle',
      'little',
    ]);
  });

  it('steps back on Shift+Space, showing what was written', async () => {
    const user = userEvent.setup();
    const store = makeStore();
    open(store);
    await user.keyboard('one two ');
    await user.keyboard('{Shift>} {/Shift}');
    expect(screen.getByText(/Note 2 of/)).toBeInTheDocument();
    expect(screen.getByLabelText('Syllable')).toHaveValue('two');
  });

  it('commits and closes on Enter', async () => {
    const user = userEvent.setup();
    const store = makeStore();
    let closed = false;
    open(store, 0, () => {
      closed = true;
    });
    await user.keyboard('end{Enter}');
    expect(closed).toBe(true);
    expect(lyricsOf(store)[0]).toBe('end');
  });

  it('starts at the note the caret was on', async () => {
    const user = userEvent.setup();
    const store = makeStore();
    open(store, 4);
    await user.keyboard('here ');
    expect(lyricsOf(store)[4]).toBe('here');
    expect(lyricsOf(store)[0]).toBeUndefined();
  });

  it('closes on Done', async () => {
    const user = userEvent.setup();
    const store = makeStore();
    let closed = false;
    open(store, 0, () => {
      closed = true;
    });
    await user.click(screen.getByRole('button', { name: 'Done' }));
    expect(closed).toBe(true);
  });
});
