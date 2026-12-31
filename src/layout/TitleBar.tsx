/**
 * The editor's title bar: the document's name and save state, then the
 * actions that operate on the *document* (save, undo, redo, export, print,
 * snapshots) and, pushed to the right, the ones that operate on the *app*
 * (help, projects, settings). Same controls in the same order on the web and
 * on React Native, so a reader who knows one does not relearn the other.
 *
 * **One set of controls, arranged per host.** Each control is a component
 * here (`SaveButton`, `UndoButton`, `RedoButton`, `ExportButton`,
 * `PrintButton`, `SnapshotsButton`, `ShortcutsButton`, `ProjectsButton`,
 * `SettingsButton`, `SaveStatePill`) over the bar's `IconButton`. The
 * arrangements compose them:
 *
 * - `TitleBar`: the whole row on an accent-filled bar, where there is neither
 *   a menu bar nor a native header.
 * - `TitleBarTitle`, `TitleBarDocumentActions`, `TitleBarAppActions`,
 *   `TitleBarActions`: the same row in pieces, which iOS and Android hand to
 *   the navigator (the navigation bar, the top app bar). `TitleBarActions`
 *   groups for the width in hand: on a phone only Save, Undo and Redo stay
 *   and the rest go behind one overflow "…".
 * - The web app's shell (`./web` `AppLayout`) arranges the same buttons
 *   around what only it has: the editable title, its export / snapshot /
 *   theme / settings popovers, the credit badge and the docs link.
 *
 * `tone` is the ink of the glyphs and words. On the accent-filled bar it is
 * the inverse `onPrimary` (the default); a native header is a default (light)
 * bar, so its content is `foreground`.
 */
import { useCallback } from 'react';
import { useStore } from 'zustand';
import type { StoreApi } from 'zustand';
import { Box, Text, cn } from '@sudobility/ui/components';
import type { SaveState as DocumentSaveState } from '@sudobility/music_lib';
import { useT } from '../host';
import type { MusicIconName } from '../icons';
import { ToneIcon } from '../icons/ToneIcon';
import { useNavigator } from '../navigation/navigator';
import { IS_WEB, IconButton, OverflowMenu, Region } from '../controls';
import type { OverflowAction } from '../controls';
import type { InkTone } from '../theme';

/** What the bar reads of a document's store, and the two things it does. */
export type TitleBarState = {
  saveState: DocumentSaveState;
  canUndo: boolean;
  canRedo: boolean;
  /** What an undo / redo would take back, where the store names it. */
  undoLabel?: string | null;
  redoLabel?: string | null;
  /** The transport's state: an undo is refused while it plays. */
  state: string;
  /** A job owns the score: every edit, undo included, is refused. */
  editLocked: boolean;
  undo: () => unknown;
  redo: () => unknown;
  /** The document's name (a document store) … */
  title?: string;
  /** … or the project's (the web's app-wide store). */
  projectName?: string;
};

/** Any store with that state: a document store, or the web's app store. */
export type TitleBarStore = Pick<
  StoreApi<TitleBarState>,
  'getState' | 'getInitialState' | 'subscribe'
>;

/** A document as the bar needs it: only its store is read. */
export type TitleBarDocument = { readonly store: TitleBarStore };

type Toned = {
  /** The ink of the glyph; `onPrimary` (the accent-filled bar) by default. */
  tone?: InkTone;
};

export type TitleBarButtonProps = Toned & {
  icon: MusicIconName;
  /** The control's name. */
  label: string;
  /** What pressing does: the web tooltip, React Native's hint. */
  hint?: string;
  onClick: () => void;
  disabled?: boolean;
  loading?: boolean;
  /** For a control that opens a menu: whether it is open. */
  expanded?: boolean;
  /** No tooltip on the web. */
  noTooltip?: boolean;
};

/**
 * One control on the title bar. On the accent-filled bar it inherits the
 * bar's inverse ink and washes it on hover; with `tone='foreground'` it is an
 * ordinary bar control.
 */
