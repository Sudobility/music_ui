/**
 * The two snapshot dialogs.
 *
 * Creating is cheap and safe. Opening is destructive to the live project, so
 * it carries a warning *and* a one-press way to keep the work first: the
 * destructive path always has a non-destructive escape.
 *
 * **History is a tree, not a list.** Every snapshot has a `parentId` and the
 * live project carries a `parentSnapshotId`, so opening v1 while v2 exists
 * branches: v2 survives, and the next snapshot is v1's child. `snapshotTree`
 * in music_types computes the shape; `./SnapshotTree` draws it (a
 * flowchart on the web, an indented list on a phone).
 */
import { useEffect, useId, useState } from 'react';
import { Box, FormModal, Input, Text } from '@sudobility/ui/components';
import {
  publishNamesProblem,
  suggestedPublicName,
} from '@sudobility/music_client';
import { LIVE_NODE_ID } from '@sudobility/music_types';
import type { TreeNode } from '@sudobility/music_types';
import { IS_WEB } from '../controls';
import { useT } from '../host';
import { SnapshotTree } from './SnapshotTree';
import { AS_TYPED_INPUT_CLASS, Field, Toggle } from './fields';

export type CreateSnapshotDialogProps = {
  open: boolean;
  /** How many snapshots the project already has, for the default name. */
  snapshotCount: number;
  /** Half of the suggested public title; the snapshot name is the other half. */
  projectName: string;
  /** The name this user last published under, pre-filled when publishing. */
  defaultPublisherName?: string;
  onCreate: (name: string, publisherName?: string, publicName?: string) => void;
  onClose: () => void;
  /**
   * True while the snapshot is being created: Create spins and the dialog
   * stays open, every way out of it refused, until the server has answered.
   */
  creating?: boolean;
};

function ignore(): void {}

export function CreateSnapshotDialog({
  open,
  snapshotCount,
  projectName,
  defaultPublisherName,
  onCreate,
  onClose,
  creating = false,
}: CreateSnapshotDialogProps) {
  const t = useT();
  const fieldId = useId();
  // Global creation order, not per-branch: "Version 4" off "Version 2" reads
  // better than "Version 2.1.1".
  const suggested = t('snapshot.defaultName', { number: snapshotCount + 1 });
  const [name, setName] = useState(suggested);
  const [publish, setPublish] = useState(false);
  const [publisherName, setPublisherName] = useState(
    defaultPublisherName ?? ''
  );
  // Linked until touched: the suggestion follows the snapshot name while it is
  // still a suggestion, and stops the moment somebody writes their own title.
  // Storing the *override* rather than the value is what makes that one state
  // instead of a value plus a flag that can disagree with it.
  const [publicNameOverride, setPublicNameOverride] = useState<string | null>(
    null
  );
  const [copyrightConfirmed, setCopyrightConfirmed] = useState(false);

  // Re-suggest whenever the dialog reopens; the count has usually moved.
  useEffect(() => {
    if (open) {
      setName(suggested);
      setPublish(false);
      setPublisherName(defaultPublisherName ?? '');
      setPublicNameOverride(null);
      setCopyrightConfirmed(false);
    }
  }, [open, suggested, defaultPublisherName]);

  const trimmed = name.trim();
  // music_client's rule: project then snapshot name ("Song Version 2"), a
  // blank half dropped.
  const publicName =
    publicNameOverride ?? suggestedPublicName(projectName, trimmed);
  /*
    What Create needs. Publishing without a name would put an unattributable
    row on a public page, and without a title an unnamed one: the same rule
    the snapshot hook refuses on. The copyright promise is the point of
    asking: publishing is what puts the work in front of people who cannot
    check who wrote it.
  */
  const canCreate =
    trimmed.length > 0 &&
    (!publish ||
      (copyrightConfirmed &&
        publishNamesProblem({
          publisherName: publisherName.trim(),
          publicName: publicName.trim(),
        }) === null));

  return (
    <FormModal
      open={open}
      title={t('snapshot.createTitle')}
      onClose={creating ? ignore : onClose}
      {...(IS_WEB ? { size: 'small' as const } : {})}
      closeAriaLabel={t('common.closeDialog')}
      saving={creating}
      actions={[
        {
          label: t('common.cancel'),
          onClick: onClose,
          variant: 'ghost',
          disabled: creating,
        },
        {
          label: t('snapshot.createTitle'),
          variant: 'primary',
          loading: creating,
          // The web button reads these words beside its spinner; React
          // Native's keeps its name and spins.
          ...(IS_WEB ? { loadingLabel: t('common.creating') } : {}),
          /*
            The web guards rather than disables (a disabled button gives no
            reason, and the dialog stays open on a request never sent). React
            Native's Create is disabled until it can run, as its sheet
            always was.
          */
          ...(IS_WEB ? {} : { disabled: !canCreate }),
          onClick: () => {
            if (creating || !canCreate) return;
            onCreate(
              trimmed,
              publish ? publisherName.trim() : undefined,
              publish ? publicName.trim() : undefined
            );
          },
        },
      ]}
    >
      <Box className={IS_WEB ? 'flex flex-col gap-4' : 'flex flex-col gap-3'}>
        {IS_WEB ? (
          <Text as='p' className='text-muted-foreground text-sm'>
            {t('snapshot.createHint')}
          </Text>
        ) : null}
        <Field label={t('snapshot.name')} htmlFor={`${fieldId}-name`}>
          <Input
            id={`${fieldId}-name`}
            aria-label={t('snapshot.name')}
            value={name}
            onChange={e => setName(e.target.value)}
            {...(AS_TYPED_INPUT_CLASS
              ? { className: AS_TYPED_INPUT_CLASS }
              : {})}
          />
        </Field>

        <Toggle
          label={t('snapshot.publish')}
          hint={t('snapshot.publishHint')}
          checked={publish}
          onChange={setPublish}
        />

        {publish ? (
          <>
            <Field
              label={t('snapshot.publicName')}
              hint={t('snapshot.publicNameHint')}
              htmlFor={`${fieldId}-public`}
            >
              <Input
                id={`${fieldId}-public`}
                aria-label={t('snapshot.publicName')}
                value={publicName}
                onChange={e => setPublicNameOverride(e.target.value)}
                {...(AS_TYPED_INPUT_CLASS
                  ? { className: AS_TYPED_INPUT_CLASS }
                  : {})}
              />
            </Field>
            <Field
              label={t('snapshot.publisherName')}
              hint={t('snapshot.publisherHint')}
              htmlFor={`${fieldId}-publisher`}
            >
              <Input
                id={`${fieldId}-publisher`}
                aria-label={t('snapshot.publisherName')}
                value={publisherName}
                onChange={e => setPublisherName(e.target.value)}
                {...(AS_TYPED_INPUT_CLASS
                  ? { className: AS_TYPED_INPUT_CLASS }
                  : {})}
              />
            </Field>
            {/*
              Publishing puts the music in front of strangers, so the warning
              is shown before the tick rather than after it.
            */}
            <Text
              as='p'
              className={
                IS_WEB ? 'text-warning text-sm' : 'text-warning text-base'
              }
            >
              {t('snapshot.copyrightWarning')}
            </Text>
            <Toggle
              label={t('snapshot.copyrightConfirm')}
              checked={copyrightConfirmed}
              onChange={setCopyrightConfirmed}
            />
          </>
        ) : null}
      </Box>
    </FormModal>
  );
}

