/**
 * `barsCompact` for the running platform: the device's form factor and the
 * bar's own measured width. Never compact on the web, whose bars are one
 * scrolled row at any width.
 */
import { UI_PLATFORM } from '@sudobility/ui';
import { useFormFactor } from '../layout/formFactor';
import { barsCompact } from './compact-bars';

export function useBarsCompact(width: number): boolean {
  const formFactor = useFormFactor();
  return UI_PLATFORM !== 'web' && barsCompact(formFactor, width);
}