export function TitleBarButton({
  icon,
  label,
  hint,
  onClick,
  disabled = false,
  loading = false,
  expanded,
  noTooltip = false,
  tone = 'onPrimary',
}: TitleBarButtonProps) {
  return (
    <IconButton
      label={label}
      {...(hint ? { hint } : {})}
      // A bar at the top of the window: a tooltip above it is off screen.
      tooltipPlacement='bottom'
      {...(noTooltip ? { noTooltip } : {})}
      {...(tone === 'onPrimary' ? { surface: 'primary' as const } : {})}
      {...(expanded === undefined ? {} : { expanded })}
      onClick={onClick}
      disabled={disabled}
      loading={loading}
      loadingTone={tone}
    >
      {/* The web glyph inherits the bar's colour; a React Native one is told. */}
      <ToneIcon name={icon} {...(IS_WEB ? {} : { tone })} />
    </IconButton>
  );
}

export type SaveButtonProps = Toned & {
  store: TitleBarStore;
  onSave: () => void;
  /**
   * A save is being written. Left out, it is the store's own save state, so
   * the button spins for any write in flight: this button's or the
   * autosave's.
   */
  saving?: boolean;
};

/** Named "Save" and hinted "Save now". */
export function SaveButton({ store, onSave, saving, tone }: SaveButtonProps) {
  const t = useT();
  const storeSaving = useStore(store, s => s.saveState === 'saving');
  return (
    <TitleBarButton
      icon='download'
      label={t('editor.save')}
      hint={t('editor.saveNow')}
      onClick={onSave}
      loading={saving ?? storeSaving}
      {...(tone ? { tone } : {})}
    />
  );
}

export type HistoryButtonProps = Toned & {
  store: TitleBarStore;
  /**
   * Edits are refused. Left out, it is the store's own two conditions: the
   * transport is playing, or a job owns the score (`editLocked`).
   */
  locked?: boolean;
};

function useHistoryLocked(store: TitleBarStore, locked?: boolean): boolean {
  const storeLocked = useStore(
    store,
    s => s.state === 'playing' || s.editLocked
  );
  return locked ?? storeLocked;
}

/** Undo, hinted with what it would take back where the store names it. */
export function UndoButton({ store, locked, tone }: HistoryButtonProps) {
  const t = useT();
  const canUndo = useStore(store, s => s.canUndo);
  const what = useStore(store, s => s.undoLabel);
  const refused = useHistoryLocked(store, locked);
  const undo = useCallback(() => void store.getState().undo(), [store]);
  return (
    <TitleBarButton
      icon='undo'
      label={t('editor.undo')}
      {...(IS_WEB
        ? {
            hint: canUndo
              ? t('editor.undoWhat', { what: what ?? '' })
              : t('editor.nothingToUndo'),
          }
        : {})}
      onClick={undo}
      disabled={!canUndo || refused}
      {...(tone ? { tone } : {})}
    />
  );
}

/** Redo, hinted with what it would bring back where the store names it. */
export function RedoButton({ store, locked, tone }: HistoryButtonProps) {
  const t = useT();
  const canRedo = useStore(store, s => s.canRedo);
  const what = useStore(store, s => s.redoLabel);
  const refused = useHistoryLocked(store, locked);
  const redo = useCallback(() => void store.getState().redo(), [store]);
  return (
    <TitleBarButton
      icon='redo'
      label={t('editor.redo')}
      {...(IS_WEB
        ? {
            hint: canRedo
              ? t('editor.redoWhat', { what: what ?? '' })
              : t('editor.nothingToRedo'),
          }
        : {})}
      onClick={redo}
      disabled={!canRedo || refused}
      {...(tone ? { tone } : {})}
    />
  );
}

export type ExportButtonProps = Toned & {
  onExport: () => void;
  /** An export is being written: the button spins and refuses. */
  exporting?: boolean;
  /** Where the button opens a menu of formats (the web): whether it is open. */
  expanded?: boolean;
};

/**
 * Export. The wait is shown here, on the control that started it: what
 * follows a choice (a share sheet, the hidden-tracks question) cannot be
 * raised over a sheet still dismissing.
 */
export function ExportButton({
  onExport,
  exporting = false,
  expanded,
  tone,
}: ExportButtonProps) {
  const t = useT();
  return (
    <TitleBarButton
      icon='exportFile'
      // Opening a menu, it is named for the menu; the tooltip stays "Export".
      label={
        expanded === undefined ? t('editor.export') : t('editor.exportMenu')
      }
      {...(expanded === undefined
        ? {}
        : { hint: t('editor.export'), expanded })}
      onClick={onExport}
      loading={exporting}
      {...(tone ? { tone } : {})}
    />
  );
}

