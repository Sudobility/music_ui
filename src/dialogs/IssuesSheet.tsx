/**
 * What is wrong with the score, and what can be put right automatically.
 *
 * The issues themselves come from `validateScore`, which the store recomputes
 * on every change: a bar that does not add up, a note past the last barline, a
 * chord thicker than the instrument can play. Nothing here decides what an
 * issue is.
 *
 * **Fix all reports what actually left the list, not what was attempted.**
 * Several rules (how many notes sound at once, most obviously) have no repair
 * that is not a guess about the music, so "fixed everything" over a list that
 * still has entries in it is a lie the reader can see. `repairAllIssues`
 * answers with both numbers for exactly that reason, and does the whole sweep
 * as one undoable step.
 *
 * **What those numbers mean is music_editing's `repairIssuesOutcome`**: which
 * sentence the toast reads, and whether the list closes. The toast goes
 * through the document store's `pushToast`, which reaches the app's one queue
 * whichever tab raised it.
 *
 * **An issue is a place in the score, and pressing it goes there**, on three
 * ids in order: the note the issue names if it is still there, else its bar,
 * else its track; then the list closes so the selection it just made is
 * visible.
 *
 * **Fix all is refused while the score is locked** (playing, or owned by a
 * job): a repair is a content edit the store would decline, so the button
 * says so rather than ending in a "fixed nothing" toast.
 */
import { useStore } from 'zustand';
import { Box, FormModal, Pressable, Text } from '@sudobility/ui/components';
import {
  repairAllIssues,
  repairIssuesOutcome,
  selectEditLocked,
} from '@sudobility/music_editing';
import type { DocumentStore } from '@sudobility/music_lib';
import { findEvent, findMeasure, findTrack } from '@sudobility/music_types';
import type { ValidationIssue } from '@sudobility/music_types';
import { useT } from '../host';

export type IssuesSheetProps = {
  open: boolean;
  /** The document whose issues these are: only its store is read. */
  document: { readonly store: DocumentStore };
  onClose: () => void;
};

export function IssuesSheet({ open, document, onClose }: IssuesSheetProps) {
  const t = useT();
  const issues = useStore(document.store, s => s.validationIssues);
  // Both locks: the transport playing, and a job owning the score.
  const locked = useStore(
    document.store,
    s => selectEditLocked(s) || s.editLocked
  );

  const navigateToIssue = (issue: ValidationIssue): void => {
    const state = document.store.getState();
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
    onClose();
  };

  return (
    <FormModal
      open={open}
      title={t('editor.validationIssues')}
      onClose={onClose}
      closeAriaLabel={t('common.closeDialog')}
      actions={[
        { label: t('common.cancel'), onClick: onClose, variant: 'ghost' },
        {
          label: t('editor.fixIssues'),
          onClick: () => {
            const outcome = repairIssuesOutcome(
              repairAllIssues(document.store, t('editor.fixIssues'))
            );
            document.store.getState().pushToast({
              message: t(outcome.messageKey, outcome.params),
              severity: outcome.severity,
            });
            // Closed only when the list is actually empty: leaving it open
            // over what could not be repaired is what tells the reader there
            // is still something here that needs a decision.
            if (outcome.close) onClose();
          },
          disabled: issues.length === 0 || locked,
        },
      ]}
    >
      <Box className='flex flex-col gap-2'>
        {issues.length === 0 ? (
          <Text className='text-muted-foreground text-base'>
            {t('editor.noIssues')}
          </Text>
        ) : (
          issues.map((issue, index) => (
            <Pressable
              key={`${issue.code}-${index}`}
              aria-label={issue.message}
              onClick={() => navigateToIssue(issue)}
            >
              <Text
                className={
                  issue.severity === 'error'
                    ? 'text-destructive text-base'
                    : 'text-foreground text-base'
                }
              >
                {issue.message}
              </Text>
            </Pressable>
          ))
        )}
      </Box>
    </FormModal>
  );
}
