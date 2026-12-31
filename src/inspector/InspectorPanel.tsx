/**
 * The inspector: Score / Track / Note / Bar tabs of editable properties,
 * driven entirely by the current `selection`.
 *
 * A multi-selection shows "Mixed" wherever the selected objects' values for a
 * field differ; editing a mixed field applies the newly-entered value to
 * every selected object, exactly as the toolbar's duration, accidental and
 * articulation controls do for notes.
 *
 * Every mutating field calls a music_editing facade or a store action: never
 * an ad hoc store write, and never a command factory imported into React.
 *
 * One panel for the web and React Native. What differs between them is each
 * control's native form (a checkbox or a switch row, a number input or the
 * numbers keyboard, a Radix tab strip or a segmented control) and is stated
 * where it differs: `IS_WEB` branches in the fields, and the leaves under
 * `src/platform` (`TabPanels`, `OptionSelect`, `FieldInput`, `SheetPicker`).
 */
import { useEffect, useState } from 'react';
import { defaultInspectorTab } from '@sudobility/music_editing';
import { useAppStore } from '@sudobility/music_lib';
import {
  INSPECTOR_TABS,
  INSPECTOR_TAB_LABEL_KEY,
} from '@sudobility/music_types';
import type { InspectorTab } from '@sudobility/music_types';
import { useT } from '../host';
import { IS_WEB, Region } from '../controls';
import type { GenerationChoicesProps, ProjectOriginProps } from '../generation';
import { TabPanels } from '../controls/TabPanels';
import { MeasureTab } from './MeasureTab';
import { NoteTab } from './NoteTab';
import type { OpenReplaceHandler, ReplaceHandler } from './ReplaceButton';
import { ScoreTab } from './ScoreTab';
import { hostKey } from './shared';
import type { InspectorStore } from './shared';
import { TrackTab } from './TrackTab';

export type InspectorPanelProps = {
  /**
   * The store of the document being edited. The web defaults to its app-wide
   * store (`useAppStore`); a React Native app passes the open document's
   * (`document.store`), and tests inject an isolated one.
   */
  store?: InspectorStore;
  /**
   * Starts a replacement job from the panel's own Replace dialog, which stays
   * open, its button spinning, until the returned promise settles. Omitted on
   * the web (isolation tests), the buttons still render and disable
   * correctly but submitting does nothing.
   */
  onReplace?: ReplaceHandler;
  /**
   * Presents the app's own Replace form for a scope instead of the panel's
   * dialog: the React Native apps raise it as a sheet of theirs. With neither
   * this nor `onReplace`, React Native shows no Replace buttons.
   */
  onOpenReplace?: OpenReplaceHandler;
  /**
   * The open project's last generation and how to run it again, shown on the
   * Score tab. Omitted where the project was never generated.
   */
  generation?: GenerationChoicesProps;
  /**
   * Where the open project came from (its job, file, recording or source
   * project), shown on the Score tab above Generate Again. Omitted where no
   * project is open.
   */
  origin?: ProjectOriginProps;
};

export function InspectorPanel({
  store = useAppStore,
  onReplace,
  onOpenReplace,
  generation,
  origin,
}: InspectorPanelProps) {
  const t = useT();
  const selection = store(s => s.selection);
  const [tab, setTab] = useState<InspectorTab>(() =>
    defaultInspectorTab(selection)
  );

  // Re-derived whenever the selection changes (a fresh note, bar or track
  // click), without fighting the reader's own tab choice in between: it runs
  // off `selection` only, never `tab`.
  useEffect(() => {
    setTab(defaultInspectorTab(selection));
  }, [selection.eventIds, selection.measureIds, selection.trackIds]);

  const replace = {
    ...(onReplace ? { onReplace } : {}),
    ...(onOpenReplace ? { onOpenReplace } : {}),
  };

  return (
    <Region
      className={
        IS_WEB ? 'flex h-full flex-col overflow-auto' : 'flex flex-1 flex-col'
      }
      aria-label={t(hostKey(t, 'editor.inspectorPanel', 'editor.inspector'))}
    >
      <TabPanels<InspectorTab>
        label={t(hostKey(t, 'editor.inspectorTabs', 'editor.inspector'))}
        // Score, Track, Note, Bar: music_types' order, so a reader moving
        // between the apps finds each tab in the same place.
        options={INSPECTOR_TABS.map(value => ({
          value,
          label: t(INSPECTOR_TAB_LABEL_KEY[value]),
        }))}
        value={tab}
        onChange={setTab}
        testID='inspector-tabs'
        renderPanel={shown =>
          shown === 'score' ? (
            <ScoreTab
              store={store}
              {...(generation ? { generation } : {})}
              {...(origin ? { origin } : {})}
            />
          ) : shown === 'track' ? (
            <TrackTab store={store} {...replace} />
          ) : shown === 'note' ? (
            <NoteTab store={store} {...replace} />
          ) : (
            <MeasureTab store={store} {...replace} />
          )
        }
      />
    </Region>
  );
}
