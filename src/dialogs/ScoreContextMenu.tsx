/**
 * The actions on what is selected in the score: a right-click on the web, a
 * long press on React Native.
 *
 * **This is the only place cut, copy, paste and delete live.** They were also
 * toolbar buttons, which meant four controls on a permanently visible bar for
 * actions that only ever apply to something already selected, and which could
 * say nothing about *what* they would act on. A menu opened on the thing
 * itself can: it names the object it is about before it offers to change it.
 *
 * The subject line is the point of that. "Track" / "Bars" / "Notes" in small
 * grey type above the entries, because Delete means three different edits
 * depending on what is selected, and a menu that offers "Delete" with no
 * subject is a menu you have to test to understand. Clear and Delete are
 * separate entries because they are different edits: Clear keeps the
 * container and empties it, Delete removes it and everything behind moves up.
 *
 * What it shows is music_editing's `scoreContextMenuModel`: the entries, their
 * order, which are enabled and the subject (a bar selected across four tracks
 * is one bar, not "4 bars": the model counts bars once). An action that would
 * do nothing is disabled rather than hidden, so the menu keeps the same shape
 * every time it opens.
 *
 * Where it opens is `controls/PointerMenu`: a menu at the pointer on the web,
 * a sheet on React Native, which leaves the score visible above it.
 */
import type {
  ScoreContextAction,
  ScoreContextMenuModel,
} from '@sudobility/music_types';
import { IS_WEB } from '../controls';
import { useT } from '../host';
import { PointerMenu } from '../controls/PointerMenu';

export type ScoreContextMenuProps = {
  /**
   * Whether it is showing. Default `true`: a web host mounts the menu for the
   * press that opened it and unmounts it on `onClose`.
   */
  open?: boolean;
  /** Web: viewport coordinates of the press that opened it. */
  x?: number;
  y?: number;
  /** What to show: `scoreContextMenuModel` over the selection as it is now. */
  model: ScoreContextMenuModel;
  onAction: (action: ScoreContextAction) => void;
  onClose: () => void;
};

export function ScoreContextMenu({
  open = true,
  x,
  y,
  model,
  onAction,
  onClose,
}: ScoreContextMenuProps) {
  const t = useT();
  const { entries, subject } = model;
  return (
    <PointerMenu
      open={open}
      {...(x === undefined ? {} : { x })}
      {...(y === undefined ? {} : { y })}
      title={t(model.titleKey)}
      subject={
        subject === null ? null : t(subject.key, { count: subject.count })
      }
      entries={entries.map(entry => ({
        key: entry.action,
        label: t(entry.labelKey),
        disabled: !entry.enabled,
      }))}
      // A long press is not discoverable; the sheet says how it was reached.
      {...(IS_WEB ? {} : { hint: t('editor.scoreActionsHint') })}
      onChoose={key => {
        const action = key as ScoreContextAction;
        if (IS_WEB) {
          onAction(action);
          onClose();
        } else {
          // The sheet goes first, so what the action selects is visible.
          onClose();
          onAction(action);
        }
      }}
      onClose={onClose}
    />
  );
}

/** The name the React Native apps know this by (`open` is required there). */
export type ScoreActionsSheetProps = ScoreContextMenuProps;
export const ScoreActionsSheet = ScoreContextMenu;
