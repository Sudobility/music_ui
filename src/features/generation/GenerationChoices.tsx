/**
 * The choices the last generation was built from, with a lock beside each.
 *
 * The server rolls a groove, a chord cycle, a hook, an arrangement, a signature
 * moment, a tune carrier and a lyric approach for every piece, so two
 * generations of one request are two pieces. That variety was invisible and
 * uncontrollable: a user who liked the groove could not keep it and hear other
 * chords. Here each choice is shown by name; locking one and generating again
 * sends the same request with the locked choices kept and the rest re-rolled.
 *
 * Generating again replaces the whole score, so it asks first.
 */
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@sudobility/components';
import type { GenerationRecord } from '@sudobility/music_types';
import {
  generationChoiceLabelKey,
  lockableChoiceRows,
  lockableChoiceValue,
  regenerateCreditEstimate,
  type LockableChoice,
} from '../../app-library';
import { ConfirmDialog } from '../../components/dialogs';
import { usePendingAction } from '../../hooks';
import { groovePreviews } from '@sudobility/music_lib';
import { playGroovePreview } from './groove-preview';

export type GenerationChoicesProps = {
  record: GenerationRecord;
  /** True while a job owns the project: nothing can be started then. */
  generating: boolean;
  /**
   * The choices the reader locked, in the order they are shown. The request
   * itself is built by the caller through `regenerateWithLocks`, which is the
   * one place that knows a carrier locks by index and that an earlier run's
   * locks must not carry over — so this panel cannot send something the native
   * one would not.
   */
  onGenerateAgain: (lockedKeys: LockableChoice[], groove?: string) => void | Promise<unknown>;
  onVaryGroove?: () => void | Promise<unknown>;
};

