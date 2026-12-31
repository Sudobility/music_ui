/**
 * The editor's app bar: one component for the web app and the React Native
 * apps, arranged per platform from the shared title-bar controls
 * (`./TitleBar`).
 *
 * - **Web**: the way back, the project's title (pressed, it becomes a field
 *   that renames the project), the save state, Save / Undo / Redo, the
 *   snapshots menu, Print, the export menu; then, pushed right, the host's
 *   badge (credits), the theme menu, the documentation link, the keyboard
 *   shortcuts and the settings menu.
 * - **React Native**: `TitleBar`'s row (title, save state, the document's
 *   actions; then help, Projects, Settings), where there is neither a menu
 *   bar nor a native header to carry it (the layout leaves the bar out
 *   there).
 *
 * Whether a control opens a menu or acts directly is the host's, by props:
 * `exportMenu` / `snapshotsMenu` make the button a menu trigger (the web
 * hands the formats and the snapshot commands); without them it calls
 * `onExport` / `onSnapshots` (React Native raises its sheets). `themeMenu`,
 * `docsHref`, `developer`, `badge` and `onRename` add what only a host that
 * passes them has.
 */
import { useState, type ReactNode } from 'react';
import { useStore } from 'zustand';
import {
  Box,
  Checkbox,
  Input,
  Pressable,
  Text,
  Tooltip,
} from '@sudobility/ui/components';
import { useT } from '../host';
import { SunMoonIcon } from '../icons/index';
import { ToneIcon } from '../icons/ToneIcon';
import { IS_WEB, IconButton } from '../controls';
import {
  BarMenu,
  BarMenuAnchor,
  BarMenuItem,
  useBarMenu,
  type BarMenuEntry,
} from './bar-menu';
import {
  ExportButton,
  PrintButton,
  ProjectsButton,
  RedoButton,
  SaveButton,
  SaveStatePill,
  SettingsButton,
  ShortcutsButton,
  SnapshotsButton,
  TitleBar,
  UndoButton,
  type TitleBarStore,
} from './TitleBar';

export type AppBarDeveloper = {
  /** Developer mode is on. */
  enabled: boolean;
  onToggle: () => void;
  /** Opens the developer settings; offered only while the mode is on. */
  onOpenSettings: () => void;
};

export type AppBarProps = {
  /** The document's store: its name, save state and history are read. */
  store: TitleBarStore;
  onSave: () => void;
  /**
   * A save is being written. Left out, the store's own save state (any write
   * in flight spins the button).
   */
  saving?: boolean;
  /**
   * Undo and redo are refused. Left out, the store's own two conditions
   * (the transport plays, a job owns the score).
   */
  historyLocked?: boolean;
  /**
   * Renames the project: the title becomes a button that opens a field.
   * Left out, the title is plain text.
   */
  onRename?: (name: string) => void;
  /** Export, as a direct action (a host that raises its own sheet). */
  onExport?: () => void;
  /** Export, as a menu of formats. */
  exportMenu?: readonly BarMenuEntry[];
  exporting?: boolean;
  /**
   * Snapshots. With `snapshotsMenu` it is called as the menu is toggled (the
   * history is fetched then); without, it is the action itself. Left out
   * with no menu, there is no button: a file has no versions on a server.
   */
  onSnapshots?: () => void;
  snapshotsMenu?: readonly BarMenuEntry[];
  /** Prints. Absent on a build with no print service to talk to. */
  onPrint?: () => void;
  /** Print is not on offer right now: nothing to print, or pages rendering. */
  printDisabled?: boolean;
  /** The keyboard shortcuts. Absent where the holder has nothing to show. */
  onShortcuts?: () => void;
  /** The host's own badge before the app actions (the credit balance). */
  badge?: ReactNode;
  /** The theme modes, the one in use `selected`. */
  themeMenu?: readonly BarMenuEntry[];
  /** The documentation, opened in a new tab / the browser. */
  docsHref?: string;
  /**
   * Makes Settings a menu holding the developer mode switch and the
   * developer settings. Left out, Settings goes to its route.
   */
  developer?: AppBarDeveloper;
};

/** An icon-only link on the accent-filled bar, sized as its buttons are. */
const ICON_LINK_CLASS =
  'inline-flex h-8 min-h-8 w-8 shrink-0 flex-row items-center justify-center rounded-md p-0 text-sm leading-none text-inherit hover:bg-primary-foreground/10';

