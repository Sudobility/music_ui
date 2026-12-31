/**
 * Generate Again: the choices the last generation was built from, a lock
 * beside each, and a button that rolls the rest.
 *
 * The server rolls a groove, a chord cycle, a hook, an arrangement, a
 * signature moment, a tune carrier and a lyric approach for every piece, so
 * two generations of one request are two pieces. That variety was invisible
 * and uncontrollable: a reader who liked the groove could not keep it and
 * hear other chords. Here each choice is shown by name; locking one and
 * generating again sends the same request with the locked choices kept and
 * the rest re-rolled. Whole-score generation is where a project starts (New
 * Project); what an open project offers is *another take on the same
 * request*.
 *
 * Which choices are lockable, their order, how the melody carrier is shown
 * and what a lock actually sends are music_lib's (`lockableChoiceRows`,
 * `lockableChoiceValue`, `regenerateWithLocks`). The request itself is built
 * by the caller, which owns the generation runner.
 *
 * Generating again replaces the whole score, so it asks first.
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import { Box, Button, Text } from '@sudobility/ui/components';
import type { GenerationRecord } from '@sudobility/music_types';
import {
  generationChoiceLabelKey,
  groovePreviews,
  lockableChoiceRows,
  lockableChoiceValue,
  regenerateCreditEstimate,
  type LockableChoice,
} from '@sudobility/music_lib';
import { IS_WEB, PendingButton, Region } from '../controls';
import { ConfirmDialog } from '../dialogs';
import { usePendingAction } from '../hooks/usePendingAction';
import { useT } from '../host';
import { CheckToggle } from '../controls/CheckToggle';
import { OptionSelect } from '../controls/OptionSelect';
import { startGrooveAudition } from '../generation/groove-audition';

export type GenerationChoicesProps = {
  record: GenerationRecord;
  /** True while a job owns the project: nothing can be started then. */
  generating: boolean;
  /**
   * The choices the reader locked, in the order they are shown. The request
   * itself is built by the caller through `regenerateWithLocks`, which is the
   * one place that knows a carrier locks by index and that an earlier run's
   * locks must not carry over. Answers once the job has been accepted (or
   * refused): until then the confirm spins and stays up.
   */
  onGenerateAgain: (
    lockedKeys: LockableChoice[],
    groove?: string
  ) => void | Promise<unknown>;
  onVaryGroove?: () => void | Promise<unknown>;
};

/** The panel's small print: `text-xs` on the web, `text-sm` on a touch screen. */
const SMALL = IS_WEB ? 'text-xs' : 'text-sm';
const BUTTON_VARIANT = IS_WEB ? 'outline' : 'secondary';

