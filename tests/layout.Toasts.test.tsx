/** The toast queue, from a store's list (the web app) and from a queue beside the stores. */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createAppStore } from '@sudobility/music_lib';
import type { EditorStoreApi } from '@sudobility/music_lib';
import type { Toast } from '@sudobility/music_types';
import { Toasts, type ToastSource } from '../src/layout/Toasts';
import { renderWithHost } from './render';

function makeStore(): EditorStoreApi {
  return createAppStore({ context: {} });
}

function makeQueue(initial: Toast[]): ToastSource {
  let toasts: readonly Toast[] = initial;
  const listeners = new Set<() => void>();
  return {
    get toasts() {
      return toasts;
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    dismiss(id) {
      toasts = toasts.filter(toast => toast.id !== id);
      for (const listener of listeners) listener();
    },
  };
}

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('Toasts', () => {
  it('shows nothing when there are no toasts', () => {
    renderWithHost(<Toasts store={makeStore()} />);
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
  });

  it('shows the oldest queued toast', () => {
    const store = makeStore();
    store.getState().pushToast({ message: 'First', severity: 'info' });
    store.getState().pushToast({ message: 'Second', severity: 'error' });
    renderWithHost(<Toasts store={store} />);

    expect(screen.getByText('First')).toBeInTheDocument();
    expect(screen.queryByText('Second')).not.toBeInTheDocument();
    // Information is announced politely, a failure at once.
    expect(screen.getByRole('status')).toHaveTextContent('First');
  });

  it('dismissing the current toast reveals the next one in the queue', async () => {
    const store = makeStore();
    store.getState().pushToast({ message: 'First', severity: 'info' });
    store.getState().pushToast({ message: 'Second', severity: 'error' });
    renderWithHost(<Toasts store={store} />);
    const user = userEvent.setup();

    await user.click(screen.getByRole('button', { name: /close/i }));

    await waitFor(() => expect(screen.getByText('Second')).toBeInTheDocument());
    expect(screen.getByRole('alert')).toHaveTextContent('Second');
  });

  it('a toast with a retry action renders and runs it, then dismisses the toast', async () => {
    const store = makeStore();
    const onRetry = vi.fn();
    store.getState().pushToast({
      message: 'Import failed',
      severity: 'error',
      action: { label: 'Retry', onClick: onRetry },
    });
    renderWithHost(<Toasts store={store} />);
    const user = userEvent.setup();

    await user.click(screen.getByRole('button', { name: 'Retry' }));

    expect(onRetry).toHaveBeenCalledTimes(1);
    await waitFor(() =>
      expect(screen.queryByText('Import failed')).not.toBeInTheDocument()
    );
  });

  it('hides a toast by itself, a failure later than a success', () => {
    vi.useFakeTimers();
    const store = makeStore();
    store.getState().pushToast({ message: 'Saved', severity: 'success' });
    store.getState().pushToast({ message: 'Failed', severity: 'error' });
    renderWithHost(<Toasts store={store} />);

    act(() => void vi.advanceTimersByTime(3999));
    expect(screen.getByText('Saved')).toBeInTheDocument();
    act(() => void vi.advanceTimersByTime(1));
    expect(screen.getByText('Failed')).toBeInTheDocument();
    act(() => void vi.advanceTimersByTime(7999));
    expect(screen.getByText('Failed')).toBeInTheDocument();
    act(() => void vi.advanceTimersByTime(1));
    expect(screen.queryByText('Failed')).not.toBeInTheDocument();
  });

  it('renders a queue beside the stores instead of the store’s list', async () => {
    const store = makeStore();
    store.getState().pushToast({ message: 'From the store', severity: 'info' });
    const queue = makeQueue([
      { id: 'a', message: 'From the queue', severity: 'warning' },
      { id: 'b', message: 'Next', severity: 'info' },
    ]);
    renderWithHost(<Toasts store={store} queue={queue} />);

    expect(screen.getByRole('alert')).toHaveTextContent('From the queue');
    expect(screen.queryByText('From the store')).not.toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: /close/i }));
    await waitFor(() => expect(screen.getByText('Next')).toBeInTheDocument());
    expect(queue.toasts).toHaveLength(1);
  });
});
