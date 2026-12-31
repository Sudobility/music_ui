/**
 * Where the open project came from, on the inspector's Score tab.
 *
 * A project's row records only an origin: the job that generated it, the
 * file it was imported from, the recording it was transcribed from, or the
 * project it copies. Everything else is read back from where it already
 * lives: a generated project's request, date, model and token count are on
 * its job (`GET /projects/:id/jobs`), and a duplicate's source name is in
 * the projects list the dashboard already holds. Nothing here fetches a
 * score.
 *
 * The rows for a generated project are the request as it was sent: the
 * brief, not the choices the server rolled from it; those are the
 * `GenerationChoices` panel's, shown beneath this one.
 *
 * The server context is injected (`hookContext`): this is library UI, so it
 * never reaches for the app's auth provider. Handed in by the screen, the
 * panel stays renderable without one: null (or absent) means the rows that
 * would ask the server are simply absent rather than failing.
 */
import { Box, Text } from '@sudobility/ui/components';
import {
  GENERATION_VARIANT_LABELS,
  keySignatureOptions,
  type GenerateScoreRequest,
  type GenerationJobDetail,
  type ProjectOrigin,
} from '@sudobility/music_types';
import {
  useProjectJobs,
  useProjects,
  type MusicHookContext,
} from '@sudobility/music_client';
import {
  complexityLabelKey,
  moodLabelKey,
  styleLabelKey,
} from '@sudobility/music_lib';
import { IS_WEB, Region } from '../controls';
import { useT } from '../host';

export type ProjectOriginProps = {
  /** Null for a project written before origins were recorded. */
  origin: ProjectOrigin | null;
  projectId: string;
  /**
   * The server context `music_client`'s hooks read; supplied by the host.
   * Null or absent: the rows that ask the server are left out.
   */
  hookContext?: MusicHookContext | null;
};

type Row = readonly [label: string, value: string];

/** The panels' small print: `text-xs` on the web, `text-sm` on a touch screen. */
const SMALL = IS_WEB ? 'text-xs' : 'text-sm';

function OriginRows({ rows }: { rows: readonly Row[] }) {
  return (
    <Box className={`flex flex-col gap-1 ${SMALL}`}>
      {rows.map(([label, value]) => (
        <Box key={label} className='flex flex-row items-start gap-2'>
          <Text
            as='span'
            className={
              IS_WEB
                ? 'shrink-0 text-xs text-muted-foreground'
                : 'text-muted-foreground text-sm'
            }
          >{`${label}:`}</Text>
          <Text
            as='span'
            className={
              IS_WEB
                ? 'min-w-0 flex-1 whitespace-pre-line break-words text-xs text-foreground'
                : 'text-foreground flex-1 text-sm'
            }
          >
            {value}
          </Text>
        </Box>
      ))}
    </Box>
  );
}

/** Whether a job's stored request is a whole-score brief rather than a region's. */
function isScoreRequest(
  request: GenerationJobDetail['request']
): request is GenerateScoreRequest {
  return 'durationMeasures' in request;
}

/**
 * The request a job was written to, in readable rows, then what the job cost.
 * Pure: handed the job, so it can be rendered and tested without a server.
 */