export function GenerationChoices({
  record,
  generating,
  onGenerateAgain,
  onVaryGroove,
}: GenerationChoicesProps) {
  const t = useT();
  const [locked, setLocked] = useState<ReadonlySet<LockableChoice>>(new Set());
  const [confirming, setConfirming] = useState<'score' | 'kit' | null>(null);
  /*
    What a picked groove and a sounding preview belong to. On React Native
    they belong to the record: a new record (the piece was generated again)
    drops the pick and stops the preview. The web panel holds both for as
    long as it is mounted.
  */
  const scope: GenerationRecord | null = IS_WEB ? null : record;
  const [picked, setPicked] = useState<{
    scope: GenerationRecord | null;
    name: string;
  } | null>(null);
  const [playingScope, setPlayingScope] = useState<
    GenerationRecord | null | undefined
  >(undefined);
  const playing = playingScope === scope;
  const [previewError, setPreviewError] = useState(false);
  const cancelPreview = useRef<(() => void) | null>(null);
  const previewRun = useRef(0);
  const stopPreview = useCallback(() => {
    previewRun.current++;
    cancelPreview.current?.();
    cancelPreview.current = null;
  }, []);
  useEffect(() => stopPreview, [scope, stopPreview]);

  // The confirmation stays open, its button spinning, until the job is accepted.
  const starting = usePendingAction();
  const { choices, request } = record;
  const kit = request.tracks.find(track => track.clef === 'percussion');
  const meter = `${request.timeSignature?.numerator ?? 4}/${request.timeSignature?.denominator ?? 4}`;
  const previews = kit
    ? groovePreviews(request.style, choices.groove, meter)
    : [];
  const selectedName = picked?.scope === scope ? picked.name : choices.groove;
  const selected = previews.find(groove => groove.name === selectedName);
  const canVary =
    onVaryGroove && previews.some(groove => groove.name === choices.groove);

  async function audition(): Promise<void> {
    if (playing) {
      stopPreview();
      setPlayingScope(undefined);
      return;
    }
    if (!selected || !kit) return;
    stopPreview();
    setPreviewError(false);
    const run = previewRun.current;
    try {
      const audition = startGrooveAudition(selected, {
        program: kit.midiProgram,
        bpm: request.tempo ?? 110,
        onFinish: () => {
          if (previewRun.current !== run) return;
          cancelPreview.current = null;
          setPlayingScope(undefined);
        },
      });
      cancelPreview.current = audition.cancel;
      setPlayingScope(scope);
      await audition.ready;
    } catch {
      if (previewRun.current !== run) return;
      stopPreview();
      setPlayingScope(undefined);
      setPreviewError(true);
    }
  }

  // Which choices are lockable, in which order, and how each reads, are
  // music_lib's.
  const rows = lockableChoiceRows(record);
  const shown = (key: LockableChoice): string | null =>
    key === 'groove' && selected
      ? selected.name
      : lockableChoiceValue(choices, key);
  // The same request again, so the same bill: its bars times its tracks.
  const estimatedCredits = regenerateCreditEstimate(record);

  const toggle = (key: LockableChoice): void =>
    setLocked(current => {
      const next = new Set(current);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });

  const start = async (): Promise<void> => {
    if (confirming === 'kit') {
      await onVaryGroove?.();
      return;
    }
    const kept = rows.filter(key => locked.has(key));
    if (locked.has('groove') && selected && selected.name !== choices.groove) {
      await onGenerateAgain(kept, selected.name);
    } else {
      await onGenerateAgain(kept);
    }
  };

  return (
    <Region
      {...(IS_WEB
        ? {
            role: 'region' as const,
            'aria-label': t('generationChoices.heading'),
          }
        : {})}
      className='flex flex-col gap-2'
    >
      <Text as='p' className='text-foreground text-sm font-semibold'>
        {t('generationChoices.heading')}
      </Text>
      <Text as='p' className={`${SMALL} text-muted-foreground`}>
        {t('generationChoices.hint')}
      </Text>
      <Region
        {...(IS_WEB ? { role: 'list' as const } : {})}
        className={IS_WEB ? 'flex flex-col gap-1' : 'flex flex-col gap-2'}
      >
        {rows.map(key => {
          const name = t(generationChoiceLabelKey(key));
          return (
            <Region
              key={key}
              {...(IS_WEB ? { role: 'listitem' as const } : {})}
              className={
                IS_WEB
                  ? 'flex flex-row items-start gap-2'
                  : 'flex flex-row items-center gap-2'
              }
            >
              <CheckToggle
                label={t('generationChoices.lock', { name })}
                checked={locked.has(key)}
                disabled={generating}
                onChange={() => toggle(key)}
              />
              {IS_WEB ? (
                <Text as='span' className='min-w-0 flex-1 text-xs'>
                  <Text as='span' className='text-xs text-muted-foreground'>
                    {`${name}: `}
                  </Text>
                  <Text as='span' className='text-xs text-foreground'>
                    {shown(key)}
                  </Text>
                </Text>
              ) : (
                <>
                  <Text className='text-muted-foreground text-sm'>{`${name}:`}</Text>
                  <Text
                    className='text-foreground flex-1 text-sm'
                    numberOfLines={2}
                  >
                    {shown(key)}
                  </Text>
                </>
              )}
            </Region>
          );
        })}
      </Region>
      {previews.length > 0 && (
        <Box className='flex flex-col gap-2'>
          <Box className='flex flex-col gap-1'>
            <Text
              as='span'
              className={IS_WEB ? 'text-xs' : 'text-foreground text-sm'}
            >
              {t('generationChoices.grooveFamily')}
            </Text>
            <OptionSelect
              native
              label={t('generationChoices.grooveFamily')}
              value={selected?.name ?? ''}
              placeholder={t('generationChoices.selectGroove')}
              disabled={generating || playing}
              options={previews.map(({ name }) => ({
                value: name,
                label: name,
              }))}
              onChange={name => {
                setPicked(name ? { scope, name } : null);
                setLocked(current => new Set([...current, 'groove']));
              }}
            />
          </Box>
          <Box className='flex flex-row flex-wrap gap-2'>
            <Button
              type='button'
              variant={BUTTON_VARIANT}
              {...(IS_WEB ? {} : { size: 'sm' as const })}
              disabled={!selected || generating}
              onClick={() => void audition()}
            >
              {t(
                playing
                  ? 'generationChoices.stopPreview'
                  : 'generationChoices.preview'
              )}
            </Button>
            {canVary && (
              <Button
                type='button'
                variant={BUTTON_VARIANT}
                {...(IS_WEB ? {} : { size: 'sm' as const })}
                disabled={generating}
                onClick={() => setConfirming('kit')}
              >
                {t('generationChoices.varyDrums')}
              </Button>
            )}
          </Box>
          {previewError && (
            <Region
              aria-live='polite'
              {...(IS_WEB ? { role: 'status' as const } : {})}
            >
              <Text
                as='p'
                className={IS_WEB ? 'text-xs' : 'text-muted-foreground text-sm'}
              >
                {t('generationChoices.previewUnavailable')}
              </Text>
            </Region>
          )}
        </Box>
      )}
      <Box className='flex flex-row'>
        <PendingButton
          type='button'
          variant={BUTTON_VARIANT}
          {...(IS_WEB
            ? { className: 'self-start px-3 py-1 text-xs' }
            : { size: 'sm' as const })}
          disabled={generating}
          // The web's wait is the confirmation's own button; a touch screen
          // also shows it here, behind the sheet.
          pending={!IS_WEB && starting.pending}
          onClick={() => setConfirming('score')}
        >
          {locked.size > 0
            ? t('generationChoices.againKeeping', { count: locked.size })
            : t('generationChoices.again')}
        </PendingButton>
      </Box>
      {estimatedCredits > 0 ? (
        <Text as='p' className={`${SMALL} text-muted-foreground`}>
          {t('generate.estimate', { count: estimatedCredits })}
        </Text>
      ) : null}
      <ConfirmDialog
        open={confirming !== null}
        title={t(
          confirming === 'kit'
            ? 'generationChoices.varyTitle'
            : 'generationChoices.confirmTitle'
        )}
        message={t(
          confirming === 'kit'
            ? 'generationChoices.varyMessage'
            : 'generationChoices.confirmMessage'
        )}
        confirmLabel={t(
          confirming === 'kit'
            ? 'generationChoices.varyDrums'
            : 'generationChoices.confirm'
        )}
        destructive
        busy={starting.pending}
        {...(IS_WEB ? { busyLabel: t('common.starting') } : {})}
        onCancel={() => setConfirming(null)}
        onConfirm={() =>
          void starting.run(async () => {
            if (IS_WEB) {
              await start();
              setConfirming(null);
              return;
            }
            try {
              stopPreview();
              setPlayingScope(undefined);
              await start();
            } finally {
              setConfirming(null);
            }
          })
        }
      />
    </Region>
  );
}
