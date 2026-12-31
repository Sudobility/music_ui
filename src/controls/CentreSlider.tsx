/**
 * A slider for a position either side of a centre (pan), not an amount.
 *
 * The contract `PositionSlider` on both platforms. React Native's is the
 * platform's own slider, whose thumb already says "position" (its Windows
 * fallback also fills from the centre), used as it is.
 *
 * The web's is a native range input over a bare groove, which keeps every
 * keyboard and accessibility behaviour the browser implements (role
 * `slider`, the value attributes, arrows, Home/End). Pan is drawn on top of
 * that: a darker, square-ended bed, a centre detent, a fill that grows *out
 * of the middle*, and a rectangular knob. The bed, the detent and the fill
 * are painted here, under the slider; the slider's own groove is hidden and
 * its thumb reshaped from the slider's root (`[&>div]`, `[&_input…]`), since
 * `PositionSlider` has no prop for either.
 */
import type { ComponentType } from 'react';
import { Box, PositionSlider, cn } from '@sudobility/ui/components';
import { IS_WEB } from './bar';

export interface CentreSliderProps {
  /** The accessible name: what property of what this controls. */
  label: string;
  value: number;
  /** Default -1. */
  min?: number;
  /** Default 1. */
  max?: number;
  /** Quantum. Left out, React Native's slider is continuous and the web's 0.01. */
  step?: number;
  disabled?: boolean;
  onChange: (value: number) => void;
  /** Fired once on release, for a caller that commits rather than tracks. */
  onSlidingComplete?: (value: number) => void;
  className?: string;
}

/** Square-cornered: a channel with a position in it, not an amount filled up. */
const TRACK = 'absolute inset-x-0 top-1/2 h-1.5 -translate-y-1/2';
/** A darker bed than a level's groove: the two rows sit one above the other. */
const GROOVE = 'bg-muted-foreground/45';

/**
 * On the slider's root: its own groove gone, and its thumb a tall, narrow
 * rectangle rather than a dot (a slotted knob, not a bead).
 */
const KNOB =
  'w-full [&>div]:hidden [&_input::-webkit-slider-thumb]:h-4 [&_input::-webkit-slider-thumb]:w-2 [&_input::-webkit-slider-thumb]:rounded-none [&_input::-moz-range-thumb]:h-4 [&_input::-moz-range-thumb]:w-2 [&_input::-moz-range-thumb]:rounded-none';
const KNOB_DISABLED =
  'w-full [&>div]:hidden [&_input]:cursor-not-allowed [&_input::-webkit-slider-thumb]:h-4 [&_input::-webkit-slider-thumb]:w-2 [&_input::-webkit-slider-thumb]:rounded-none [&_input::-moz-range-thumb]:h-4 [&_input::-moz-range-thumb]:w-2 [&_input::-moz-range-thumb]:rounded-none';

export const CentreSlider: ComponentType<CentreSliderProps> = ({
  label,
  value,
  min = -1,
  max = 1,
  step,
  disabled,
  onChange,
  onSlidingComplete,
  className,
}) => {
  if (!IS_WEB)
    return (
      <PositionSlider
        {...(className ? { className } : {})}
        label={label}
        value={value}
        min={min}
        max={max}
        {...(step === undefined ? {} : { step })}
        {...(disabled === undefined ? {} : { disabled })}
        onChange={onChange}
        {...(onSlidingComplete ? { onSlidingComplete } : {})}
      />
    );

  const centre = (min + max) / 2;
  const half = (max - min) / 2;
  // Half-widths either side of centre, so the fill grows out of the middle.
  const offset =
    half > 0 ? Math.max(-1, Math.min(1, (value - centre) / half)) : 0;
  const width = Math.abs(offset) * 50;
  const left = offset < 0 ? 50 - width : 50;
  return (
    <Box className={cn('relative h-4 flex-1', className)}>
      <Box className={cn(TRACK, GROOVE)} aria-hidden>
        {null}
      </Box>
      {/* The centre detent, so "no pan" is findable by eye as well as by feel. */}
      <Box
        className='absolute left-1/2 top-1/2 h-2.5 w-px -translate-x-1/2 -translate-y-1/2 bg-muted-foreground/70'
        aria-hidden
      >
        {null}
      </Box>
      <Box
        className={cn(TRACK, 'right-auto bg-primary')}
        dynamicStyle={{ left: `${left}%`, width: `${width}%` }}
        aria-hidden
      >
        {null}
      </Box>
      <PositionSlider
        className={disabled ? KNOB_DISABLED : KNOB}
        label={label}
        value={value}
        min={min}
        max={max}
        step={step ?? 0.01}
        {...(disabled === undefined ? {} : { disabled })}
        onChange={onChange}
        {...(onSlidingComplete ? { onSlidingComplete } : {})}
      />
    </Box>
  );
};
