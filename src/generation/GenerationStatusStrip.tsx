/**
 * The row that says a job owns this project (a generation, or the
 * transcription of a recording) while the notes it writes appear in the
 * score above.
 *
 * A generation is a job, not a request that resolves: `POST /jobs` returns as
 * soon as the row exists and the work happens afterwards, streamed part by
 * part into the score. So this is a strip rather than a cover: the score is
 * the point, and a reader who opened the project to watch it must be able to
 * see it (scroll it, zoom it, mute a part). What must not happen underneath
 * is an edit or a play, and neither can: the store's edit lock refuses
 * content commands, the score view is read-only, and the transport's Play is
 * disabled for the duration. The strip is what tells the reader why.
 *
 * Cancel is offered because it is cheap and honest: cancelling writes
 * `ready`, and the running job discards its result when it next looks,
 * including between chunks of a long one. The notes written so far stay.
 * Leaving is ordinary navigation: nothing is held on the device, so the
 * reader can work on another project and come back.
 */
import { Button, Spinner, Text } from '@sudobility/ui/components';
import type {
  LiveGenerationProgress,
  ProjectStatus,
} from '@sudobility/music_types';
import type { LiveStatus } from '@sudobility/music_client';
import { IS_WEB, Region } from '../controls';
import { useT } from '../host';

export type GenerationStatusStripProps = {
  /**
   * Which kind of job it is. The two lock the editor identically and stream
   * the same way; what differs is the sentence, since "generating" over a
   * recording somebody uploaded describes something that is not happening.
   */
  status?: ProjectStatus;
  onCancel: () => void;
  /** The stream's last progress note, when there is one. */
  progress?: LiveGenerationProgress | null;
  /** Where the live stream stands: only its troubles are worth a word. */
  live?: LiveStatus;
  /** Shown beside the heading when a job reported one. */
  error?: string | null;
  /**
   * False renders nothing, for a host that keeps the strip mounted. Defaults
   * to true: a host may equally mount it only while a job runs.
   */
  visible?: boolean;
};

const NOTE_CLASS = IS_WEB
  ? 'text-xs text-muted-foreground'
  : 'text-muted-foreground text-sm';

export function GenerationStatusStrip({
  status = 'generating',
  onCancel,
  progress = null,
  live = 'off',
  error,
  visible = true,
}: GenerationStatusStripProps) {
  const t = useT();
  if (!visible) return null;
  const transcribing = status === 'transcribing';
  return (
    <Region
      testID='generation-status-strip'
      role={IS_WEB ? 'status' : 'summary'}
      {...(IS_WEB ? { 'aria-live': 'polite' as const } : {})}
      className={
        IS_WEB
          ? 'flex shrink-0 flex-row flex-wrap items-center gap-x-3 gap-y-1 border-t border-border bg-card px-4 py-2'
          : 'border-border bg-background flex flex-row flex-wrap items-center gap-x-3 gap-y-1 border-t px-4 py-2'
      }
    >
      {/* Decorative on the web: `Spinner` carries its own role="status", and
          two nested live regions announce twice. The text says it better. */}
      <Region aria-hidden={IS_WEB}>
        <Spinner size='small' ariaLabel={IS_WEB ? 'Generating' : 'Loading'} />
      </Region>
      <Text
        as='span'
        className={
          IS_WEB
            ? 'text-sm font-medium text-foreground'
            : 'text-foreground text-base'
        }
      >
        {t(
          transcribing
            ? 'overlay.transcribingNotes'
            : // An older React Native host carries the heading under its
              // earlier key.
              IS_WEB || t.exists('overlay.generatingNotes')
              ? 'overlay.generatingNotes'
              : 'generate.working'
        )}
      </Text>
      {progress ? (
        <Text as='span' className={NOTE_CLASS}>
          {t('overlay.progress', {
            // A transcription's first stage splits the recording into parts;
            // "Planning" is what a generation does before it writes any.
            stage:
              transcribing && progress.stage === 'plan'
                ? t('overlay.stage.separate')
                : t(`overlay.stage.${progress.stage}`),
            done: progress.done,
            total: progress.total,
            label: progress.label,
          })}
        </Text>
      ) : null}
      {live === 'reconnecting' ? (
        <Text as='span' className={NOTE_CLASS}>
          {t('overlay.reconnecting')}
        </Text>
      ) : live === 'fallback' ? (
        <Text as='span' className={NOTE_CLASS}>
          {t('overlay.polling')}
        </Text>
      ) : null}
      <Text
        as='span'
        className={
          IS_WEB
            ? 'hidden text-xs text-muted-foreground md:inline'
            : 'text-muted-foreground text-sm'
        }
      >
        {t('overlay.lockedWhileGenerating')}
      </Text>
      {error ? (
        <Text
          as='p'
          {...(IS_WEB ? { role: 'alert' as const } : {})}
          className={
            IS_WEB ? 'text-xs text-destructive' : 'text-destructive text-sm'
          }
        >
          {error}
        </Text>
      ) : null}
      <Region className='flex-1' />
      <Button
        type='button'
        variant={IS_WEB ? 'outline' : 'secondary'}
        onClick={onCancel}
        {...(IS_WEB ? { className: 'px-3 py-1 text-xs' } : {})}
      >
        {t('common.cancel')}
      </Button>
    </Region>
  );
}
