/**
 * Keyboard-shortcut help dialog (spec §6), listing the exact shortcut table
 * `useEditorShortcuts` implements (spec §7). The rows are music_editing's
 * `SHORTCUTS`, which the documentation page shows too: a second copy is how
 * this one once fell six shortcuts behind the bindings.
 *
 * The one dialog with nothing to confirm, so it passes `actions={[]}` and
 * takes `FormModal`'s own top-bar close as its only control.
 *
 * `keys` is printed verbatim and is deliberately **not** translated: `Ctrl`,
 * `Shift` and `ArrowUp` are the names the keyboard uses, and a reader hunting
 * for a key does not want it renamed. The entries that describe a gesture
 * rather than a key carry `keysKey` instead.
 *
 * How the rows are laid out is the platform's. The web is a two-column table,
 * keys first in monospace, with alternatives (` / `) stacked one per line:
 * `Ctrl/Cmd+Home / Ctrl/Cmd+End` on one line sets the key column's width for
 * every row, which squeezed every description beside it into two and three
 * lines. React Native lists them under their groups, action first, the way a
 * settings list reads on a narrow screen.
 */
import {
  Box,
  Button,
  FormModal,
  Pressable,
  Text,
} from '@sudobility/ui/components';
import { SHORTCUTS, shortcutGroupLabelKey } from '@sudobility/music_editing';
import { SHORTCUT_GROUPS } from '@sudobility/music_types';
import { IS_WEB, Region } from '../controls';
import { useT } from '../host';

/**
 * The shortcuts under their groups, in the declared order, with a group that
 * has no rows left out rather than printed as an empty heading.
 */
export function shortcutSections() {
  return SHORTCUT_GROUPS.map(group => ({
    group,
    /*
      `shortcutGroupLabelKey`, never a template here: `shortcuts.<group>` is a
      key neither locale has, and so printed the key as every heading. The web
      docs page reads the same function.
    */
    titleKey: shortcutGroupLabelKey(group),
    rows: SHORTCUTS.filter(row => row.group === group),
  })).filter(section => section.rows.length > 0);
}

export type ShortcutHelpDialogProps = {
  open: boolean;
  onClose: () => void;
  /**
   * The active language (the web app's `useCurrentLanguage()`): with it the
   * dialog links to the shortcuts page of the docs, in a new tab, because
   * reading about the editor should not mean leaving the score open in it.
   */
  lang?: string;
  /**
   * Opens the docs the host's own way (a screen, on React Native). With it
   * the dialog offers a button instead of the link.
   */
  onOpenDocs?: () => void;
};

const CELL = 'border-b border-border py-1.5';
const LAST_CELL = 'py-1.5';

function ShortcutTable() {
  const t = useT();
  return (
    <Region
      role='table'
      aria-label={t('editor.keyboardShortcuts')}
      // `max-content`: the key column takes exactly the width of its widest
      // *line* and the description gets the rest.
      className='grid w-full grid-cols-[max-content_1fr]'
    >
      {SHORTCUTS.map((row, index) => {
        const cell = index === SHORTCUTS.length - 1 ? LAST_CELL : CELL;
        return (
          <Region key={row.keys ?? row.keysKey} role='row' className='contents'>
            <Region role='rowheader' className={`${cell} pr-6`}>
              {(row.keys ?? t(row.keysKey!)).split(' / ').map(line => (
                <Text
                  key={line}
                  as='div'
                  className='whitespace-nowrap font-mono text-sm font-normal text-foreground'
                >
                  {line}
                </Text>
              ))}
            </Region>
            <Region role='cell' className={cell}>
              <Text as='div' className='text-sm text-muted-foreground'>
                {t(row.actionKey)}
              </Text>
            </Region>
          </Region>
        );
      })}
    </Region>
  );
}

function ShortcutSections() {
  const t = useT();
  return (
    <>
      {shortcutSections().map(section => (
        <Box key={section.group}>
          <Text className='text-muted-foreground pt-3 pb-1 text-sm font-semibold uppercase'>
            {t(section.titleKey)}
          </Text>
          {section.rows.map((row, index) => (
            <Box
              key={`${row.actionKey}-${index}`}
              className='border-border/50 flex flex-row items-center justify-between gap-3 border-b py-2'
            >
              <Text className='text-foreground flex-1 text-base'>
                {t(row.actionKey)}
              </Text>
              <Text className='text-muted-foreground text-base'>
                {/* Either literal keys, or a translated description of a
                    gesture that is not a chord (a drag, say). */}
                {row.keys ?? (row.keysKey ? t(row.keysKey) : '')}
              </Text>
            </Box>
          ))}
        </Box>
      ))}
    </>
  );
}

export function ShortcutHelpDialog({
  open,
  onClose,
  lang,
  onOpenDocs,
}: ShortcutHelpDialogProps) {
  const t = useT();
  const docsLabel = t(
    'editor.shortcutsInDocs',
    'Keyboard shortcuts in the docs'
  );
  /*
    The dialog is the quick answer; the documentation is the long one.
  */
  const docs = onOpenDocs ? (
    <Button variant='outline' onClick={onOpenDocs}>
      {docsLabel}
    </Button>
  ) : lang !== undefined ? (
    <Pressable
      href={`/${lang}/docs/shortcuts`}
      target='_blank'
      className='mt-4 inline-block'
    >
      <Text as='span' className='text-sm text-primary underline'>
        {docsLabel}
      </Text>
    </Pressable>
  ) : null;
  return (
    <FormModal
      open={open}
      title={t('editor.keyboardShortcuts')}
      onClose={onClose}
      {...(IS_WEB ? { size: 'large' as const } : {})}
      closeAriaLabel={IS_WEB ? t('common.close') : t('common.closeDialog')}
      // No bottom bar: there is nothing to confirm, and a Close would
      // duplicate the × the shell carries.
      actions={[]}
    >
      {IS_WEB ? (
        <>
          <ShortcutTable />
          {docs}
        </>
      ) : (
        <Box className='flex flex-col gap-2 p-1'>
          <ShortcutSections />
          {docs}
        </Box>
      )}
    </FormModal>
  );
}