const TITLE_BUTTON_CLASS =
  'rounded-md border-none bg-transparent px-1 py-0.5 hover:bg-primary-foreground/10';
const TITLE_TEXT_CLASS = 'text-lg font-medium text-inherit';
/*
  The field takes the bar's ink and a rule under it, not the library field's
  box: every part of that box is stated away.
*/
const TITLE_FIELD_CLASS =
  'h-auto min-h-0 w-auto rounded-none border-0 border-b border-current bg-transparent px-1 py-0.5 text-lg font-medium text-inherit shadow-none outline-none ring-0 focus:border-current focus:outline-none focus:ring-0 focus:ring-offset-0 focus-visible:ring-0 dark:border-current dark:bg-transparent dark:text-inherit dark:focus:border-current';

export function AppBar(props: AppBarProps) {
  const {
    store,
    onSave,
    onExport,
    exporting = false,
    onSnapshots,
    snapshotsMenu,
    onPrint,
    printDisabled = false,
    onShortcuts,
  } = props;
  if (IS_WEB) return <MenuBarRow {...props} />;
  return (
    <TitleBar
      document={{ store }}
      onSave={onSave}
      onExport={onExport ?? NOTHING}
      exporting={exporting}
      {...(onShortcuts ? { onShortcuts } : {})}
      {...(onSnapshots && !snapshotsMenu ? { onSnapshots } : {})}
      {...(onPrint ? { onPrint } : {})}
      printing={printDisabled}
    />
  );
}

const NOTHING = (): void => undefined;

/** The web's row: the title and the menus around the shared controls. */
function MenuBarRow({
  store,
  onSave,
  saving,
  historyLocked,
  onRename,
  onExport,
  exportMenu,
  exporting = false,
  onSnapshots,
  snapshotsMenu,
  onPrint,
  printDisabled = false,
  onShortcuts,
  badge,
  themeMenu,
  docsHref,
  developer,
}: AppBarProps) {
  const t = useT();
  const saveState = useStore(store, s => s.saveState);
  const snapshots = useBarMenu('snapshots');
  const exports = useBarMenu('export');
  const theme = useBarMenu('theme');
  const settings = useBarMenu('settings');

  return (
    <Box as='header' className='bg-primary text-primary-foreground'>
      <Box className='flex flex-row items-center gap-1 px-2 py-1.5'>
        <ProjectsButton />

        <AppBarTitle store={store} {...(onRename ? { onRename } : {})} />

        <SaveStatePill state={saveState} />

        <SaveButton
          store={store}
          onSave={onSave}
          {...(saving === undefined ? {} : { saving })}
        />
        <UndoButton
          store={store}
          {...(historyLocked === undefined ? {} : { locked: historyLocked })}
        />
        <RedoButton
          store={store}
          {...(historyLocked === undefined ? {} : { locked: historyLocked })}
        />

        {snapshotsMenu ? (
          <BarMenuAnchor menu={snapshots}>
            <SnapshotsButton
              expanded={snapshots.open}
              onSnapshots={() => {
                snapshots.toggle();
                onSnapshots?.();
              }}
            />
            {snapshots.open ? (
              <BarMenu align='left'>
                {snapshotsMenu.map(({ key, onClick, ...entry }) => (
                  <BarMenuItem
                    key={key}
                    {...entry}
                    onClick={() => {
                      snapshots.setOpen(false);
                      onClick();
                    }}
                  />
                ))}
              </BarMenu>
            ) : null}
          </BarMenuAnchor>
        ) : onSnapshots ? (
          <SnapshotsButton onSnapshots={onSnapshots} />
        ) : null}

        {onPrint ? (
          <PrintButton disabled={printDisabled} onPrint={onPrint} />
        ) : null}

        {exportMenu ? (
          <BarMenuAnchor menu={exports}>
            <ExportButton
              expanded={exports.open}
              exporting={exporting}
              onExport={exports.toggle}
            />
            {exports.open ? (
              <BarMenu align='left'>
                {exportMenu.map(({ key, onClick, ...entry }) => (
                  <BarMenuItem
                    key={key}
                    {...entry}
                    onClick={() => {
                      exports.setOpen(false);
                      onClick();
                    }}
                  />
                ))}
              </BarMenu>
            ) : null}
          </BarMenuAnchor>
        ) : onExport ? (
          <ExportButton exporting={exporting} onExport={onExport} />
        ) : null}

        <Box className='flex-1'>{null}</Box>

        {/* Its own subscriber: a balance changes on every generation, and
            reading it in the bar would re-render the bar with it. */}
        {badge}

        {themeMenu ? (
          <BarMenuAnchor menu={theme}>
            <IconButton
              surface='primary'
              label={t('editor.themeMenu')}
              hint={t('settings.theme')}
              tooltipPlacement='bottom'
              expanded={theme.open}
              onClick={theme.toggle}
            >
              <SunMoonIcon />
            </IconButton>
            {theme.open ? (
              <BarMenu align='right'>
                {themeMenu.map(({ key, onClick, ...entry }) => (
                  <BarMenuItem
                    key={key}
                    {...entry}
                    onClick={() => {
                      onClick();
                      theme.setOpen(false);
                    }}
                  />
                ))}
              </BarMenu>
            ) : null}
          </BarMenuAnchor>
        ) : null}

        {/*
          The documentation, in a NEW TAB. The editor hides the site's top
          bar, so the docs are otherwise unreachable from the one place a
          reader most wants them: mid-edit, wondering which key does what. A
          new tab because leaving the editor would mean leaving the score.
          (`Pressable` adds the `rel` a target-blank link must have.)
        */}
        {docsHref ? (
          <Tooltip placement='bottom' content={t('nav.docs')}>
            <Pressable
              href={docsHref}
              target='_blank'
              aria-label={t('editor.openDocs')}
              className={ICON_LINK_CLASS}
            >
              <ToneIcon name='docs' />
            </Pressable>
          </Tooltip>
        ) : null}

        {onShortcuts ? <ShortcutsButton onShortcuts={onShortcuts} /> : null}

        {developer ? (
          <BarMenuAnchor menu={settings}>
            <SettingsButton
              expanded={settings.open}
              onSettings={settings.toggle}
            />
            {settings.open ? (
              <BarMenu align='right'>
                {/* A real checkbox under the row's label: pressing either
                    switches the mode, and the menu stays open to show it. */}
                <Box role='menuitem' className='px-3 py-1.5'>
                  <Checkbox
                    size='sm'
                    checked={developer.enabled}
                    onChange={developer.onToggle}
                    label={t('settings.developerMode')}
                    aria-label={t('editor.developerMode')}
                    className='flex w-full'
                  />
                </Box>
                <BarMenuItem
                  label={t('editor.developerSettings')}
                  disabled={!developer.enabled}
                  onClick={() => {
                    settings.setOpen(false);
                    developer.onOpenSettings();
                  }}
                />
              </BarMenu>
            ) : null}
          </BarMenuAnchor>
        ) : (
          <SettingsButton />
        )}
      </Box>
    </Box>
  );
}

