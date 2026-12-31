/**
 * Music-notation glyphs, drawn rather than typed.
 *
 * Unicode's musical symbols cannot be relied on (most UI fonts do not cover
 * them), so every glyph is a drawing on one 24x24 grid: `NOTATION_ICONS` in
 * `@sudobility/music_types`, one description both platforms replay through
 * `./Glyph`. A sharp on the web and a sharp on a phone are one
 * drawing.
 *
 * `NotationIcon` (`./NotationIcon`) draws any of them by `name`; the named
 * components here are that with the name filled in. Every name is written out rather than
 * generated, because an export has to be static to be imported by name;
 * `tests/icons.notation.test.tsx` holds this file to `NOTATION_ICON_NAMES`.
 */
import { memo } from 'react';
import type { NotationIconName } from '@sudobility/music_types';
import { NotationIcon } from './NotationIcon';
import type { NotationIconProps } from './NotationIcon';

/** A named glyph's props: `NotationIcon`'s, without the name it already is. */
export type NotationGlyphProps = Omit<NotationIconProps, 'name'>;

function named(name: NotationIconName) {
  const Named = memo(function Named(props: NotationGlyphProps) {
    return <NotationIcon name={name} {...props} />;
  });
  Named.displayName = name;
  return Named;
}

// --- durations ------------------------------------------------------------
export const WholeNoteIcon = named('WholeNoteIcon');
export const HalfNoteIcon = named('HalfNoteIcon');
export const QuarterNoteIcon = named('QuarterNoteIcon');
export const EighthNoteIcon = named('EighthNoteIcon');
export const SixteenthNoteIcon = named('SixteenthNoteIcon');
export const ThirtySecondNoteIcon = named('ThirtySecondNoteIcon');

// --- accidentals ----------------------------------------------------------
export const FlatIcon = named('FlatIcon');
export const DoubleFlatIcon = named('DoubleFlatIcon');
export const NaturalIcon = named('NaturalIcon');
export const SharpIcon = named('SharpIcon');
export const DoubleSharpIcon = named('DoubleSharpIcon');

// --- note modifiers and entry ---------------------------------------------
export const TieIcon = named('TieIcon');
export const ArticulationIcon = named('ArticulationIcon');
export const InsertNoteIcon = named('InsertNoteIcon');
export const AddMeasureIcon = named('AddMeasureIcon');
export const DeleteMeasureIcon = named('DeleteMeasureIcon');
export const DottedIcon = named('DottedIcon');
export const TripletIcon = named('TripletIcon');
export const InsertModeIcon = named('InsertModeIcon');
export const ReplaceModeIcon = named('ReplaceModeIcon');
export const ChordIcon = named('ChordIcon');
export const InsertRestIcon = named('InsertRestIcon');
export const SelectAllIcon = named('SelectAllIcon');
export const QuantizeIcon = named('QuantizeIcon');

// --- layout, app and transport --------------------------------------------
export const PageLayoutIcon = named('PageLayoutIcon');
export const TrackInfoIconIcon = named('TrackInfoIconIcon');
export const ContinuousLayoutIcon = named('ContinuousLayoutIcon');
export const MetronomeIcon = named('MetronomeIcon');
export const SunMoonIcon = named('SunMoonIcon');
export const PianoKeysIcon = named('PianoKeysIcon');
export const GoToStartIcon = named('GoToStartIcon');
export const PreviousMeasureIcon = named('PreviousMeasureIcon');
export const NextMeasureIcon = named('NextMeasureIcon');
export const SoloIcon = named('SoloIcon');

// --- phrasing and expression ----------------------------------------------
export const SlurIcon = named('SlurIcon');
export const FermataIcon = named('FermataIcon');
export const OrnamentIcon = named('OrnamentIcon');
export const CrescendoIcon = named('CrescendoIcon');
export const DiminuendoIcon = named('DiminuendoIcon');
export const ArpeggioIcon = named('ArpeggioIcon');
export const BeamBreakIcon = named('BeamBreakIcon');
export const BeamNoneIcon = named('BeamNoneIcon');
