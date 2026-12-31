/**
 * What the operating system says about appearance, asked of the host
 * (`setMusicServices({ appearance })`: media queries on the web, `Appearance`
 * on React Native). Without one: light, motion allowed.
 */
import { musicServices, type SystemColorScheme } from '../services';

export type { SystemAppearance, SystemColorScheme } from '../services';

export function getSystemColorScheme(): SystemColorScheme {
  return musicServices().appearance?.getSystemColorScheme() ?? 'light';
}

export function subscribeSystemColorScheme(onChange: () => void): () => void {
  return (
    musicServices().appearance?.subscribeSystemColorScheme(onChange) ??
    (() => undefined)
  );
}

export function prefersReducedMotion(): boolean {
  return musicServices().appearance?.prefersReducedMotion() ?? false;
}
