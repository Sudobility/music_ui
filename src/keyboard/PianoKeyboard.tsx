/**
 * A piano keyboard, in true physical layout, drawn from keys it is handed.
 *
 * Which keys, how wide, how tall, what each is called and where its label
 * sits are all music_drawing's `keyboardKeys`; the colour of a key is
 * `keyboardKeyFill` over the render theme (sounding over selected over the
 * out-of-range dimming). This draws them, absolutely positioned (a flex row
 * cannot express a child that overlaps two of its siblings), whites first so
 * the blacks paint over them: 88 views lay out trivially and each gets a
 * test id and an accessible name for free, which a canvas would have to
 * rebuild.
 *
 * Written once. A key is the contract's `Pressable` used as a press-and-hold
 * surface: it reports the moment a pointer goes down on it and the moment
 * that pointer is gone. On the web it is a `role="button"` element that takes
 * no keyboard focus (88 `<button>`s are 88 tab stops, and a pressed one takes
 * focus from the score), captures its pointer (the release still arrives when
 * a finger slides off the key) and hears a cancelled pointer (a touch the
 * browser takes for a pan would otherwise leave the note sounding). On React
 * Native the down / up pair is press-in / press-out, and its `onClick` is both
 * the press that follows a touch and the assistive activation (the only event
 * VoiceOver sends on macOS, withheld when disabled): only the second is an
 * activation here, since a click that belongs to a touch has already been
 * reported as a hold. What differs in the drawing is stated here, per
 * platform:
 *
 * - the edge: every web key has the seam on three sides and rounded lower
 *   corners; React Native draws a hairline around the white keys only and
 *   lifts the black ones over them;
 * - the label: a child of the key on the web, overhanging it; a sibling in
 *   the gutter on React Native, because Android clips a child's overflow;
 * - the board takes no pointer itself on the web, so a press under the keys
 *   reaches the strip that scrolls them. React Native's strip lies over the
 *   gutter instead (and `pointerEvents: none` there would silence the keys
 *   with the board).
 */
import { memo, useRef, type ComponentType } from 'react';
import { Box, Pressable, Text } from '@sudobility/ui/components';
import type { UiPointerEvent } from '@sudobility/ui/components';
import {
  LABEL_ROW_HEIGHT,
  LIGHT_RENDER_THEME,
  keyboardKeyFill,
} from '@sudobility/music_drawing';
import type { PianoKey, RenderTheme } from '@sudobility/music_drawing';
import { IS_WEB } from '../controls';

export interface PianoKeyboardProps {
  /** The keys, from `keyboardKeys`: whites first, blacks after. */
  keys: readonly PianoKey[];
  /** The keyboard's total width, from `keyboardKeys`. */
  width: number;
  /** The whole panel's height, label gutter included. */
  height: number;
  /** The fills come from here; defaults to the light theme. */
  theme?: RenderTheme;
  /** Pitches drawn pressed (`litKeys`): sounding while playing, or held. */
  lit?: ReadonlySet<number>;
  /**
   * Pitches of the one selected chord, marked so they can be toggled: with
   * exactly one chord selected, pressing a key adds or removes that pitch
   * from it instead of writing a new note.
   */
  selected?: ReadonlySet<number>;
  /**
   * A key went down. `shiftKey` is the pointer's modifier on the web and
   * always `false` on React Native.
   */
  onKeyDown?: (midi: number, shiftKey: boolean) => void;
  /**
   * The key was released. No held time: the caller times the gesture itself
   * (`pressKey`/`releaseKey` in music_editing), because a chord is timed from
   * its first key down to its last key up, which no single key can know.
   */
  onKeyUp?: (midi: number, shiftKey: boolean) => void;
  /**
   * React Native: the key was activated by assistive technology, a whole
   * gesture in one event with no held time to measure. Separate from the
   * down/up pair because that pair carries a length the caller turns into a
   * note value and this carries none.
   */
  onKeyTap?: (midi: number) => void;
}

