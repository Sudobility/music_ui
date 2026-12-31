/**
 * Volume and pan, drawn as the things they are.
 *
 * A generic slider is a good general control and a poor mixer one, for two
 * reasons this fixes:
 *
 * - **Volume gave no sense of its range.** A `bg-muted` groove against the
 *   inspector's own surface is very nearly invisible, so a quiet track looked
 *   like a short bar floating in space, with nothing to say how much further
 *   it could go. Here the groove is always visible behind the fill
 *   (`LevelSlider`), and a percent readout says the same thing in words.
 * - **Pan is not a number in a range.** It is a position between left and
 *   right, and the only readings that matter are which side and how far from
 *   centre. So it is a `CentreSlider` (on the web: filled *from the middle*,
 *   the centre marked) and reads out "C" / "L40" / "R25": a bar growing from
 *   the left said "40% of maximum pan", which is not a thing.
 *
 * Each owns its whole row (label, control, readout) rather than being dropped
 * into a row the caller builds. The two sit directly above one another in the
 * panel, so any difference between them reads as a mistake, and letting each
 * caller size its own label column is exactly how they diverged: the volume
 * groove sat 14px left of the pan groove and ran 68px wider, because "Volume"
 * is a longer word than "Pan" and both rows were sizing to their own text.
 *
 * Committing is the caller's business (`onCommit`, or a draft around
 * `onChange`), because a mixer drag fires continuously and each commit would
 * otherwise be an undo entry.
 */
import { UI_PLATFORM } from '@sudobility/ui';
import {
  Box,
  Button,
  LevelSlider,
  Text,
  Tooltip,
  cn,
} from '@sudobility/ui/components';
/*
  `panReadout`, `volumeReadout` and the two clamps are music_types', with the
  other "say a stored value the way a musician says it" conversions: a display
  conversion both apps have to agree on. The clamps also decide what a
  non-number means (silence and centre, never full level).
*/
import {
  clampPan,
  clampVolume,
  panReadout,
  volumeReadout,
} from '@sudobility/music_types';
import { useT } from '../host';
import { IS_WEB, IconButton, Region } from '../controls';
import { CentreSlider } from '../controls/CentreSlider';

/**
 * The row shape both controls use, stated once so the two cannot drift. The
 * web's is the inspector's dense row; React Native's is sized for touch.
 */
const ROW_CLASS = 'flex flex-row items-center gap-2';
const ROW_LABEL_CLASS = IS_WEB
  ? 'w-12 shrink-0 text-xs text-muted-foreground'
  : 'text-muted-foreground w-16 shrink-0 text-sm';
const ROW_READOUT_CLASS = IS_WEB
  ? 'w-9 shrink-0 text-right text-[10px] tabular-nums text-muted-foreground'
  : 'text-muted-foreground w-12 shrink-0 text-right text-sm tabular-nums';

/**
 * The trailing action column.
 *
 * Only pan has anything to put in it, but both rows reserve it: otherwise the
 * pan groove would be a button's width shorter than the volume groove directly
 * above it, which is the misalignment this row shape exists to prevent. 20px
 * on the web; the platform's minimum touch target on React Native.
 */
const ROW_ACTION_CLASS = IS_WEB ? 'w-5 shrink-0' : 'shrink-0';
/** 44pt on iOS, macOS and Windows; 48dp on Android. */
const TOUCH_TARGET = UI_PLATFORM === 'android' ? 48 : 44;
const ACTION_COLUMN = IS_WEB ? {} : { style: { width: TOUCH_TARGET } };
const ACTION_BOX = IS_WEB
  ? {}
  : { style: { width: TOUCH_TARGET, height: TOUCH_TARGET } };

/** The web sliders' quantum. React Native's are continuous, as they were. */
const WEB_STEP = IS_WEB ? { step: 0.01 } : {};

export type MixerSliderProps = {
  /** The accessible name: what property of what this controls. */
  label: string;
  /** The visible text in the row's label column, which is shorter. */
  rowLabel: string;
  value: number;
  disabled?: boolean;
  onChange: (value: number) => void;
  /** Fired on release, for a caller that commits rather than tracks. */
  onCommit?: (value: number) => void;
};

/** 0 to 1, filled from the left, on a groove that shows the whole range. */
export function VolumeSlider({
  label,
  rowLabel,
  value,
  disabled,
  onChange,
  onCommit,
}: MixerSliderProps) {
  const clamped = clampVolume(value);
  return (
    <Box className={ROW_CLASS}>
      <Text as='span' className={ROW_LABEL_CLASS}>
        {rowLabel}
      </Text>
      <LevelSlider
        className='flex-1'
        label={label}
        value={clamped}
        {...WEB_STEP}
        onChange={onChange}
        {...(onCommit ? { onSlidingComplete: onCommit } : {})}
        {...(disabled === undefined ? {} : { disabled })}
      />
      <Text as='span' className={ROW_READOUT_CLASS}>
        {volumeReadout(clamped)}
      </Text>
      <Region aria-hidden className={ROW_ACTION_CLASS} {...ACTION_COLUMN} />
    </Box>
  );
}

export type PanSliderProps = MixerSliderProps & {
  /** Centres the pan. Omitted where there is nothing to commit to. */
  onReset?: () => void;
  /** The reset button's accessible name; defaults to the host's "Center pan". */
  resetLabel?: string;
};

/** -1 to 1, as a position rather than a level. */
export function PanSlider({
  label,
  rowLabel,
  value,
  disabled,
  onChange,
  onCommit,
  onReset,
  resetLabel,
}: PanSliderProps) {
  const t = useT();
  const clamped = clampPan(value);
  // Nothing to do when it is already centred, and saying so is better than a
  // button that looks live and is a no-op.
  const canReset = !disabled && clamped !== 0;
  const reset = resetLabel ?? t('inspector.centerPan');

  return (
    <Box className={ROW_CLASS}>
      <Text as='span' className={ROW_LABEL_CLASS}>
        {rowLabel}
      </Text>
      <CentreSlider
        className='flex-1'
        label={label}
        value={clamped}
        min={-1}
        max={1}
        {...WEB_STEP}
        {...(disabled === undefined ? {} : { disabled })}
        onChange={onChange}
        {...(onCommit ? { onSlidingComplete: onCommit } : {})}
      />
      <Text as='span' className={ROW_READOUT_CLASS}>
        {panReadout(clamped)}
      </Text>
      <Region
        className={
          onReset && !IS_WEB
            ? 'shrink-0 items-center justify-center'
            : ROW_ACTION_CLASS
        }
        {...(onReset ? ACTION_BOX : ACTION_COLUMN)}
      >
        {!onReset ? null : IS_WEB ? (
          <Tooltip content={reset}>
            <Button
              type='button'
              // The colours are the ghost variant's; the rest only shrinks
              // the library's control to fit the row's 20px action column.
              variant='ghost'
              aria-label={reset}
              disabled={!canReset}
              onClick={onReset}
              className={cn(
                'size-5 min-h-0 rounded p-0 text-sm leading-none hover:scale-100 hover:text-foreground',
                'disabled:pointer-events-none disabled:opacity-40'
              )}
            >
              {/* A reset arrow: ⌖ was the obvious "centre" mark and was
                  illegible at this size. */}
              ↺
            </Button>
          </Tooltip>
        ) : (
          // The bar's icon button: it brings the touch target, the pressed
          // answer and the assistive press (withheld while disabled).
          <IconButton label={reset} onClick={onReset} disabled={!canReset}>
            <Text className='text-muted-foreground text-base'>↺</Text>
          </IconButton>
        )}
      </Region>
    </Box>
  );
}
