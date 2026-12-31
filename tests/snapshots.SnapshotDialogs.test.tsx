/**
 * The snapshot dialogs, as the web draws them (the web sides of
 * `CheckToggle` and `SnapshotTree`).
 */
import { describe, expect, it, vi } from 'vitest';
import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { LIVE_NODE_ID, snapshotTree } from '@sudobility/music_types';
import {
  CreateSnapshotDialog,
  ManagePublishedDialog,
  OpenSnapshotDialog,
} from '../src/snapshots';
import { renderWithHost } from './render';

describe('CreateSnapshotDialog', () => {
  const setup = (snapshotCount = 0) => {
    const onCreate = vi.fn();
    renderWithHost(
      <CreateSnapshotDialog
        open
        projectName='My Song'
        snapshotCount={snapshotCount}
        onCreate={onCreate}
        onClose={vi.fn()}
      />
    );
    return onCreate;
  };

  it('defaults the name to the next global version number', () => {
    setup(3);
    expect(screen.getByLabelText('Snapshot name')).toHaveValue('Version 4');
  });

  it('creates without publishing by default', async () => {
    const user = userEvent.setup();
    const onCreate = setup();
    await user.clear(screen.getByLabelText('Snapshot name'));
    await user.type(screen.getByLabelText('Snapshot name'), 'Before the coda');
    await user.click(screen.getByRole('button', { name: 'Create snapshot' }));
    expect(onCreate).toHaveBeenCalledWith(
      'Before the coda',
      undefined,
      undefined
    );
  });

  it('refuses an empty name without disabling the button', async () => {
    const user = userEvent.setup();
    const onCreate = setup();
    await user.clear(screen.getByLabelText('Snapshot name'));
    const create = screen.getByRole('button', { name: 'Create snapshot' });
    expect(create).toBeEnabled();
    await user.click(create);
    expect(onCreate).not.toHaveBeenCalled();
  });

  it('offers Publish as a checkbox, off, whose words tick it', async () => {
    const user = userEvent.setup();
    setup();
    const publish = screen.getByRole('checkbox', { name: /publish/i });
    expect(publish).not.toBeChecked();
    expect(screen.queryByLabelText('Publisher name')).toBeNull();
    await user.click(publish);
    expect(screen.getByLabelText('Publisher name')).toBeVisible();
  });

  it('will not publish until the copyright box is ticked, nor anonymously', async () => {
    const user = userEvent.setup();
    const onCreate = setup(2);
    await user.click(screen.getByRole('checkbox', { name: /publish/i }));
    await user.type(screen.getByLabelText('Publisher name'), 'A Composer');
    await user.click(screen.getByRole('button', { name: 'Create snapshot' }));
    expect(onCreate).not.toHaveBeenCalled();
    await user.click(screen.getByLabelText(/full copyright/i));
    await user.click(screen.getByRole('button', { name: 'Create snapshot' }));
    expect(onCreate).toHaveBeenCalledWith(
      'Version 3',
      'A Composer',
      'My Song Version 3'
    );
  });

  it('spins and stays open while creating', () => {
    renderWithHost(
      <CreateSnapshotDialog
        open
        creating
        projectName='My Song'
        snapshotCount={0}
        onCreate={vi.fn()}
        onClose={vi.fn()}
      />
    );
    expect(screen.getByRole('button', { name: 'Cancel' })).toBeDisabled();
  });
});

describe('OpenSnapshotDialog', () => {
  const nodes = () =>
    snapshotTree(
      [
        {
          id: 'a',
          projectId: 'p',
          parentId: null,
          name: 'Version 1',
          createdAt: '2026-01-01T00:00:00.000Z',
        },
      ],
      'a'
    );
  const setup = () => {
    const onOpen = vi.fn();
    const onSnapshotFirst = vi.fn();
    renderWithHost(
      <OpenSnapshotDialog
        open
        nodes={nodes()}
        onOpen={onOpen}
        onSnapshotFirst={onSnapshotFirst}
        onClose={vi.fn()}
      />
    );
    return { onOpen, onSnapshotFirst };
  };

  it('warns, and offers to snapshot the current work first', async () => {
    const user = userEvent.setup();
    const { onSnapshotFirst } = setup();
    expect(screen.getByText(/current work will be replaced/i)).toBeVisible();
    await user.click(
      screen.getByRole('button', { name: /snapshot current work first/i })
    );
    expect(onSnapshotFirst).toHaveBeenCalled();
  });

  it('draws the live node and an edge to it, but not as something to open', () => {
    setup();
    expect(nodes().some(node => node.id === LIVE_NODE_ID)).toBe(true);
    expect(screen.getByTestId('snapshot-node-live')).toHaveTextContent(
      'Current work'
    );
    expect(screen.queryByRole('button', { name: /Current work/ })).toBeNull();
    expect(
      screen.getByTestId('snapshot-edges').querySelectorAll('line')
    ).toHaveLength(1);
  });

  it('opens the snapshot that was picked, and nothing when none is', async () => {
    const user = userEvent.setup();
    const { onOpen } = setup();
    await user.click(screen.getByRole('button', { name: 'Open' }));
    expect(onOpen).not.toHaveBeenCalled();
    const node = screen.getByRole('button', { name: 'Version 1' });
    await user.click(node);
    expect(node).toHaveAttribute('aria-pressed', 'true');
    await user.click(screen.getByRole('button', { name: 'Open' }));
    expect(onOpen).toHaveBeenCalledWith('a');
  });
});

describe('ManagePublishedDialog', () => {
  const snapshot = {
    id: 's1',
    projectId: 'p',
    parentId: null,
    name: 'Version 1',
    createdAt: '2026-01-01T00:00:00.000Z',
    publicId: 'pub1',
    publicName: 'My Song',
  };

  it('renames only what changed, never to nothing', async () => {
    const user = userEvent.setup();
    const onRename = vi.fn().mockResolvedValue(undefined);
    const onClose = vi.fn();
    renderWithHost(
      <ManagePublishedDialog
        open
        snapshots={[snapshot] as never}
        onRename={onRename}
        onClose={onClose}
      />
    );
    const field = screen.getByLabelText('Public name for Version 1');
    expect(field).toHaveValue('My Song');
    await user.clear(field);
    await user.click(screen.getByRole('button', { name: 'Save' }));
    expect(onRename).not.toHaveBeenCalled();
    await user.type(field, 'Nocturne');
    await user.click(screen.getByRole('button', { name: 'Save' }));
    expect(onRename).toHaveBeenCalledWith('s1', 'Nocturne');
  });
});