export function GenerationChoices({
  record,
  generating,
  onGenerateAgain,
  onVaryGroove,
}: GenerationChoicesProps) {
  const { t } = useTranslation();
  const [locked, setLocked] = useState<ReadonlySet<LockableChoice>>(new Set());
  const [confirming, setConfirming] = useState<'score' | 'kit' | null>(null);
  const [picked, setPicked] = useState<string | null>(null);
  const [playing, setPlaying] = useState(false);
  const [previewError, setPreviewError] = useState(false);
  const audio = useRef<AudioContext | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
      if (audio.current && audio.current.state !== 'closed') void audio.current.close();
      audio.current = null;
    },
    [],
  );
  // The confirmation stays open, its button spinning, until the job is accepted.
  const [starting, runStart] = usePendingAction();
  const { choices, request } = record;
  const meter = `${request.timeSignature?.numerator ?? 4}/${request.timeSignature?.denominator ?? 4}`;
  const previews = request.tracks.some((track) => track.clef === 'percussion')
    ? groovePreviews(request.style, choices.groove, meter)
    : [];
  const selected = previews.find((groove) => groove.name === (picked ?? choices.groove));
  const canVary = onVaryGroove && previews.some((groove) => groove.name === choices.groove);

  async function audition(): Promise<void> {
    if (timer.current) clearTimeout(timer.current);
    if (audio.current && audio.current.state !== 'closed') await audio.current.close();
    if (playing || !selected) {
      audio.current = null;
      setPlaying(false);
      return;
    }
    setPreviewError(false);
    try {
      const context = new AudioContext();
      audio.current = context;
      setPlaying(true);
      const duration = await playGroovePreview(context, selected, request.tempo ?? 110);
      if (audio.current !== context) return;
      timer.current = setTimeout(() => {
        if (context.state !== 'closed') void context.close();
        if (audio.current === context) audio.current = null;
        setPlaying(false);
      }, duration);
    } catch {
      if (audio.current && audio.current.state !== 'closed') void audio.current.close();
      audio.current = null;
      setPlaying(false);
      setPreviewError(true);
    }
  }

  // Which choices are lockable, in which order, and how each reads, are
  // music_lib's — shared with the native panel.
  const rows = lockableChoiceRows(record);
  const shown = (key: LockableChoice): string | null =>
    key === 'groove' && selected ? selected.name : lockableChoiceValue(choices, key);
  // The same request again, so the same bill: its bars times its tracks.
  const estimatedCredits = regenerateCreditEstimate(record);

  const toggle = (key: LockableChoice): void =>
    setLocked((current) => {
      const next = new Set(current);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });

  return (
    <section aria-labelledby="generation-choices-heading" className="flex flex-col gap-2">
      <p id="generation-choices-heading" className="text-sm font-semibold text-foreground">
        {t('generationChoices.heading')}
      </p>
      <p className="text-xs text-muted-foreground">{t('generationChoices.hint')}</p>
      <ul className="flex flex-col gap-1">
        {rows.map((key) => (
          <li key={key} className="flex items-start gap-2">
            <input
              type="checkbox"
              className="mt-0.5 size-4 accent-primary"
              checked={locked.has(key)}
              disabled={generating}
              aria-label={t('generationChoices.lock', { name: t(generationChoiceLabelKey(key)) })}
              onChange={() => toggle(key)}
            />
            <span className="min-w-0 flex-1 text-xs">
              <span className="text-muted-foreground">{t(generationChoiceLabelKey(key))}: </span>
              <span className="text-foreground" title={shown(key) ?? undefined}>
                {shown(key)}
              </span>
            </span>
          </li>
        ))}
      </ul>
      {previews.length > 0 && (
        <div className="flex flex-col gap-2">
          <label className="flex flex-col gap-1 text-xs">
            {t('generationChoices.grooveFamily', { defaultValue: 'Groove family' })}
            <select
              className="w-full rounded border border-border bg-background px-2 py-1"
              value={selected?.name ?? ''}
              disabled={generating || playing}
              onChange={(event) => {
                setPicked(event.currentTarget.value || null);
                setLocked((current) => new Set([...current, 'groove']));
              }}
            >
              <option value="" disabled>
                {t('generationChoices.selectGroove', { defaultValue: 'Choose a groove' })}
              </option>
              {previews.map(({ name }) => (
                <option key={name} value={name}>
                  {name}
                </option>
              ))}
            </select>
          </label>
          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              variant="outline"
              disabled={!selected || generating}
              onClick={() => void audition()}
            >
              {playing
                ? t('generationChoices.stopPreview', { defaultValue: 'Stop preview' })
                : t('generationChoices.preview', { defaultValue: 'Preview groove' })}
            </Button>
            {canVary && (
              <Button
                type="button"
                variant="outline"
                disabled={generating}
                onClick={() => setConfirming('kit')}
              >
                {t('generationChoices.varyDrums', { defaultValue: 'Vary current drums' })}
              </Button>
            )}
          </div>
          {previewError && (
            <p role="status" className="text-xs">
              {t('generationChoices.previewUnavailable', {
                defaultValue: 'Groove preview is unavailable.',
              })}
            </p>
          )}
        </div>
      )}
      <Button
        type="button"
        variant="outline"
        disabled={generating}
        onClick={() => setConfirming('score')}
        className="self-start px-3 py-1 text-xs"
      >
        {locked.size > 0
          ? t('generationChoices.againKeeping', { count: locked.size })
          : t('generationChoices.again')}
      </Button>
      {estimatedCredits > 0 && (
        <p className="text-xs text-muted-foreground">
          {t('generate.estimate', { count: estimatedCredits })}
        </p>
      )}
      <ConfirmDialog
        open={confirming !== null}
        title={
          confirming === 'kit'
            ? t('generationChoices.varyTitle', { defaultValue: 'Vary the current drum track?' })
            : t('generationChoices.confirmTitle')
        }
        message={
          confirming === 'kit'
            ? t('generationChoices.varyMessage', {
                defaultValue:
                  'This replaces the drum track with a variation of its saved groove. It uses generation credits.',
              })
            : t('generationChoices.confirmMessage')
        }
        confirmLabel={
          confirming === 'kit'
            ? t('generationChoices.varyDrums', { defaultValue: 'Vary current drums' })
            : t('generationChoices.confirm')
        }
        onConfirm={() =>
          void runStart(async () => {
            if (confirming === 'kit') {
              await onVaryGroove?.();
            } else {
              const kept = rows.filter((key) => locked.has(key));
              if (locked.has('groove') && selected && selected.name !== choices.groove) {
                await onGenerateAgain(kept, selected.name);
              } else {
                await onGenerateAgain(kept);
              }
            }
            setConfirming(null);
          })
        }
        busy={starting}
        busyLabel={t('common.starting')}
        onCancel={() => setConfirming(null)}
      />
    </section>
  );
}
