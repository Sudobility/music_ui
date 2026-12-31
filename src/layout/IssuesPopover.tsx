/**
 * The status bar's validation issues, for a host with a pointer: a count
 * badge that raises a panel listing them. Pressing an issue selects what it
 * is about (the note, else the bar, else the track) and closes the panel;
 * "Fix all" repairs every issue that has an unambiguous repair, in one
 * undoable step, and says what actually left the list.
 *
 * The web status bar's control (`StatusBar issues=`). React Native's is the
 * line of text over `IssuesSheet`, which a touch screen reads better than an
 * anchored panel.
 */
import { Box, Button, Pressable, Text } from '@sudobility/ui/components';
import type { EditingStoreApi } from '@sudobility/music_editing';
import {
  repairAllIssues,
  repairIssuesOutcome,
} from '@sudobility/music_editing';
import { findEvent, findMeasure, findTrack } from '@sudobility/music_types';
import type { ValidationIssue } from '@sudobility/music_types';
import { useT } from '../host';
import { BAR_PANEL_UP_CLASS, BarMenuAnchor, useBarMenu } from './bar-menu';

type IssuesStore = EditingStoreApi<any>;

export type IssuesPopoverProps = {
  /** The document's store: its issues are read and repaired through it. */
  store: IssuesStore;
  /**
   * A job owns the score: a repair is an edit and would be refused, so the
   * button says so rather than doing nothing. (While the transport plays it
   * is disabled as well, from the store.)
   */
  locked?: boolean;
};

const COUNT_ERROR_CLASS =
  'inline-flex min-w-[18px] flex-row items-center justify-center rounded-full bg-destructive px-1 text-[10px] font-semibold text-destructive-foreground';
const COUNT_WARNING_CLASS =
  'inline-flex min-w-[18px] flex-row items-center justify-center rounded-full bg-warning px-1 text-[10px] font-semibold text-warning-foreground';
const SEVERITY_ERROR_CLASS =
  'mr-1 inline-block rounded-full bg-destructive px-2 py-0.5 text-xs font-medium text-destructive-foreground';
const SEVERITY_WARNING_CLASS =
  'mr-1 inline-block rounded-full bg-warning px-2 py-0.5 text-xs font-medium text-warning-foreground';

export function IssuesPopover({ store, locked = false }: IssuesPopoverProps) {
  const t = useT();
  const issues: readonly ValidationIssue[] = store(s => s.validationIssues);
  // Transport state only: it changes on a transition, not per position
  // report, so it is safe to read here.
  const playing = store(s => s.state) === 'playing';
  const menu = useBarMenu('issues');
  const errors = issues.filter(i => i.severity === 'error').length;

  const navigateToIssue = (issue: ValidationIssue): void => {
    const state = store.getState();
    const score = state.score;
    if (!score) return;
    if (issue.objectId && findEvent(score, issue.objectId)) {
      state.setSelection({
        eventIds: [issue.objectId],
        measureIds: [],
        trackIds: [],
      });
    } else if (issue.measureId && findMeasure(score, issue.measureId)) {
      state.selectMeasures([issue.measureId]);
    } else if (issue.trackId && findTrack(score, issue.trackId)) {
      state.selectTrack(issue.trackId);
    }
    // The selection is what navigates: the score view follows it.
    menu.setOpen(false);
  };

  /*
    The toast reports what actually left the list rather than what was
    attempted: several rules (how many notes sound at once, most obviously)
    have no repair that is not a guess about the music.
  */
  const fixIssues = (): void => {
    const outcome = repairIssuesOutcome(
      repairAllIssues(store, t('editor.fixIssues'))
    );
    store.getState().pushToast({
      message: t(outcome.messageKey, outcome.params),
      severity: outcome.severity,
    });
    if (outcome.close) menu.setOpen(false);
  };

  return (
    <BarMenuAnchor menu={menu}>
      <Button
        type='button'
        variant='ghost'
        aria-label={t('editor.validationIssues')}
        onClick={menu.toggle}
        disabled={issues.length === 0}
        className='gap-1.5 px-2 py-1 text-xs'
      >
        <Text as='span' className='text-xs font-medium text-inherit'>
          {t('editor.issues')}
        </Text>
        <Text
          as='span'
          className={errors > 0 ? COUNT_ERROR_CLASS : COUNT_WARNING_CLASS}
        >
          {String(issues.length)}
        </Text>
      </Button>
      {menu.open ? (
        <Box className={BAR_PANEL_UP_CLASS}>
          <Box role='list' aria-label={t('editor.validationList')}>
            {issues.length === 0 ? (
              <Text as='p' className='p-1 text-sm text-muted-foreground'>
                {t('editor.noIssues')}
              </Text>
            ) : null}
            {issues.map((issue, i) => (
              <Box
                key={`${issue.code}-${issue.objectId ?? issue.measureId ?? issue.trackId ?? i}`}
                role='listitem'
                // On the row, so a press anywhere in it navigates; the button
                // inside is what the keyboard reaches, and its press bubbles
                // here.
                onClick={() => navigateToIssue(issue)}
              >
                <Pressable className='block w-full rounded p-1 text-left hover:bg-accent hover:text-accent-foreground focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-primary'>
                  <Text
                    as='span'
                    className={
                      issue.severity === 'error'
                        ? SEVERITY_ERROR_CLASS
                        : SEVERITY_WARNING_CLASS
                    }
                  >
                    {issue.severity}
                  </Text>
                  <Text as='span' className='text-sm text-foreground'>
                    {issue.message}
                  </Text>
                </Pressable>
              </Box>
            ))}
          </Box>
          {/*
            Pinned under the list rather than above it: the reader scrolls
            the issues, decides, and the action is where their eye ends up.
          */}
          {issues.length > 0 ? (
            <Box className='sticky bottom-0 mt-1 border-t border-border bg-card p-1'>
              <Button
                type='button'
                variant='primary'
                className='w-full justify-center px-2 py-1 text-xs'
                title={t('editor.fixIssuesTitle')}
                // A repair is an edit, refused while the transport plays and
                // while a job owns the project. Disabled for both, so the
                // button never looks live and does nothing.
                disabled={playing || locked}
                onClick={fixIssues}
              >
                {t('editor.fixIssues')}
              </Button>
            </Box>
          ) : null}
        </Box>
      ) : null}
    </BarMenuAnchor>
  );
}