export type OpenSnapshotDialogProps = {
  open: boolean;
  nodes: readonly TreeNode[];
  onOpen: (snapshotId: string) => void;
  onSnapshotFirst: () => void;
  onClose: () => void;
  /** True while the snapshot is being opened: Open spins, the dialog stays open. */
  opening?: boolean;
};

export function OpenSnapshotDialog({
  open,
  nodes,
  onOpen,
  onSnapshotFirst,
  onClose,
  opening = false,
}: OpenSnapshotDialogProps) {
  const t = useT();
  const [selected, setSelected] = useState<string | null>(null);
  // The live project is in the tree so the branch point is visible; it is
  // not something you can "open", since you are already in it.
  const openable = selected !== null && selected !== LIVE_NODE_ID;

  return (
    <FormModal
      open={open}
      title={t('snapshot.openTitle')}
      onClose={opening ? ignore : onClose}
      size='large'
      closeAriaLabel={t('common.closeDialog')}
      saving={opening}
      actions={[
        {
          label: t('snapshot.snapshotFirst'),
          onClick: onSnapshotFirst,
          variant: 'ghost',
          disabled: opening,
        },
        {
          label: t('common.cancel'),
          onClick: onClose,
          variant: 'ghost',
          disabled: opening,
        },
        {
          label: t('snapshot.open'),
          variant: 'primary',
          loading: opening,
          // The web button reads these words beside its spinner; React
          // Native's keeps its name and spins.
          ...(IS_WEB ? { loadingLabel: t('common.opening') } : {}),
          // Guarded on the web, disabled on React Native: see Create.
          ...(IS_WEB ? {} : { disabled: !openable }),
          onClick: () => {
            if (!opening && openable && selected) onOpen(selected);
          },
        },
      ]}
    >
      <Box className={IS_WEB ? 'flex flex-col gap-4' : 'flex flex-col gap-1'}>
        <Text
          as='p'
          className={
            IS_WEB
              ? 'text-warning text-sm'
              : 'text-muted-foreground pb-2 text-base'
          }
        >
          {t('snapshot.openWarning')}
        </Text>
        <SnapshotTree
          nodes={nodes}
          selected={selected}
          onSelect={setSelected}
          liveLabel={t('snapshot.currentWork')}
        />
      </Box>
    </FormModal>
  );
}
