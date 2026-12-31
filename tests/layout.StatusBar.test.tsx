/** The status strip, as the web draws it. */
import { describe, expect, it } from 'vitest';
import { screen } from '@testing-library/react';
import { createStore } from 'zustand/vanilla';
import { emptySelection } from '@sudobility/music_types';
import type { LibraryCopy } from '@sudobility/music_types';
import { StatusBar } from '../src/layout';
import type { StatusBarState } from '../src/layout';
import { KEY_TEXTS, renderWithHost } from './render';

const libraryCopy = {
  selection: () => ({
    notes: (n: number) => `${n} notes`,
    measures: (n: number) => `${n} bars`,
    tracks: (n: number) => `${n} tracks`,
    none: 'Nothing selected',
    regenerated: (s: string) => `${s} (regenerated)`,
  }),
} as unknown as LibraryCopy;

function makeStore(issues: { severity: string }[] = []) {
  return createStore<StatusBarState>(() => ({
    selection: emptySelection(),
    selectionRegenerated: false,
    validationIssues: issues,
  }));
}

describe('StatusBar', () => {
  it('is a named status region saying what is selected', () => {
    renderWithHost(
      <StatusBar
        document={{ store: makeStore() }}
        libraryCopy={libraryCopy}
        issues={null}
      />,
      { texts: KEY_TEXTS }
    );
    const bar = screen.getByRole('status', { name: 'editor.statusBar' });
    expect(bar).toHaveTextContent('Nothing selected');
  });

  it("shows the host's own issues control in place of the line", () => {
    renderWithHost(
      <StatusBar
        document={{ store: makeStore([{ severity: 'error' }]) }}
        libraryCopy={libraryCopy}
        issues={<button type='button'>Issues popover</button>}
      />,
      { texts: KEY_TEXTS }
    );
    expect(
      screen.getByRole('button', { name: 'Issues popover' })
    ).toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: 'editor.validationIssues' })
    ).toBeNull();
  });

  it('says nothing about issues while the score is clean', () => {
    renderWithHost(
      <StatusBar document={{ store: makeStore() }} libraryCopy={libraryCopy} />,
      { texts: KEY_TEXTS }
    );
    expect(
      screen.queryByRole('button', { name: 'editor.validationIssues' })
    ).toBeNull();
  });

  it('counts the issues on a control that opens their sheet', () => {
    renderWithHost(
      <StatusBar
        document={{
          store: makeStore([{ severity: 'error' }, { severity: 'warning' }]),
        }}
        libraryCopy={libraryCopy}
      />,
      { texts: KEY_TEXTS }
    );
    expect(
      screen.getByRole('button', { name: 'editor.validationIssues' })
    ).toHaveTextContent('editor.issues');
  });
});
