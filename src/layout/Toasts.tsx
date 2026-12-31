/**
 * Toast/snackbar queue (spec §6: "toast notifications"): where the
 * libraries' messages reach the reader. Shows one toast at a time (the
 * oldest first); each one auto-dismisses after a delay (errors linger
 * longer, so a failure message isn't missed) or can be dismissed
 * immediately. A toast with an `action` (spec §28: "retry actions where
 * appropriate") shows a button that runs it and then dismisses.
 *
 * Not the host's `notify`: that takes a title and a message and nothing
 * else, and a toast here carries an action (Retry, Undo) and waits its turn
 * behind the one on screen.
 *
 * **Two sources, one renderer.** The web app has one store for the app and
 * its toasts are a list in it (`store`: `ui-slice.toasts`). A host with a
 * store per document (the React Native apps) hands every store one sink
 * beside them and passes that as `queue`, so a failure raised by a document
 * that is not in front still shows.
 *
 * The two buttons are plain `Pressable`s, and the reason is the ink. Each
 * severity is a pair of design tokens: a surface and the foreground the
 * theme declares for it (`bg-warning text-warning-foreground`). Every
 * library `Button` variant states a colour of its own, and no one variant is
 * legible on all four surfaces. The pair is stated on each text, since on
 * React Native a text does not inherit its container's colour.
 *
 * The pairs used to be palette classes with `text-white` on each. That is
 * wrong in the dark theme, where the tokens get lighter and their declared
 * foreground is black.
 */
import { useEffect, useSyncExternalStore } from 'react';
import { Box, Pressable, Text } from '@sudobility/ui/components';
import { useAppStore } from '@sudobility/music_lib';
import type { EditorStoreApi } from '@sudobility/music_lib';
import type { Toast } from '@sudobility/music_types';
import { IS_WEB } from '../controls';
import { useT } from '../host';

/** A toast queue beside the stores: what a host with a store per document renders from. */
export type ToastSource = {
  /** The toasts waiting, oldest first. A stable reference between changes. */
  readonly toasts: readonly Toast[];
  subscribe(listener: () => void): () => void;
  dismiss(id: string): void;
};

export type ToastsProps = {
  /** Defaults to the app-wide singleton (`useAppStore`); tests inject an isolated store via `createAppStore()`. Not read when `queue` is given. */
  store?: EditorStoreApi;
  /** A queue beside the stores, rendered instead of `store`'s list. */
  queue?: ToastSource;
  /**
   * What to keep clear of at the screen's edges, in points, added to the
   * toast's own margin (React Native: the safe area's insets on the edges
   * the app clears). The web's margin is fixed.
   */
  insets?: { bottom?: number; left?: number; right?: number };
};

/** How long each severity stays up. A failure lingers so it is not missed. */
export const TOAST_AUTO_HIDE_MS: Record<string, number> = {
  error: 8000,
  warning: 6000,
  success: 4000,
  info: 4000,
};

/*
  Complete class literals per severity: Tailwind extracts classes by scanning
  text, so a class assembled from parts is never generated. An info toast is
  the inverse of the page on the web and the brand surface on React Native,
  as each app has always drawn it.
*/
const SURFACE_CLASS: Record<string, string> = {
  error:
    'bg-destructive text-destructive-foreground flex flex-row items-center gap-3 rounded-md px-4 py-3 shadow-lg',
  warning:
    'bg-warning text-warning-foreground flex flex-row items-center gap-3 rounded-md px-4 py-3 shadow-lg',
  success:
    'bg-success text-success-foreground flex flex-row items-center gap-3 rounded-md px-4 py-3 shadow-lg',
  info: IS_WEB
    ? 'bg-foreground text-background flex flex-row items-center gap-3 rounded-md px-4 py-3 shadow-lg'
    : 'bg-primary flex flex-row items-center gap-3 rounded-md px-4 py-3',
};
const MESSAGE_CLASS: Record<string, string> = {
  error: IS_WEB
    ? 'text-destructive-foreground flex-1 text-sm'
    : 'text-destructive-foreground flex-shrink text-sm',
  warning: IS_WEB
    ? 'text-warning-foreground flex-1 text-sm'
    : 'text-warning-foreground flex-shrink text-sm',
  success: IS_WEB
    ? 'text-success-foreground flex-1 text-sm'
    : 'text-success-foreground flex-shrink text-sm',
  info: IS_WEB
    ? 'text-background flex-1 text-sm'
    : 'text-primary-foreground flex-shrink text-sm',
};
const ACTION_CLASS: Record<string, string> = {
  error: IS_WEB
    ? 'text-destructive-foreground text-sm font-medium underline-offset-2 hover:underline'
    : 'text-destructive-foreground text-sm font-semibold',
  warning: IS_WEB
    ? 'text-warning-foreground text-sm font-medium underline-offset-2 hover:underline'
    : 'text-warning-foreground text-sm font-semibold',
  success: IS_WEB
    ? 'text-success-foreground text-sm font-medium underline-offset-2 hover:underline'
    : 'text-success-foreground text-sm font-semibold',
  info: IS_WEB
    ? 'text-background text-sm font-medium underline-offset-2 hover:underline'
    : 'text-primary-foreground text-sm font-semibold',
};
const CLOSE_CLASS: Record<string, string> = {
  error: 'text-destructive-foreground text-lg leading-none',
  warning: 'text-warning-foreground text-lg leading-none',
  success: 'text-success-foreground text-lg leading-none',
  info: IS_WEB
    ? 'text-background text-lg leading-none'
    : 'text-primary-foreground text-lg leading-none',
};