export type PrintButtonProps = Toned & {
  onPrint: () => void;
  disabled?: boolean;
};

export function PrintButton({ onPrint, disabled, tone }: PrintButtonProps) {
  const t = useT();
  return (
    <TitleBarButton
      icon='print'
      label={t('editor.print')}
      onClick={onPrint}
      disabled={disabled === true}
      {...(tone ? { tone } : {})}
    />
  );
}

export type SnapshotsButtonProps = Toned & {
  onSnapshots: () => void;
  /** Where the button opens a menu (the web): whether it is open. */
  expanded?: boolean;
};

/**
 * The project's snapshots: the history sheet on React Native, the project
 * menu (create / open / manage published) on the web, each under the name
 * and glyph its app gave it.
 */
export function SnapshotsButton({
  onSnapshots,
  expanded,
  tone,
}: SnapshotsButtonProps) {
  const t = useT();
  return (
    <TitleBarButton
      icon={expanded === undefined ? 'history' : 'camera'}
      label={
        expanded === undefined
          ? t('snapshot.openTitle')
          : t('editor.projectMenu')
      }
      {...(expanded === undefined
        ? {}
        : { hint: t('editor.snapshotMenuLabel'), expanded })}
      onClick={onSnapshots}
      {...(tone ? { tone } : {})}
    />
  );
}

export type ShortcutsButtonProps = Toned & { onShortcuts: () => void };

/** The keyboard shortcuts, over the score: the bar's "?". */
export function ShortcutsButton({ onShortcuts, tone }: ShortcutsButtonProps) {
  const t = useT();
  return (
    <TitleBarButton
      icon='help'
      label={t('editor.keyboardShortcuts')}
      onClick={onShortcuts}
      {...(tone ? { tone } : {})}
    />
  );
}

/** To the projects list, through the shared navigator. */
export function ProjectsButton({ tone }: Toned) {
  const t = useT();
  const nav = useNavigator();
  return (
    <TitleBarButton
      icon={IS_WEB ? 'chevronLeft' : 'projects'}
      // The web's is the way back, at the start of its bar, and says so.
      label={IS_WEB ? t('editor.backToDashboard') : t('nav.projects')}
      {...(IS_WEB ? { noTooltip: true } : {})}
      onClick={() => nav.go('projects')}
      {...(tone ? { tone } : {})}
    />
  );
}

export type SettingsButtonProps = Toned & {
  /**
   * Where the button opens a menu (the web's developer settings): what a
   * press does, and whether the menu is open. Left out, it goes to the
   * Settings route through the shared navigator.
   */
  onSettings?: () => void;
  expanded?: boolean;
};

export function SettingsButton({
  onSettings,
  expanded,
  tone,
}: SettingsButtonProps) {
  const t = useT();
  const nav = useNavigator();
  return (
    <TitleBarButton
      icon='settings'
      label={
        expanded === undefined ? t('nav.settings') : t('editor.settingsMenu')
      }
      {...(expanded === undefined ? {} : { hint: t('nav.settings'), expanded })}
      onClick={onSettings ?? (() => nav.go('settings'))}
      {...(tone ? { tone } : {})}
    />
  );
}

const SAVE_STATE_LABEL: Record<DocumentSaveState, string> = {
  saving: 'editor.saving',
  unsaved: 'editor.unsaved',
  saved: 'editor.saved',
};

/** The web pill names each state in a colour of its own. */
const SAVE_STATE_WEB_CLASS: Record<DocumentSaveState, string> = {
  saved: 'bg-success text-success-foreground',
  saving: 'bg-info text-info-foreground',
  unsaved: 'bg-warning text-warning-foreground',
};

/*
  React Native: one pill for all three states, in the bar's own inverse ink.
  A `Text` does not inherit colour from the view around it, and the bar is
  `bg-primary`, which in this theme is the same red as `destructive`: a tint
  per state was either unreadable or red on red. The state is carried by the
  word.
*/
const SAVE_STATE_PILL = 'bg-primary-foreground/20 rounded-full px-2 py-0.5';
const SAVE_STATE_PILL_PLAIN = 'bg-foreground/10 rounded-full px-2 py-0.5';