/**
 * The project's title. With `onRename`, a button that becomes a field:
 * Enter or leaving the field commits a changed, non-blank name; Escape
 * abandons it.
 */
function AppBarTitle({
  store,
  onRename,
}: {
  store: TitleBarStore;
  onRename?: (name: string) => void;
}) {
  const t = useT();
  const name = useStore(store, s => s.projectName ?? s.title ?? '');
  const [draft, setDraft] = useState<string | null>(null);

  if (!onRename) {
    return (
      <Text as='span' className='px-1 py-0.5 text-lg font-medium text-inherit'>
        {name || t('editor.untitledProject')}
      </Text>
    );
  }

  const commit = (): void => {
    if (draft !== null && draft.trim() !== '' && draft !== name) {
      onRename(draft.trim());
    }
    setDraft(null);
  };

  if (draft !== null) {
    return (
      <Input
        value={draft}
        autoFocus
        aria-label={t('editor.projectTitle')}
        onChange={e => setDraft(e.target.value)}
        onBlur={commit}
        onKeyDown={e => {
          if (e.key === 'Enter') commit();
          else if (e.key === 'Escape') setDraft(null);
        }}
        className={TITLE_FIELD_CLASS}
      />
    );
  }
  return (
    <Pressable
      onClick={() => setDraft(name)}
      aria-label={t('editor.editProjectTitle')}
      className={TITLE_BUTTON_CLASS}
    >
      <Text as='span' className={TITLE_TEXT_CLASS}>
        {name || t('editor.untitledProject')}
      </Text>
    </Pressable>
  );
}
