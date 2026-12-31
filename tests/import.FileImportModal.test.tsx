/**
 * The file-import modal as the web draws it, with the web host's chooser (a
 * real `<input type="file">`, `tests/web-file-chooser.tsx`), and the same
 * flow over `pickFile` where no host chooser is registered (React Native).
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ComponentProps } from 'react';
import { setFileServices } from '@sudobility/ui/components';
import type { PickedFile } from '@sudobility/ui/components';
import { FileImportModal, setFileChooser } from '../src/import';
import { renderWithHost } from './render';
import { WebFileChooser } from './web-file-chooser';

type Props = ComponentProps<typeof FileImportModal>;

function baseProps(): Props {
  return {
    open: true,
    title: 'Import audio',
    accept: '.wav,.mp3',
    fileKind: 'audio file',
    onFile: vi.fn(),
    canImport: false,
    onImport: vi.fn(),
    onClose: vi.fn(),
  };
}

function renderModal(overrides: Partial<Props> = {}) {
  const props = { ...baseProps(), ...overrides };
  renderWithHost(<FileImportModal {...props} />);
  return props;
}

describe('FileImportModal (web host chooser)', () => {
  beforeEach(() => setFileChooser(WebFileChooser));
  afterEach(() => {
    setFileChooser(null);
    vi.restoreAllMocks();
  });

  it('opens the OS picker itself, with no explaining screen first', () => {
    const click = vi.spyOn(HTMLInputElement.prototype, 'click');
    renderModal();
    expect(click).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('does not re-open the picker on a re-render that leaves `open` unchanged', () => {
    const click = vi.spyOn(HTMLInputElement.prototype, 'click');
    const props = baseProps();
    const { rerender } = renderWithHost(<FileImportModal {...props} />);
    expect(click).toHaveBeenCalledTimes(1);
    rerender(<FileImportModal {...props} busy />);
    expect(click).toHaveBeenCalledTimes(1);
  });

  it('closes the whole flow when the OS picker is cancelled before anything is chosen', () => {
    const onClose = vi.fn();
    renderModal({ onClose });
    const input = screen.getByLabelText('audio file input');
    input.dispatchEvent(new Event('cancel', { bubbles: true }));
    expect(onClose).toHaveBeenCalled();
  });

  it('does not close on a cancelled re-pick once a file is already chosen', () => {
    const onClose = vi.fn();
    renderModal({ onClose, fileName: 'take-3.mp3' });
    const input = screen.getByLabelText('audio file input');
    input.dispatchEvent(new Event('cancel', { bubbles: true }));
    expect(onClose).not.toHaveBeenCalled();
  });

  it('stays off screen with nothing chosen, nothing busy and nothing wrong', () => {
    renderModal();
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('names the dialog after the import, and the picker after the file, once there is something to show', () => {
    renderModal({ busy: true });
    expect(
      screen.getByRole('dialog', { name: 'Import audio' })
    ).toBeInTheDocument();
    expect(screen.getByLabelText('Choose audio file')).toBeInTheDocument();
    expect(screen.getByLabelText('audio file input')).toHaveAttribute(
      'accept',
      '.wav,.mp3'
    );
  });

  it('shows the chosen file instead of the prompt, and a press on it picks again', async () => {
    const click = vi.spyOn(HTMLInputElement.prototype, 'click');
    renderModal({ fileName: 'take-3.mp3' });
    const chooser = screen.getByLabelText('Choose audio file');
    expect(chooser).toHaveTextContent('take-3.mp3');
    expect(click).toHaveBeenCalledTimes(1);
    await userEvent.click(chooser);
    expect(click).toHaveBeenCalledTimes(2);
  });

  it('says it is working while the file is being read', () => {
    renderModal({ busy: true, busyLabel: 'Listening to the recording…' });
    expect(screen.getByRole('status')).toHaveTextContent(
      'Listening to the recording…'
    );
    expect(screen.getByLabelText('Choose audio file')).toBeDisabled();
  });

  it('shows only a spinner when there is no progress to report', () => {
    renderModal({ busy: true });
    expect(screen.getByRole('status')).toBeInTheDocument();
    expect(screen.queryByRole('progressbar')).toBeNull();
  });

  it('shows a determinate bar once a real fraction is passed', () => {
    renderModal({
      busy: true,
      busyLabel: 'Listening to the recording…',
      progress: 0.42,
    });
    const bar = screen.getByRole('progressbar', {
      name: 'Listening to the recording…',
    });
    expect(bar).toHaveAttribute('aria-valuenow', '42');
    expect(bar).toHaveAttribute('aria-valuemin', '0');
    expect(bar).toHaveAttribute('aria-valuemax', '100');
    expect(screen.getByText('42%')).toBeInTheDocument();
  });

  it('clamps a fraction outside 0..1 rather than overflowing the track', () => {
    renderModal({ busy: true, progress: 1.4 });
    const fill = screen.getByRole('progressbar')
      .firstElementChild as HTMLElement;
    expect(fill.style.width).toBe('100%');
  });

  it('hides the bar again when the work is done, but stays open on the file already chosen', () => {
    renderModal({ busy: false, progress: 0.5, fileName: 'take-3.mp3' });
    expect(screen.queryByRole('progressbar')).toBeNull();
    expect(screen.getByRole('dialog')).toBeInTheDocument();
  });

  it('cannot be committed while busy, even once there is something to import', () => {
    renderModal({ busy: true, canImport: true });
    expect(screen.getByRole('button', { name: 'Import' })).toBeDisabled();
  });

  it('reports a file it could not read, in the dialog rather than only as a toast', () => {
    renderModal({ error: 'That file could not be read as audio.' });
    expect(screen.getByRole('alert')).toHaveTextContent(
      'That file could not be read as audio.'
    );
  });

  it('hands the picked file up, and clears the input so the same file can be retried', async () => {
    const props = renderModal();
    const input = screen.getByLabelText('audio file input') as HTMLInputElement;
    const file = new File(['id3'], 'take-3.mp3', { type: 'audio/mpeg' });

    await userEvent.upload(input, file);

    expect(props.onFile).toHaveBeenCalledTimes(1);
    const picked = (props.onFile as ReturnType<typeof vi.fn>).mock
      .calls[0]![0] as PickedFile & { file: File };
    // The browser's own file rides along for a host that uploads it.
    expect(picked.file).toBe(file);
    expect(picked.name).toBe('take-3.mp3');
    expect(await picked.text()).toBe('id3');
    expect(input.value).toBe('');
  });

  it('offers Cancel beside Import, and does not name the close button the same thing', async () => {
    const props = renderModal({ fileName: 'take-3.mp3' });
    expect(screen.getByRole('button', { name: 'Cancel' })).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: 'Close dialog' })
    ).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(props.onClose).toHaveBeenCalled();
  });
});

describe('FileImportModal (no host chooser: `pickFile`)', () => {
  const picked = (name: string): PickedFile => ({
    name,
    mime: 'audio/midi',
    size: 3,
    bytes: async () => new Uint8Array([1, 2, 3]),
    text: async () => 'abc',
  });

  afterEach(() => setFileServices({ pickFile: undefined }));

  it('asks the registered picker on opening, with the accept list, and hands the file up', async () => {
    const pickFile = vi.fn(async () => [picked('tune.mid')]);
    setFileServices({ pickFile });
    const props = renderModal();
    expect(pickFile).toHaveBeenCalledTimes(1);
    expect(pickFile).toHaveBeenCalledWith({ accept: '.wav,.mp3' });
    await waitFor(() => expect(props.onFile).toHaveBeenCalledTimes(1));
    expect(
      (props.onFile as ReturnType<typeof vi.fn>).mock.calls[0]![0]
    ).toMatchObject({ name: 'tune.mid' });
    expect(props.onClose).not.toHaveBeenCalled();
  });

  it('closes the flow when the picker is dismissed with nothing chosen', async () => {
    setFileServices({ pickFile: async () => [] });
    const props = renderModal();
    await waitFor(() => expect(props.onClose).toHaveBeenCalledTimes(1));
    expect(props.onFile).not.toHaveBeenCalled();
  });

  it('leaves the dialog up when a re-pick is dismissed', async () => {
    const pickFile = vi.fn(async (): Promise<PickedFile[]> => []);
    setFileServices({ pickFile });
    const props = renderModal({ fileName: 'tune.mid' });
    await act(async () => {});
    await userEvent.click(screen.getByLabelText('Choose audio file'));
    expect(pickFile).toHaveBeenCalledTimes(2);
    expect(props.onClose).not.toHaveBeenCalled();
  });

  it('says why and closes when the picker fails before anything is on screen', async () => {
    const failure = new Error('no picker');
    setFileServices({
      pickFile: async () => {
        throw failure;
      },
    });
    const onPickError = vi.fn();
    const props = renderModal({ onPickError });
    await waitFor(() => expect(onPickError).toHaveBeenCalledWith(failure));
    expect(props.onClose).toHaveBeenCalledTimes(1);
  });
});