export function GeneratedOriginDetails({ job }: { job: GenerationJobDetail }) {
  const t = useT();
  const rows: Row[] = [];

  if (isScoreRequest(job.request)) {
    const request = job.request;
    rows.push([t('generate.prompt'), request.prompt]);
    if (request.style)
      rows.push([t('generateScore.style'), t(styleLabelKey(request.style))]);
    if (request.mood)
      rows.push([t('generateScore.mood'), t(moodLabelKey(request.mood))]);
    if (request.tempo !== undefined)
      rows.push([
        t('generateScore.tempo'),
        t('projectOrigin.tempoValue', { bpm: request.tempo }),
      ]);
    if (request.keySignature) {
      const { fifths, mode } = request.keySignature;
      const tonic =
        keySignatureOptions(mode).find(option => option.fifths === fifths)
          ?.tonic ?? String(fifths);
      rows.push([t('generateScore.key'), `${tonic} ${t(`key.${mode}`)}`]);
    }
    if (request.timeSignature) {
      const { numerator, denominator } = request.timeSignature;
      rows.push([
        t('generateScore.timeSignature'),
        `${numerator}/${denominator}`,
      ]);
    }
    rows.push([
      t('generateScore.measures'),
      t('projectOrigin.barsValue', { count: request.durationMeasures }),
    ]);
    if (request.tracks.length > 0) {
      rows.push([
        t('projectOrigin.lineup'),
        request.tracks
          .map(track =>
            track.instrumentName && track.instrumentName !== track.name
              ? `${track.name} — ${track.instrumentName}`
              : track.name
          )
          .join('\n'),
      ]);
    }
    if (request.lyrics && request.lyricsTheme?.trim())
      rows.push([t('newProject.lyricsTheme'), request.lyricsTheme.trim()]);
    if (request.complexity)
      rows.push([
        t('generateScore.complexity'),
        t(complexityLabelKey(request.complexity)),
      ]);
    // A name the server maps to a backend, shown as the picker shows it; an
    // unlisted one is printed as sent rather than hidden.
    const variant = request.variant ?? 'default';
    rows.push([
      t('projectOrigin.backend'),
      variant in GENERATION_VARIANT_LABELS
        ? GENERATION_VARIANT_LABELS[
            variant as keyof typeof GENERATION_VARIANT_LABELS
          ]
        : variant,
    ]);
  }

  rows.push([
    t('projectOrigin.generatedOn'),
    new Date(job.finishedAt ?? job.createdAt).toLocaleString(),
  ]);
  if (job.usage) {
    rows.push([t('projectOrigin.modelUsed'), job.usage.model]);
    rows.push([
      t('projectOrigin.tokens'),
      t('projectOrigin.tokensValue', {
        prompt: job.usage.promptTokens,
        completion: job.usage.completionTokens,
      }),
    ]);
  }

  return <OriginRows rows={rows} />;
}

function GeneratedOrigin({
  projectId,
  jobId,
  hookContext,
}: {
  projectId: string;
  jobId: string;
  hookContext: MusicHookContext;
}) {
  const t = useT();
  const jobs = useProjectJobs(hookContext, projectId);
  const job = jobs.data?.find(candidate => candidate.id === jobId);
  if (job) return <GeneratedOriginDetails job={job} />;
  return (
    <Text as='p' className={`${SMALL} text-muted-foreground`}>
      {jobs.isSuccess
        ? t('projectOrigin.jobMissing')
        : t('projectOrigin.jobLoading')}
    </Text>
  );
}

function DuplicatedOrigin({
  sourceProjectId,
  hookContext,
}: {
  sourceProjectId: string;
  hookContext: MusicHookContext;
}) {
  const t = useT();
  // The summaries list, never the source project itself: naming it must not
  // download its score.
  const projects = useProjects(hookContext);
  const source = projects.data?.find(project => project.id === sourceProjectId);
  const name = source
    ? source.name
    : projects.isSuccess
      ? t('projectOrigin.sourceMissing')
      : sourceProjectId;
  return <OriginRows rows={[[t('projectOrigin.sourceProject'), name]]} />;
}

export function ProjectOriginPanel({
  origin,
  projectId,
  hookContext,
}: ProjectOriginProps) {
  const t = useT();
  const context = hookContext ?? null;
  return (
    <Region
      {...(IS_WEB ? { role: 'region' as const } : {})}
      aria-label={t('projectOrigin.heading')}
      className='flex flex-col gap-2'
    >
      <Text as='p' className='text-foreground text-sm font-semibold'>
        {t('projectOrigin.heading')}
      </Text>
      <Text as='p' className={`${SMALL} text-foreground`}>
        {t(`projectOrigin.kind.${origin?.kind ?? 'unknown'}`)}
      </Text>
      {origin?.kind === 'imported' ? (
        <OriginRows
          rows={[
            [
              t('projectOrigin.format'),
              t(`docs.formats.name.${origin.format}`),
            ],
            ...(origin.fileName
              ? [[t('projectOrigin.file'), origin.fileName] as Row]
              : []),
          ]}
        />
      ) : null}
      {origin?.kind === 'transcribed' && origin.fileName ? (
        <OriginRows rows={[[t('projectOrigin.file'), origin.fileName]]} />
      ) : null}
      {origin?.kind === 'duplicated' && context ? (
        <DuplicatedOrigin
          sourceProjectId={origin.sourceProjectId}
          hookContext={context}
        />
      ) : null}
      {origin?.kind === 'generated' && context ? (
        <GeneratedOrigin
          projectId={projectId}
          jobId={origin.jobId}
          hookContext={context}
        />
      ) : null}
    </Region>
  );
}
