/**
 * The Replace button each tab carries.
 *
 * Disabled unless `canReplace` says so: there is a region to replace for that
 * scope (`replacementRegion`, the same region the job will use) and the
 * transport is not playing, since the result is written into the score.
 *
 * Two ways to answer a press, because the apps present the form differently:
 *
 * - `onOpenReplace(scope)`: the app presents the Replace form itself (the
 *   React Native apps raise it as their own sheet, above the inspector's).
 * - otherwise the button opens `ReplaceMusicDialog` here and `onReplace`
 *   starts the job; the dialog stays open, its button spinning, until the
 *   returned promise settles. On the web the button renders even with
 *   neither, as it always has (it opens the dialog and submitting does
 *   nothing); on React Native a button with nothing behind it is left out.
 */
import { useState } from 'react';
import { Button } from '@sudobility/ui/components';
import { canReplace, selectActiveTrackId } from '@sudobility/music_editing';
import { estimateReplacementCredits } from '@sudobility/music_lib';
import { findTrack, replacementRegion } from '@sudobility/music_types';
import type { ReplaceScope, ReplaceSubmission } from '@sudobility/music_types';
import { IS_WEB } from '../controls';
import { ReplaceMusicDialog } from '../generation';
import type { ReplaceMusicDialogProps } from '../generation';
import { usePendingAction } from '../hooks/usePendingAction';
import type { InspectorStore } from './shared';

/** Starts a Replace job; resolves once the server has accepted (or refused) it. */
export type ReplaceHandler = (
  scope: ReplaceScope,
  submission: ReplaceSubmission
) => void | Promise<void>;

/** Asks the app to present its own Replace form for this scope. */
export type OpenReplaceHandler = (scope: ReplaceScope) => void;

export type ReplaceProps = {
  onReplace?: ReplaceHandler;
  onOpenReplace?: OpenReplaceHandler;
};

export function ReplaceButton({
  store,
  scope,
  label,
  onReplace,
  onOpenReplace,
}: ReplaceProps & {
  store: InspectorStore;
  scope: ReplaceScope;
  label: string;
}) {
  const available = store(s => canReplace(s, scope));
  const [open, setOpen] = useState(false);

  if (!IS_WEB && !onReplace && !onOpenReplace) return null;

  return (
    <>
      <Button
        type='button'
        variant={IS_WEB ? 'outline' : 'secondary'}
        disabled={!available}
        onClick={() => (onOpenReplace ? onOpenReplace(scope) : setOpen(true))}
        {...(IS_WEB
          ? { className: 'w-full px-3 py-1.5 text-sm' }
          : { 'aria-label': label })}
      >
        {label}
      </Button>
      {onOpenReplace ? null : (
        <ReplaceForm
          store={store}
          scope={scope}
          open={open}
          onClose={() => setOpen(false)}
          {...(onReplace ? { onReplace } : {})}
        />
      )}
    </>
  );
}

/** The Replace dialog over this scope's region, held open while the job starts. */
function ReplaceForm({
  store,
  scope,
  open,
  onClose,
  onReplace,
}: {
  store: InspectorStore;
  scope: ReplaceScope;
  open: boolean;
  onClose: () => void;
  onReplace?: ReplaceHandler;
}) {
  const [submitting, runSubmit] = usePendingAction();
  const score = store(s => s.score);
  const selection = store(s => s.selection);
  const activeTrackId = store(selectActiveTrackId);

  const region = score
    ? replacementRegion(score, selection, activeTrackId, scope)
    : null;
  const trackId =
    region?.range.trackIds.length === 1 ? region.range.trackIds[0] : undefined;
  const trackLabel =
    score && trackId
      ? (findTrack(score, trackId)?.name ?? undefined)
      : undefined;

  return (
    <ReplaceMusicDialog
      open={open}
      scope={scope}
      region={region}
      /*
        Where the model preference lives: the web's editor store is the one
        this panel was given. A React Native document store holds none, so the
        dialog falls back to its own default there.
      */
      {...(IS_WEB
        ? { store: store as unknown as ReplaceMusicDialogProps['store'] }
        : {})}
      estimatedCredits={
        score && region ? estimateReplacementCredits(score, region) : 0
      }
      {...(trackLabel === undefined ? {} : { trackLabel })}
      submitting={submitting}
      onClose={onClose}
      onSubmit={submission =>
        void runSubmit(async () => {
          await onReplace?.(scope, submission);
          onClose();
        })
      }
    />
  );
}
