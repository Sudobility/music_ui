/**
 * Whether the app is what the reader is looking at: a poll slows down, and a
 * stream reconnects, by it. Asked of the host (`setMusicServices({
 * foreground })`: `document.hidden` on the web, `AppState` on React Native);
 * without one the app is always in front.
 *
 * Module-level rather than built per render: it is passed as a hook
 * dependency, and a fresh object each render would tear down and rebuild a
 * poll timer continuously.
 */
import type { ForegroundPort } from '@sudobility/music_client';
import { musicServices } from '../services';

export const APP_FOREGROUND: ForegroundPort = {
  isForeground: () => musicServices().foreground?.isForeground() ?? true,
  subscribe: onForeground =>
    musicServices().foreground?.subscribe(onForeground) ?? (() => undefined),
};