export type SaveStatePillProps = Toned & { state: DocumentSaveState };

/**
 * The save state, as a pill. Three states rather than two: "saving" has to
 * be distinguishable from "saved", or a slow write looks like nothing
 * happened.
 */
export function SaveStatePill({
  state,
  tone = 'onPrimary',
}: SaveStatePillProps) {
  const t = useT();
  const label = t(SAVE_STATE_LABEL[state]);
  if (IS_WEB)
    return (
      <Region
        aria-label={t('editor.saveState', { state: label })}
        className={cn(
          'rounded-full px-2 py-0.5 text-xs font-medium',
          SAVE_STATE_WEB_CLASS[state]
        )}
      >
        <Text as='span' className='text-xs font-medium text-inherit'>
          {label}
        </Text>
      </Region>
    );
  return (
    <Box
      className={tone === 'onPrimary' ? SAVE_STATE_PILL : SAVE_STATE_PILL_PLAIN}
    >
      <Text
        className={
          tone === 'onPrimary'
            ? 'text-primary-foreground text-sm font-medium'
            : 'text-foreground text-sm font-medium'
        }
      >
        {label}
      </Text>
    </Box>
  );
}

export type TitleBarProps = {
  document: TitleBarDocument;
  onSave: () => void;
  onExport: () => void;
  /** An export is being written: the Export button spins and refuses. */
  exporting?: boolean;
  /**
   * Shows the keyboard shortcuts, over the score. Optional, so a holder
   * with no sheet to show offers no button for one.
   */
  onShortcuts?: () => void;
  /** Absent for a document with no project: a file has no versions on a server. */
  onSnapshots?: () => void;
  /** Prints. Absent on a build with no print service to talk to. */
  onPrint?: () => void;
  printing?: boolean;
};

/**
 * The whole bar as one row. Projects and Settings are shared routes: the bar
 * goes to them through the shared `useNavigator`, so they take no callback.
 */
export function TitleBar({
  document,
  onSave,
  onExport,
  exporting = false,
  onShortcuts,
  onSnapshots,
  onPrint,
  printing = false,
}: TitleBarProps) {
  return (
    <Box className='bg-primary flex flex-row items-center gap-1 px-2 py-1.5'>
      <TitleBarTitle document={document} />
      <TitleBarDocumentActions
        document={document}
        onSave={onSave}
        onExport={onExport}
        exporting={exporting}
        {...(onSnapshots ? { onSnapshots } : {})}
        {...(onPrint ? { onPrint } : {})}
        printing={printing}
      />

      {/* Pushes what follows to the right. */}
      <Box className='flex-1'>{null}</Box>

      <TitleBarAppActions {...(onShortcuts ? { onShortcuts } : {})} />
    </Box>
  );
}

/**
 * The document's name and its save state, both read from the store (a field
 * read once per render showed "Saved" until something else re-rendered the
 * bar).
 */
export function TitleBarTitle({
  document,
  tone = 'onPrimary',
}: Toned & { document: TitleBarDocument }) {
  const title = useStore(document.store, s => s.title ?? s.projectName ?? '');
  const saveState = useStore(document.store, s => s.saveState);
  return (
    <Box className='flex shrink flex-row items-center gap-1'>
      <ToneIcon name='music' tone={tone} />
      <Text
        className={
          tone === 'onPrimary'
            ? 'text-primary-foreground shrink px-1 text-lg font-medium'
            : 'text-foreground shrink px-1 text-lg font-medium'
        }
        numberOfLines={1}
      >
        {title}
      </Text>
      <SaveStatePill state={saveState} tone={tone} />
    </Box>
  );
}

export type TitleBarDocumentActionsProps = Pick<
  TitleBarProps,
  | 'document'
  | 'onSave'
  | 'onExport'
  | 'exporting'
  | 'onSnapshots'
  | 'onPrint'
  | 'printing'
>;

/**
 * What operates on the *document*: save, undo, redo, export, print,
 * snapshots. There is no Generate here: a whole new score is where a project
 * starts, and what an open project offers is Generate Again, on the
 * inspector's Score tab.
 */
