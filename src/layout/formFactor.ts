/**
 * The device's size class, asked of the host (`setMusicServices({
 * useFormFactor })`: the design system's hook on React Native). Without one
 * (the web) the surface is a `desktop`.
 */
import { musicServices, type FormFactor } from '../services';

export type { FormFactor } from '../services';

export function useFormFactor(): FormFactor {
  // The host registers the hook once, before the first render, so the hook
  // order never changes.
  const useHostFormFactor = musicServices().useFormFactor;
  return useHostFormFactor ? useHostFormFactor() : 'desktop';
}
