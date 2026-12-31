/**
 * The spinner that takes a glyph's place in a button while its work runs: in
 * the glyph's ink and box, silent (the control around it says it is busy).
 *
 * The contract's `Spinner` with `tone='ink'`: the web's ring is
 * `currentColor`, React Native's activity indicator takes `color`.
 */
import { Spinner } from '@sudobility/ui/components';
import { IS_WEB } from './bar';

export interface InkSpinnerProps {
  /** The ink, as a colour value (`useInk()`); the web's ring is `currentColor`. */
  color: string;
}

/**
 * The glyph's own box, so a spinning button keeps the bar's rhythm: 16 CSS
 * pixels on the web, 18 points on React Native.
 */
const SIZE = IS_WEB ? 16 : 18;

export function InkSpinner({ color }: InkSpinnerProps) {
  return (
    <Spinner
      tone='ink'
      color={color}
      pixelSize={SIZE}
      aria-hidden
      testID='button-spinner'
      {...(IS_WEB ? { className: 'inline-block shrink-0' } : {})}
    />
  );
}
