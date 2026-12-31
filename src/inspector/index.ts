// The inspector: one panel, its four tabs and their fields, for the web and
// React Native.
export { InspectorPanel } from './InspectorPanel';
export type { InspectorPanelProps } from './InspectorPanel';
export { ScoreTab } from './ScoreTab';
export { TrackTab } from './TrackTab';
export { NoteTab } from './NoteTab';
export { MeasureTab } from './MeasureTab';
export { ReplaceButton } from './ReplaceButton';
export type {
  OpenReplaceHandler,
  ReplaceHandler,
  ReplaceProps,
} from './ReplaceButton';
export { VisibleTracksField } from './VisibleTracksField';
export { EmptyTab, Field } from './Field';
export {
  CommitSlider,
  DraftInput,
  MixedCheckbox,
  MixedNumberField,
  MixedSelect,
  NumberDraftInput,
} from './controls';
export type {
  DraftCommit,
  DraftInputProps,
  NumberDraftInputProps,
} from './controls';
export { BarBeatField, ChordSymbolField, FingeringField } from './note-fields';
export {
  BarlineField,
  MeasureClefField,
  MeasureTempoField,
  NavigationFields,
  PickupField,
  RepeatFields,
} from './measure-fields';
export {
  ACCIDENTAL_PICKER,
  FIELD_HEIGHT_CLASS,
  FIELD_LABEL_CLASS,
  MIXED,
  MIXED_VALUE,
  SELECT_CLASS,
  TEXT_INPUT_CLASS,
  commonValue,
} from './shared';
export type { InspectorStore, MixedOr } from './shared';
export {
  INSPECTOR_COLUMN_WIDTH,
  MIN_SCORE_WIDTH,
  inspectorOpensByDefault,
} from './inspector-default';
