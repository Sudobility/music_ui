/**
 * What the editor's bars share besides their buttons.
 */
import { UI_PLATFORM } from '@sudobility/ui';
import { Region } from './Region';

/** True in the web bundle: a pointer, hover and tooltips; no touch targets. */
export const IS_WEB = UI_PLATFORM === 'web';

/** The side of every glyph on a bar. */
export const BAR_ICON_SIZE = 18;

/**
 * A control on a web bar that carries text (a readout, a field) at the bar's
 * stated height, so a row of mixed controls is not ragged. React Native's
 * controls size themselves to the touch target instead.
 */
export const BAR_TEXT_CLASS = IS_WEB
  ? 'h-8 min-h-8 text-foreground inline-flex items-center gap-1 px-2 py-0 text-sm leading-none'
  : 'text-foreground text-sm';

/** A thin vertical rule between groups of a bar. */
export function BarDivider() {
  return (
    <Region
      aria-hidden
      className='bg-border mx-1 h-6 w-px shrink-0 self-center'
    />
  );
}