export function TitleBarDocumentActions({
  document,
  onSave,
  onExport,
  exporting = false,
  onSnapshots,
  onPrint,
  printing = false,
  tone,
}: TitleBarDocumentActionsProps & Toned) {
  const toned = tone ? { tone } : {};
  return (
    <Box className='flex flex-row items-center gap-1'>
      <SaveButton store={document.store} onSave={onSave} {...toned} />
      <UndoButton store={document.store} {...toned} />
      <RedoButton store={document.store} {...toned} />
      <ExportButton onExport={onExport} exporting={exporting} {...toned} />
      {onPrint ? (
        <PrintButton onPrint={onPrint} disabled={printing} {...toned} />
      ) : null}
      {onSnapshots ? (
        <SnapshotsButton onSnapshots={onSnapshots} {...toned} />
      ) : null}
    </Box>
  );
}

export type TitleBarAppActionsProps = Pick<TitleBarProps, 'onShortcuts'>;

/**
 * The app's own actions, on the right. Help with this screen first, before
 * the ways out of it; then Projects, then Settings: one opens a document,
 * the other configures the app.
 */
export function TitleBarAppActions({
  onShortcuts,
  tone,
}: TitleBarAppActionsProps & Toned) {
  const toned = tone ? { tone } : {};
  return (
    <Box className='flex flex-row items-center gap-1'>
      {onShortcuts ? (
        <ShortcutsButton onShortcuts={onShortcuts} {...toned} />
      ) : null}
      <ProjectsButton {...toned} />
      <SettingsButton {...toned} />
    </Box>
  );
}

/**
 * The title-bar actions, grouped for the width in hand.
 *
 * With room (a tablet, a desktop) every control is shown. On a **phone** the
 * full-size (minimum-touch-target) buttons do not all fit, so only Save,
 * Undo and Redo stay on the bar and the rest (Export, Print, Snapshots,
 * Help, Projects and Settings) go behind one overflow "…".
 */
export function TitleBarActions({
  document,
  onSave,
  onExport,
  exporting = false,
  onSnapshots,
  onPrint,
  printing = false,
  onShortcuts,
  phone,
  tone,
}: TitleBarDocumentActionsProps &
  TitleBarAppActionsProps &
  Toned & { phone: boolean }) {
  const t = useT();
  const nav = useNavigator();
  const toned = tone ? { tone } : {};

  if (!phone) {
    return (
      <Box className='flex flex-row items-center gap-1'>
        <TitleBarDocumentActions
          document={document}
          onSave={onSave}
          onExport={onExport}
          exporting={exporting}
          {...(onSnapshots ? { onSnapshots } : {})}
          {...(onPrint ? { onPrint } : {})}
          printing={printing}
          {...toned}
        />
        <TitleBarAppActions
          {...(onShortcuts ? { onShortcuts } : {})}
          {...toned}
        />
      </Box>
    );
  }

  const overflow: OverflowAction[] = [
    { key: 'export', label: t('editor.export'), onClick: onExport },
    ...(onPrint
      ? [
          {
            key: 'print',
            label: t('editor.print'),
            onClick: onPrint,
            disabled: printing,
          },
        ]
      : []),
    ...(onSnapshots
      ? [
          {
            key: 'snapshots',
            label: t('snapshot.openTitle'),
            onClick: onSnapshots,
          },
        ]
      : []),
    ...(onShortcuts
      ? [
          {
            key: 'shortcuts',
            label: t('editor.keyboardShortcuts'),
            onClick: onShortcuts,
          },
        ]
      : []),
    {
      key: 'projects',
      label: t('nav.projects'),
      onClick: () => nav.go('projects'),
    },
    {
      key: 'settings',
      label: t('nav.settings'),
      onClick: () => nav.go('settings'),
    },
  ];

  return (
    <Box className='flex flex-row items-center gap-1'>
      <SaveButton store={document.store} onSave={onSave} {...toned} />
      <UndoButton store={document.store} {...toned} />
      <RedoButton store={document.store} {...toned} />
      <OverflowMenu actions={overflow} tone={tone ?? 'onPrimary'} />
    </Box>
  );
}