/** The toast's distance from the screen's edges: `bottom-4`, `left-4`, `right-4`. */
const TOAST_MARGIN = 16;

const NO_TOASTS: readonly Toast[] = [];
const NO_QUEUE: ToastSource = {
  toasts: NO_TOASTS,
  subscribe: () => () => undefined,
  dismiss: () => undefined,
};

export function Toasts({ store = useAppStore, queue, insets }: ToastsProps) {
  const t = useT();
  const stored = store(s => s.toasts);
  const source = queue ?? NO_QUEUE;
  const queued = useSyncExternalStore(
    listener => source.subscribe(listener),
    () => source.toasts,
    () => source.toasts
  );
  const toasts = queue ? queued : stored;
  const current = toasts[0] ?? null;
  const currentId = current?.id;
  const currentSeverity = current?.severity;

  useEffect(() => {
    if (currentId === undefined) return;
    const dismissCurrent = (): void => {
      if (queue) queue.dismiss(currentId);
      else store.getState().dismissToast(currentId);
    };
    const timer = setTimeout(
      dismissCurrent,
      TOAST_AUTO_HIDE_MS[currentSeverity ?? 'info'] ?? 4000
    );
    return () => clearTimeout(timer);
  }, [currentId, currentSeverity, queue, store]);

  if (!current) return null;

  const dismiss = (): void => {
    if (queue) queue.dismiss(current.id);
    else store.getState().dismissToast(current.id);
  };
  const severity =
    current.severity in SURFACE_CLASS ? current.severity : 'info';
  const assertive =
    current.severity === 'error' || current.severity === 'warning';

  const toast = (
    <Box
      role={assertive ? 'alert' : 'status'}
      {...(IS_WEB ? {} : { 'aria-live': assertive ? 'assertive' : 'polite' })}
      className={SURFACE_CLASS[severity]}
    >
      <Text as='span' className={MESSAGE_CLASS[severity]}>
        {current.message}
      </Text>
      {/* Plain pressables in the severity's foreground: every library
          Button variant paints its own text colour, which is the wrong one on
          a destructive, warning or success background. */}
      {current.action ? (
        <Pressable
          className={IS_WEB ? 'shrink-0 rounded px-2 py-1' : 'shrink-0'}
          onClick={() => {
            current.action?.onClick();
            dismiss();
          }}
        >
          <Text as='span' className={ACTION_CLASS[severity]}>
            {current.action.label}
          </Text>
        </Pressable>
      ) : null}
      <Pressable
        aria-label={t('common.close')}
        className={
          IS_WEB ? 'shrink-0 rounded p-1 hover:opacity-80' : 'shrink-0'
        }
        onClick={dismiss}
      >
        <Text as='span' className={CLOSE_CLASS[severity]}>
          ×
        </Text>
      </Pressable>
    </Box>
  );

  if (IS_WEB)
    return <Box className='fixed bottom-4 left-4 z-50 max-w-sm'>{toast}</Box>;
  return (
    // Laid over the screen from its bottom edge, as wide as the toast needs;
    // a press beside the toast goes to what is under it.
    <Box
      className='pointer-events-box-none absolute flex flex-col items-start'
      dynamicStyle={{
        bottom: TOAST_MARGIN + (insets?.bottom ?? 0),
        left: TOAST_MARGIN + (insets?.left ?? 0),
        right: TOAST_MARGIN + (insets?.right ?? 0),
      }}
    >
      {toast}
    </Box>
  );
}
