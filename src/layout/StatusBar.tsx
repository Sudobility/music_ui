/**
 * The bottom status strip: what is selected on the left, the validation
 * issues on the right. Same content and order on the web and on React Native.
 *
 * The left half is the one thing a status strip is for, what you have
 * selected, read with music_types' `selectionSummaryLabel` on both platforms
 * (the track's name is already painted beside every system).
 *
 * The issue count is the one control here that does anything, and this is the
 * right place for it: an issue is something the score *has*. How the issues
 * are shown is each host's: by default a sheet (`IssuesSheet`), opened from a
 * line of text that says nothing at all while the score is clean; a host with
 * a pointer passes its own control as `issues` (the web's count badge over an
 * anchored popover).
 */
import { useState, type ReactNode } from 'react';
import { useStore } from 'zustand';
import type { StoreApi } from 'zustand';
import { UI_PLATFORM } from '@sudobility/ui';
import { Box, Pressable, Text } from '@sudobility/ui/components';
import { selectionSummaryLabel } from '@sudobility/music_types';
import type { LibraryCopy } from '@sudobility/music_types';
import { useT } from '../host';
import { IS_WEB, Region } from '../controls';
import { IssuesSheet } from '../dialogs';
import type { IssuesSheetProps } from '../dialogs';

type SelectionArgs = Parameters<typeof selectionSummaryLabel>;

/** What the strip reads of a store. */
export type StatusBarState = {
  selection: SelectionArgs[0];
  selectionRegenerated: SelectionArgs[2];
  validationIssues: readonly { severity: string }[];
};

export type StatusBarStore = Pick<
  StoreApi<StatusBarState>,
  'getState' | 'getInitialState' | 'subscribe'
>;

export type StatusBarProps = {
  /**
   * The document whose selection and issues these are. A host that passes no
   * `issues` control passes a document store, which the sheet repairs
   * through.
   */
  document: { readonly store: StatusBarStore };
  /** The host's localized library copy, for the selection summary. */
  libraryCopy: LibraryCopy;
  /** The host's own issues control, in place of the line and its sheet. */
  issues?: ReactNode;
};

/*
  The issues line is a bare run of text, so its drawn size is the text's. The
  touch target is brought to the platform's minimum (44pt; 48dp on Android)
  around it without moving anything: padding out, the same margin back in.
*/
const ISSUES_TARGET =
  UI_PLATFORM === 'android' ? '-m-6 p-6' : '-m-[22px] p-[22px]';

export function StatusBar({ document, libraryCopy, issues }: StatusBarProps) {
  const t = useT();
  const selection = useStore(document.store, s => s.selection);
  const regenerated = useStore(document.store, s => s.selectionRegenerated);
  const summary = selectionSummaryLabel(
    selection,
    libraryCopy.selection(),
    regenerated
  );
  return (
    <Region
      {...(IS_WEB
        ? { role: 'status' as const, 'aria-label': t('editor.statusBar') }
        : {})}
      className={
        IS_WEB
          ? 'flex flex-row items-center gap-4 border-t border-border px-4 py-1'
          : 'bg-card flex flex-row items-center gap-3 px-3 py-1'
      }
    >
      <Text
        {...(IS_WEB ? { as: 'span' as const } : { numberOfLines: 1 })}
        className={
          IS_WEB
            ? 'text-xs text-muted-foreground'
            : 'text-muted-foreground text-sm'
        }
      >
        {summary}
      </Text>
      <Box className='flex-1'>{null}</Box>
      {issues === undefined ? (
        <IssuesLine document={document as IssuesLineDocument} />
      ) : (
        issues
      )}
    </Region>
  );
}

/** "3 issues", opening the sheet; nothing while the score is clean. */
type IssuesLineDocument = IssuesSheetProps['document'];

function IssuesLine({ document }: { document: IssuesLineDocument }) {
  const t = useT();
  const issues = useStore(document.store, s => s.validationIssues);
  const errors = issues.filter(i => i.severity === 'error').length;
  const [open, setOpen] = useState(false);
  return (
    <>
      {issues.length > 0 ? (
        <Pressable
          aria-label={t('editor.validationIssues')}
          onClick={() => setOpen(true)}
          className={IS_WEB ? '' : ISSUES_TARGET}
        >
          <Text
            className={
              errors > 0
                ? 'text-destructive text-sm'
                : 'text-muted-foreground text-sm'
            }
          >
            {t('editor.issues', { count: issues.length })}
          </Text>
        </Pressable>
      ) : null}
      <IssuesSheet
        open={open}
        document={document}
        onClose={() => setOpen(false)}
      />
    </>
  );
}
