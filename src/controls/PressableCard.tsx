/**
 * A row in a list that is pressed to choose it (a project, a template, a
 * format to import), and says so under the pointer.
 *
 * A plain pressable with one background is right on a phone: a finger covers
 * what it touches, and the press is felt. On a desktop the pointer hovers
 * before it clicks, and a row that does not change under it reads as a label
 * rather than a control; a click that changes nothing on the way down reads
 * as a click that missed, which is what it looked like while a project took
 * a moment to open.
 *
 * Hover and press are held as state (the contract's `Pressable` reports
 * them), so the classes stay the theme's and the frame of a footered card can
 * tint with the part that is pressed. Hover is never reported where there is
 * no pointer, so a phone sees the pressed state alone.
 */
import { useState, type ReactNode } from 'react';
import { Box, Pressable, cn } from '@sudobility/ui/components';
import { useInk } from '../theme/ink';
import { IS_WEB } from './bar';
import { InkSpinner } from './InkSpinner';
import { MIN_TOUCH_TARGET } from './touch-target';

export type PressableCardProps = {
  /** The row's accessible name: what is being chosen. */
  label: string;
  onClick: () => void;
  children: ReactNode;
  /**
   * What can be done *to* the thing, under what choosing it does: a project's
   * Duplicate and Delete. Inside the card's frame and outside its pressable
   * part: a button inside a button is one a screen reader cannot reach, and
   * a press on Delete must not also open the project.
   */
  footer?: ReactNode;
  /**
   * What choosing the card started is under way: a spinner is drawn at the
   * card's trailing edge and the card refuses a second press (the assistive
   * activation with it) until it is done.
   */
  loading?: boolean;
  /** The card is drawn but refuses: another card's work is under way. */
  disabled?: boolean;
  /**
   * What the card is, to a screen reader. A card that opens something *in* the
   * app is a `'button'` (the default); one whose every press *leaves* the app
   * (an outbound link) is a `'link'`, so it is announced as a link and offers
   * the link gesture set.
   */
  role?: 'button' | 'link';
  /** Spoken after the label: where choosing it leads. */
  hint?: string;
  /**
   * Stretch to the height the card is given rather than to its content, so a
   * tile sharing a row with a taller one matches it instead of drawing short.
   * Honoured only without a `footer` (a footered card frames its own height)
   * and off by default, since a card in a vertical list wants its content's
   * height, not its container's.
   */
  fill?: boolean;
};

export function PressableCard({
  label,
  onClick,
  children,
  footer,
  loading = false,
  disabled = false,
  role = 'button',
  hint,
  fill = false,
}: PressableCardProps) {
  const [hovered, setHovered] = useState(false);
  const [pressed, setPressed] = useState(false);
  const ink = useInk();
  const inert = disabled || loading;
  const surface = (
    <Pressable
      {...(role === 'link' ? { role } : {})}
      aria-label={label}
      // React Native's accessibility hint. The web's is the caller's tooltip.
      {...(hint && !IS_WEB ? { 'aria-description': hint } : {})}
      disabled={inert}
      // The web says it only while busy; React Native states it either way.
      {...(IS_WEB
        ? loading
          ? { 'aria-busy': true }
          : {}
        : { 'aria-busy': loading })}
      onClick={() => onClick()}
      onHoverChange={over => {
        setHovered(over);
        // A press dragged off the row never gets its release on every
        // platform, and a row left looking held down is worse than one that
        // let go a moment early.
        if (!over) setPressed(false);
      }}
      onPointerDown={() => setPressed(true)}
      onPointerUp={() => setPressed(false)}
      onPointerCancel={() => setPressed(false)}
      // Its own stated opacity: a card that is drawn but refuses is dimmed,
      // one that is waiting is not.
      dimDisabled={false}
      dynamicStyle={{
        opacity: disabled && !loading ? 0.5 : 1,
        ...(IS_WEB ? {} : { minHeight: MIN_TOUCH_TARGET }),
      }}
      className={cn(
        footer
          ? 'flex flex-col p-3 text-left'
          : 'flex flex-col rounded-lg border p-3 text-left',
        fill && !footer && 'flex-1',
        pressed
          ? 'border-primary bg-primary/20'
          : hovered
            ? 'border-primary bg-primary/10'
            : footer
              ? 'bg-card'
              : 'border-border bg-card'
      )}
    >
      {loading ? (
        <Box className='flex flex-row items-center gap-3'>
          <Box className='flex-1'>{children}</Box>
          <InkSpinner color={ink.foreground} />
        </Box>
      ) : (
        children
      )}
    </Pressable>
  );
  if (!footer) return surface;
  return (
    // The frame is the card's, so the part that opens and the actions under
    // it read as one thing; the hover tint stays on the part that is pressed.
    // As tall as what it holds, and no `flex-1`: in a grid's row, whose
    // height comes from its tiles, that is a height of nothing, and every
    // row but the last drew as a line.
    <Box
      className={cn(
        'bg-card flex flex-col overflow-hidden rounded-lg border',
        pressed || hovered ? 'border-primary' : 'border-border'
      )}
    >
      {surface}
      <Box className='border-border flex flex-row items-center justify-end gap-1 border-t px-1'>
        {footer}
      </Box>
    </Box>
  );
}