/**
 * The seam around a React Native white key, on a literal key colour in both
 * themes: the theme has no token for "the seam between two piano keys" (the
 * keys do not change with the theme; a theme border would vanish on them in
 * dark mode). The web's is the same idea as a class, `border-black/45`.
 */
const NATIVE_KEY_SEAM = '#a1a1aa';

/*
  Whole class strings per case: Tailwind scans the source text.

  Web: the key's own edge on three sides, and the board lets a press between
  keys through to what is under it (the scroll strip) while a key takes its
  own. React Native: `opacity-100` because the contract's `Pressable` dims a
  disabled one, and an out-of-range key is already dimmed by its fill.
*/
const WEB_KEY =
  'pointer-events-auto absolute top-0 box-border cursor-pointer rounded-b-[3px] border border-t-0 border-black/45';
const WEB_KEY_INERT =
  'pointer-events-auto absolute top-0 box-border cursor-default rounded-b-[3px] border border-t-0 border-black/45';
const NATIVE_WHITE_KEY = 'border-hairline absolute top-0 opacity-100';
const NATIVE_BLACK_KEY = 'absolute top-0 opacity-100';

/**
 * React Native: how long after a touch lifts its own press can still arrive.
 * Press-out and the press are sent in the same turn (in either order: a short
 * tap's press-out is held back to show the pressed state), so this only has
 * to be longer than a turn and shorter than a person.
 */
const OWN_PRESS_MS = 150;

/**
 * The web's cue that a key is held, the half that reads without colour: it
 * is drawn *pressed*, sunk two pixels under an inset shadow.
 */
const WEB_HELD = {
  translateY: 2,
  boxShadow: 'inset 0 2px 4px rgba(0,0,0,0.45)',
} as const;

/**
 * One key. `memo` on primitive props matters here: a note boundary changes
 * the lit state of one or two keys, and without this React re-applied inline
 * styles to all 88 on every one.
 */
