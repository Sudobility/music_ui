/**
 * The library holds no platform code: its tests are its web host. Importing
 * this file registers the browser services the way `music_app` does in its
 * `src/config/musicUiServices.tsx` (`tests/render.tsx` imports it, so every
 * test that renders with the host has them; a test of a service imports it
 * itself).
 */
import { setMusicServices } from '../src/services';
import { setKeyboardFocusInDialog } from '../src/toolbar/editorKeys';
import { WEB_MUSIC_SERVICES } from './web-services';

setMusicServices(WEB_MUSIC_SERVICES);
setKeyboardFocusInDialog(
  () => !!document.activeElement?.closest('[role="dialog"]')
);