const Key = memo(function Key({
  midi,
  isBlack,
  x,
  width,
  height,
  label,
  name,
  labelTop,
  outOfRange,
  isLit,
  isSelected,
  fill,
  labelColor,
  onDown,
  onUp,
  onTap,
}: PianoKey & {
  isLit: boolean;
  isSelected: boolean;
  /** The key's colour: a string, so `memo` still compares a primitive. */
  fill: string;
  /** React Native: the label's colour, the theme's foreground. */
  labelColor: string;
  onDown: ((midi: number, shiftKey: boolean) => void) | undefined;
  onUp: ((midi: number, shiftKey: boolean) => void) | undefined;
  onTap: ((midi: number) => void) | undefined;
}) {
  /** React Native: the touch now down on the key, or just lifted from it. */
  const touch = useRef({ down: false, liftedAt: 0 });
  const surface = {
    // What the key sounds, not "Play C4": every key would otherwise match a
    // search for "Play". Stated rather than left to the label: an unlabelled
    // key prints nothing and a drum key prints an abbreviation, and both
    // still have to announce what they are.
    'aria-label': name,
    // Drawn because the track holds notes here, but the instrument cannot
    // play it: it neither sounds nor writes (a disabled `Pressable` reports
    // nothing, the assistive activation included, where it would be the one
    // way past the compass).
    disabled: outOfRange,
    // Its own look when out of range (the fill), not the contract's dimming.
    dimDisabled: false,
  };

  if (IS_WEB)
    return (
      <Pressable
        {...surface}
        as='div'
        // A pointer that leaves the key still releases it, or the note
        // sustains forever and the tap never gets written.
        capturePointer
        onPointerDown={(event: UiPointerEvent) => {
          event.preventDefault();
          onDown?.(midi, event.shiftKey);
        }}
        onPointerUp={(event: UiPointerEvent) => onUp?.(midi, event.shiftKey)}
        // A pointer that is taken away still has to end the hold, or it
        // never ends.
        onPointerCancel={event => onUp?.(midi, event.shiftKey)}
        testID={`piano-key-${midi}`}
        data={{
          playing: isLit ? 'true' : 'false',
          selected: isSelected ? 'true' : 'false',
        }}
        className={outOfRange ? WEB_KEY_INERT : WEB_KEY}
        dynamicStyle={{
          left: x,
          width,
          height,
          backgroundColor: fill,
          // A lit key is drawn *pressed*: the right metaphor for a struck key.
          ...(isLit ? WEB_HELD : {}),
        }}
      >
        {label ? (
          <Text
            as='span'
            // `whitespace-nowrap` with the span centred on the key: a drum
            // name is wider than the key it belongs to, so it has to overhang
            // rather than wrap into the row below and collide with it.
            className='pointer-events-none absolute left-1/2 -translate-x-1/2 whitespace-nowrap text-center text-[9px] text-muted-foreground'
            dynamicStyle={{ top: labelTop }}
          >
            {label}
          </Text>
        ) : null}
      </Pressable>
    );

  return (
    <>
      <Pressable
        {...surface}
        onPointerDown={() => {
          touch.current.down = true;
          onDown?.(midi, false);
        }}
        onPointerUp={() => {
          touch.current = { down: false, liftedAt: Date.now() };
          onUp?.(midi, false);
        }}
        // An assistive activation, a whole gesture in one event with nothing
        // held: never a pointer's own press.
        onClick={() => {
          const { down, liftedAt } = touch.current;
          if (down || Date.now() - liftedAt < OWN_PRESS_MS) return;
          onTap?.(midi);
        }}
        className={isBlack ? NATIVE_BLACK_KEY : NATIVE_WHITE_KEY}
        dynamicStyle={{
          left: x,
          width,
          height,
          backgroundColor: fill,
          ...(isBlack ? { zIndex: 1 } : { borderColor: NATIVE_KEY_SEAM }),
        }}
      />
      {/*
        A sibling in the gutter rather than a child of the key: `labelTop` is
        measured from the key's top and lands below it, which a child would
        need overflow to reach, and Android clips a child's overflow. A
        labelled black key's `labelTop` is already on the second row, where
        its name cannot land on both neighbours'.
      */}
      {label ? (
        <Text
          className='absolute text-center'
          numberOfLines={1}
          dynamicStyle={{
            left: x,
            width,
            top: labelTop,
            height: LABEL_ROW_HEIGHT,
            color: labelColor,
            fontSize: 9,
            // The row's own height: the contract's `Text` otherwise brings
            // the line height of its default size, twice this row.
            lineHeight: LABEL_ROW_HEIGHT,
          }}
        >
          {label}
        </Text>
      ) : null}
    </>
  );
});

export const PianoKeyboard: ComponentType<PianoKeyboardProps> = ({
  keys,
  width,
  height,
  theme = LIGHT_RENDER_THEME,
  lit,
  selected,
  onKeyDown,
  onKeyUp,
  onKeyTap,
}) => (
  <Box
    // On the web it takes no pointer itself: a press on the gutter under the
    // keys lands on whatever holds the board, which is where a scroll strip
    // listens.
    className={IS_WEB ? 'pointer-events-none relative' : 'relative'}
    dynamicStyle={{ width, height }}
  >
    {keys.map(key => {
      const isLit = lit?.has(key.midi) ?? false;
      const isSelected = selected?.has(key.midi) ?? false;
      return (
        <Key
          key={key.midi}
          {...key}
          isLit={isLit}
          isSelected={isSelected}
          // Sounding over selected over the out-of-range dimming, black keys
          // included.
          fill={keyboardKeyFill(
            key,
            { lit: isLit, selected: isSelected },
            theme
          )}
          labelColor={theme.foreground}
          onDown={onKeyDown}
          onUp={onKeyUp}
          onTap={onKeyTap}
        />
      );
    })}
  </Box>
);
