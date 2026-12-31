/**
 * The editor of a **server project**: `AppLayout` with everything a project
 * on the server has around it. Generation jobs (the edit lock, the status
 * strip, adopting the result), exports (formats menu, the hidden-tracks
 * question, the tracker fit report), snapshot history (create, open, manage
 * published), the file-import dialogs, the keyboard-shortcut help and the
 * developer settings.
 *
 * `AppLayout` is the arrangement, shared by every app; this is the
 * composition the web app mounts for its `/project/:id` route, once a
 * project is already open (it does not itself load one). The React Native
 * apps compose `AppLayout` in their own editor screens, around documents
 * that may be local files and sheets the platform raises.
 *
 * What the host supplies is everything this cannot reach: the language and
 * auth context, the playback controller, the platform IO services, audio
 * rendering, the localized library copy, error reporting, the generation
 * client / token / live wiring (and the paywall on refusal), the import
 * services, the score view, the site's origin (for a published snapshot's
 * link), its credit badge and its developer-settings dialog.
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { useProjectSnapshots } from '@sudobility/music_client';
import type {
  GenerationClient,
  LiveGenerationOptions,
  MusicHookContext,
} from '@sudobility/music_client';
import {
  exportFilename,
  isCleanFit,
  scoreToTracker,
  serializeProjectFile,
} from '@sudobility/music_codecs';
import {
  exportScopeNeedsPrompt,
  hiddenTrackCount,
  prepareReplacement,
  repairAllIssues,
  selectRegeneratedInRange,
} from '@sudobility/music_editing';
import type { MusicIo } from '@sudobility/music_io';
import {
  adoptOutsideScore,
  defaultReplaceSubmission,
  planExport,
  prepareGrooveVariation,
  regenerateWithLocks,
  useAppStore,
} from '@sudobility/music_lib';
import type { EditorStoreApi } from '@sudobility/music_lib';
import {
  THEME_MODE_OPTIONS,
  WRITABLE_EXPORT_FORMATS,
  publishedSnapshotUrl,
} from '@sudobility/music_types';
import type {
  ExportFormatId,
  ExportPlan,
  GenerationJobKind,
  LibraryCopy,
  ReplaceScope,
  ReplaceSubmission,
  Score,
  TrackerFitReport,
  WritableTrackerFormat,
} from '@sudobility/music_types';
import {
  ExportScopeDialog,
  ShortcutHelpDialog,
  TrackerFitDialog,
} from '../dialogs';
import type { ExportScope } from '../dialogs';
import { GenerationStatusStrip, useProjectGeneration } from '../generation';
import { useT } from '../host';
import { usePendingAction } from '../hooks/usePendingAction';
import { MidiFileImportWizard } from '../import/MidiFileImportWizard';
import type { MidiFileImportWizardProps } from '../import/MidiFileImportWizard';
import { MusicXmlFileImportDialog } from '../import/MusicXmlFileImportDialog';
import type { MusicXmlFileImportDialogProps } from '../import/MusicXmlFileImportDialog';
import type { ScoreEditorViewProps } from '../score';
import {
  CreateSnapshotDialog,
  ManagePublishedDialog,
  OpenSnapshotDialog,
} from '../snapshots';
import type { TransportController } from '../transport';
import { AppLayout } from './AppLayout';
import { Toasts } from './Toasts';

export type ProjectEditorProps = {
  /** Defaults to the app-wide singleton (`useAppStore`); tests inject an isolated store via `createAppStore()`. */
  store?: EditorStoreApi;
  /** Called after "Back to dashboard" is clicked, and after importing Project JSON opens a different project. Defaults to a no-op (tests/host apps that don't need navigation can omit it); the app wires this to `useNavigate()`. */
  onNavigate?: (path: string) => void;

  // ---- injected app composition (supplied by the host) --------------------
  /** The active language (the app's `useCurrentLanguage()`). */
  lang: string;
  /** The server context `music_client`'s hooks read (the app's `useMusicHookContext()`). */
  hookContext: MusicHookContext;
  /** The playback controller — the app's `playbackController`; drives the transport, stops before an outside score lands, and follows playback. */
  controller: TransportController & { stop: () => void };
  /** The platform IO services (the app's `getAppServices().io`): export writers and the MIDI input. */
  io: MusicIo;
  /** Renders a score to audio samples (the app's `renderScoreAudio` over its soundfont assets). */
  renderAudio: (
    score: Score
  ) => Promise<{ samples: Float32Array; sampleRate: number }>;
  /** The host's localized library copy (the library ships no strings). */
  libraryCopy: LibraryCopy;
  /** Reports an error to the store's toast queue (the app's `reportError`). */
  reportError: (
    err: unknown,
    options: { context?: string; store?: EditorStoreApi }
  ) => void;
  /** The generation client, token getter and live-stream options (the app's `getAppServices()` wiring). */
  generationClient: GenerationClient;
  generationGetToken: () => Promise<string | null>;
  generationLive: LiveGenerationOptions | false;
  /** What to do when `POST /jobs` is refused — the app opens its paywall. Returns true when handled. */
  onGenerationStartError: (error: unknown) => boolean;
  /** The MIDI import service and the MusicXML import service (the app's `getAppServices().io` adapters). */
  midiService: MidiFileImportWizardProps['midiService'];
  musicXmlService: MusicXmlFileImportDialogProps['musicXmlService'];
  /** Reports an import failure (the app binds it to `reportError`). */
  onImportError: (err: unknown, context: string) => void;
  /** Renders the score-editor view, wired with the app's DOM canvas surface and services. */
  renderScoreEditor: (
    props: Pick<
      ScoreEditorViewProps,
      | 'store'
      | 'readOnly'
      | 'inspectorOpen'
      | 'onToggleInspector'
      | 'onGenerateTrackJob'
      | 'onGenerateInsertedBars'
      | 'onVoiceTranscriptionJob'
      | 'onViewportHeight'
    >
  ) => ReactNode;
  /**
   * The site's origin (`https://…`), for the link a published snapshot is
   * announced with. The host reads it from its own location.
   */
  siteOrigin: string;
  /** The credit-balance badge in the app bar (the app's `CreditBadge`, which reaches consumables + the router). */
  creditBadge?: ReactNode;
  /** Renders the developer-settings dialog (the app's, which reaches its perf benchmark and diagnostics export). */
  renderDeveloperSettings?: (props: {
    open: boolean;
    onClose: () => void;
    store: EditorStoreApi;
  }) => ReactNode;
};

/**
 * What the toast says when a format fails to write. A record keyed by the
 * format vocabulary, so a format added upstream fails to compile here rather
 * than failing with no message.
 */
const EXPORT_ERROR_KEY: Record<ExportFormatId, string> = {
  midi: 'errors.midiExport',
  musicxml: 'errors.musicXmlExport',
  xm: 'errors.moduleExport',
  wav: 'errors.audioExport',
  mp3: 'errors.audioExport',
  project: 'errors.projectJsonExport',
};

export function ProjectEditor({
  store = useAppStore,
  onNavigate,
  lang,
  hookContext,
  controller: playbackController,
  io,
  renderAudio,
  libraryCopy,
  reportError,
  generationClient,
  generationGetToken,
  generationLive,
  onGenerationStartError,
  midiService,
  musicXmlService,
  onImportError,
  renderScoreEditor,
  siteOrigin,
  creditBadge,
  renderDeveloperSettings,
}: ProjectEditorProps) {
  const t = useT();
  const projectName = store(s => s.projectName);
  const themeMode = store(s => s.themeMode);
  const developerMode = store(s => s.developerMode);
  const dialogs = store(s => s.dialogs);
  // Whether there is a score, never the score: this component only asks
  // that for its disabled flags, and subscribing to the object itself made
  // every edit — and every frame of a walk or a drag on the Unplugged stage,
  // each of which is a score command — render the whole editor chrome.
  const hasScore = store(s => s.score !== null);
  const projectId = store(s => s.projectId);

  /**
   * Reloads the project after a job applies its result server-side. The score
   * in the store is stale by definition at that point — the server wrote it.
   */
  const lastGeneration = store(s => s.lastGeneration);
  const projectOrigin = store(s => s.origin);
  /**
   * What a job's result is marked as once it lands — the same for a result
   * that arrived live and one a poll noticed.
   */
  const markGenerated = useCallback(async () => {
    // Generation output is external content. Repair it, then persist the
    // repaired score so the issue list stays clear after a reload as well as
    // in the current editor session. The server repairs what a job hands
    // over; this is for a score that came from one that did not.
    //
    // The lock comes off first. This runs before the hook reports the
    // project ready, so the edit lock is still held — and a repair is a
    // content command, which the lock refuses without a word. With it held
    // the repair fixed nothing, every time, and said so to nobody. The job
    // has landed and its score is adopted; there is nothing left to guard.
    store.getState().setEditLocked(false);
    const repairResult = repairAllIssues(store, t('editor.fixIssues'));
    if (repairResult.remaining === 0 && repairResult.fixed > 0) {
      await store.getState().saveNow();
    }

    // Mark what the generation actually wrote, so it colours as generated
    // material rather than landing indistinguishable from the rest. The
    // candidate-accept workflow used to do this; a job applies server-side,
    // so the notes are found by the region that was asked for.
    const range = lastReplacedRangeRef.current;
    if (!range) return;
    lastReplacedRangeRef.current = null;
    selectRegeneratedInRange(store, range);
  }, [store, t]);
  const generation = useProjectGeneration(projectId, {
    store,
    client: generationClient,
    getToken: generationGetToken,
    live: generationLive,
    onStartError: onGenerationStartError,
    /*
      The live stream delivered the final score — the one `GET /projects/:id`
      would return — so it is adopted from the message rather than fetched
      again. The store refuses it for a project that is no longer open, in
      which case there is nothing to mark either.
    */
    onComplete: async final => {
      if (!projectId) return;
      const adopted = store
        .getState()
        .adoptLiveResult(final.score, playbackController, {
          projectId,
          serverUpdatedAt: final.updatedAt,
          ...(final.lastGeneration
            ? { lastGeneration: final.lastGeneration }
            : {}),
          // So a blank project reads as generated the moment its score lands,
          // as the row now says, without fetching the project again.
          job: final.job ? { id: final.job.id, kind: final.job.kind } : null,
        });
      if (!adopted) return;
      await markGenerated();
    },
    onApplied: async () => {
      if (!projectId) return;
      // Before the score is replaced. This write bypasses the edit lock — it
      // does not go through `dispatchCommand` — so without stopping first, the
      // controller would read the new score as a mix change and carry on
      // playing the old one from its queue.
      playbackController.stop();
      await store.getState().openProject(projectId);
      await markGenerated();
    },
  });
  const generating = generation.generating;

  /*
    A transcription that ended badly says so after the strip has gone.

    The strip is what shows `generation.error`, and it is unmounted the
    moment the project is ready again — which, for a failure, is the same
    moment. A generation's failure reaches a toast through the hook, by way
    of the job it started; a transcription has no job, and the reader is now
    sitting in front of the project when it fails rather than finding out
    from a card on the dashboard.
  */
  const lastStatusRef = useRef(generation.status);
  useEffect(() => {
    const previous = lastStatusRef.current;
    lastStatusRef.current = generation.status;
    if (
      previous === 'transcribing' &&
      generation.status === 'ready' &&
      generation.error
    ) {
      store
        .getState()
        .pushToast({ message: generation.error, severity: 'error' });
    }
  }, [store, generation.status, generation.error]);

  /*
    The edit lock, for as long as a job owns the project.

    The read-only view and the disabled buttons below are what the reader
    sees; this is what holds. Every edit goes through `dispatchCommand`, and
    with the lock held it refuses content commands from any path — the piano
    keyboard, the inspector, a shortcut, a menu — so nothing can dirty a
    project whose score the server is in the middle of replacing.
  */
  useEffect(() => {
    store.getState().setEditLocked(generating);
    return () => store.getState().setEditLocked(false);
  }, [store, generating]);

  /**
   * Turns a Replace submission into the request the server actually needs.
   *
   * The modal only collects settings; the region — its tick range, the
   * fragment being replaced, and the surrounding context the model reads to
   * continue seamlessly — is derived here. Sending the settings alone leaves
   * the server with nothing to regenerate against.
   */
  /** The region the last Replace targeted, so its result can be marked once applied. */
  const lastReplacedRangeRef = useRef<{
    startTick: number;
    endTick: number;
    trackIds: string[];
  } | null>(null);

  /*
    Starting a job is a save, a token and a POST before `generating` turns
    true, and for all of that the CTA that asked — Replace, Generate Again,
    Generate in Insert Bars — would otherwise sit there live and pressable. One
    pending flag for every way in, since a project runs one job at a time; each
    dialog stays open with its button spinning until the job is accepted.
  */
  const [startingJob, runStartJob] = usePendingAction();
  const [voiceJob, setVoiceJob] = useState<{
    cancel: () => void;
    progress: {
      stage: 'plan' | 'part' | 'section' | 'chunk';
      label: string;
      done: number;
      total: number;
    } | null;
  } | null>(null);
  const { start: startGeneration } = generation;
  const startJob = useCallback(
    (kind: GenerationJobKind, request: unknown) =>
      runStartJob(() => startGeneration(kind, request)),
    [runStartJob, startGeneration]
  );

  const startReplacement = useCallback(
    async (
      scope: ReplaceScope,
      submission: ReplaceSubmission
    ): Promise<void> => {
      const prepared = prepareReplacement(store, scope, submission);
      if (!prepared) return;
      lastReplacedRangeRef.current = prepared.range;
      await startJob(prepared.kind, prepared.request);
    },
    [startJob, store]
  );

  const varyDrums = useCallback(async () => {
    const score = store.getState().score;
    const request = prepareGrooveVariation(
      score,
      'Vary the supporting drum hits, dynamics and fills while keeping the saved groove’s core pulse. Follow the existing arrangement and keep section boundaries.',
      lastGeneration?.request.style
    );
    if (!request) return;
    lastReplacedRangeRef.current = request.range;
    await startJob('replace-track', request);
  }, [lastGeneration, startJob, store]);

  const generateInsertedBars = useCallback(async (): Promise<void> => {
    const submission = defaultReplaceSubmission();
    await startReplacement('measures', {
      ...submission,
      instruction: t('editor.generateInsertedBarsInstruction'),
    });
  }, [startReplacement, t]);

  /*
    Snapshot history is music_client's `useProjectSnapshots`, shared with the
    native app: listing, create (flushing first), publish, rename and open, each
    rule of which is a bug somebody hit. What stays here is this app's half —
    which store, how a score from outside is adopted, and when to look.

    The context is the auth provider's (`useMusicHookContext`): its token is
    read per request, never captured, since a token held from render goes stale
    an hour into a session.
  */
  const [createSnapshotOpen, setCreateSnapshotOpen] = useState(false);
  const [openSnapshotOpen, setOpenSnapshotOpen] = useState(false);
  const [managePublishedOpen, setManagePublishedOpen] = useState(false);
  /**
   * Nothing is asked of the server until the project menu first opens: an
   * editor nobody asks about its history should not fetch it on every load.
   * Once asked, each opening re-reads, as the menu always did.
   */
  const [snapshotsWanted, setSnapshotsWanted] = useState(false);
  const history = useProjectSnapshots(
    hookContext,
    snapshotsWanted ? projectId : null,
    {
      // Through the autosaver rather than a PUT of its own: `saveNow` is a no-op
      // when nothing is dirty, and without the flush a snapshot pins whatever the
      // server last received rather than what is on screen — which for a freshly
      // generated score is nothing at all.
      flush: () => store.getState().saveNow(),
      // A snapshot's score arrives around the edit lock, so the transport stops
      // before it lands, and the new server stamp is recorded so the generation
      // poll does not read this client's own write as somebody else's.
      onAdopt: (adopted, project) =>
        adoptOutsideScore(store, adopted, playbackController, {
          serverUpdatedAt: project.updatedAt,
        }),
      noteServerVersion: updatedAt =>
        store.getState().noteServerVersion(updatedAt),
    }
  );
  const snapshots = history.snapshots ?? [];

  const [creatingSnapshot, runCreateSnapshot] = usePendingAction();
  const [openingSnapshot, runOpenSnapshot] = usePendingAction();
  const [savingNow, runSaveNow] = usePendingAction();

  /** The dialog stays open, its Create spinning, until the snapshot exists. */
  const createSnapshot = (
    name: string,
    publisher?: string,
    publicName?: string
  ) =>
    runCreateSnapshot(async () => {
      try {
        const snapshot = await history.create({
          name,
          ...(publisher && publicName
            ? { publish: { publisherName: publisher, publicName } }
            : {}),
        });
        setCreateSnapshotOpen(false);
        if (snapshot?.publicId) {
          store.getState().pushToast({
            message: t('snapshot.publishedAt', {
              url: publishedSnapshotUrl(siteOrigin, lang, snapshot.publicId),
            }),
            severity: 'success',
          });
        }
      } catch (err) {
        reportError(err, { context: t('errors.createSnapshot'), store });
      }
    });

  const openSnapshot = (snapshotId: string) =>
    runOpenSnapshot(async () => {
      try {
        await history.open(snapshotId);
        setOpenSnapshotOpen(false);
      } catch (err) {
        reportError(err, { context: t('errors.openSnapshot'), store });
      }
    });

  const hiddenCount = hiddenTrackCount(store);
  /**
   * The export waiting on the user's answer, or null when nothing is pending.
   * Held as the format rather than a callback: `planExport` rebuilds everything
   * else from it once the scope is known.
   */
  const [pendingExport, setPendingExport] = useState<ExportFormatId | null>(
    null
  );
  const [pendingModule, setPendingModule] = useState<null | {
    format: WritableTrackerFormat;
    report: TrackerFitReport;
    write: () => Promise<void>;
  }>(null);
  /*
    An export can take seconds — audio is rendered through the soundfont
    first — so the Export button spins until the file is written, and the
    scope and tracker-fit dialogs stay open with their chosen button spinning
    rather than closing on a click whose result has not happened yet.
  */
  const [exporting, runExport] = usePendingAction();
  const [exportScopeChosen, setExportScopeChosen] =
    useState<ExportScope | null>(null);

  /**
   * Writes one planned export.
   *
   * Which formats exist, their extensions and which score a scope means are
   * music_lib's (`planExport`), shared with the native app. What stays here
   * is what that package may not reach: the file name (music_codecs'
   * keep-the-title rule), rendering audio (music_player), fitting a tracker
   * module (music_lib) and the write (music_io).
   *
   * Audio renders through the soundfont playback uses, so the file is a
   * recording of what was just heard; music_player hands back PCM and music_io
   * encodes it, so neither platform package depends on the other.
   *
   * A tracker module's fit runs after the scope, because exporting visible
   * tracks only may bring a score within a channel limit all tracks exceed —
   * and a clean fit must not cost a click.
   *
   * The project file is music_codecs' `.moo` document — the shape the native
   * app writes and reads — carrying the project's name as its title, so
   * importing it back names the project what it was. The web's old
   * `{ name, schemaVersion, score }` `.json` is still read on import.
   */
  const writeExport = async (plan: ExportPlan): Promise<void> => {
    const filename = exportFilename(plan.title, plan.extension);
    try {
      switch (plan.route) {
        case 'notation':
          if (plan.format === 'midi') await io.saveMidi(plan.target, filename);
          else await io.saveMusicXml(plan.target, filename);
          return;
        case 'audio': {
          const audio = await renderAudio(plan.target);
          await io.saveAudio(
            audio.samples,
            audio.sampleRate,
            plan.format as 'wav' | 'mp3',
            filename
          );
          return;
        }
        case 'tracker': {
          const format = plan.format as WritableTrackerFormat;
          const { module, report } = scoreToTracker(plan.target, { format });
          const write = async (): Promise<void> => {
            await io.saveTracker(module, filename);
          };
          if (isCleanFit(report)) {
            await write();
            return;
          }
          setPendingModule({ format, report, write });
          return;
        }
        case 'project': {
          await io.fileExporter.save(
            filename,
            serializeProjectFile({
              title: store.getState().projectName || plan.title,
              score: plan.target,
            }),
            'application/json'
          );
          return;
        }
      }
    } catch (err) {
      reportError(err, { context: t(EXPORT_ERROR_KEY[plan.format]), store });
    }
  };

  /**
   * Exports `format`, asking which tracks first only when the two answers
   * actually differ. A project file never asks: it is the document, and hiding
   * a track is a view preference, not a reason to drop a part from it.
   */
  const handleExport = (format: ExportFormatId): void => {
    const route = WRITABLE_EXPORT_FORMATS.find(f => f.id === format)?.route;
    if (route === 'project' || !exportScopeNeedsPrompt(store)) {
      const plan = planExport(store, format, 'all');
      if (plan) void runExport(() => writeExport(plan));
      return;
    }
    setPendingExport(format);
  };

  return (
    <AppLayout
      store={store}
      libraryCopy={libraryCopy}
      controller={playbackController}
      midiInput={io.midiInput}
      // Read-only while a job writes the score: the notes arrive live and
      // are worth watching, but not touching. Play is off for the same
      // reason, and a repair, which is an edit.
      scoreReadOnly={generating}
      playDisabled={generating}
      appBar={{
        onSave: () => void runSaveNow(() => store.getState().saveNow()),
        saving: savingNow,
        // Refused while a job owns the project; the web bar leaves undo
        // live while the transport plays, as it always has.
        historyLocked: generating,
        onRename: name => store.getState().renameProject(name),
        /*
          Nothing is asked of the server until the snapshots menu first
          opens; once asked, each opening re-reads, as the menu always did.
        */
        onSnapshots: () => {
          setSnapshotsWanted(true);
          void history.refresh();
        },
        snapshotsMenu: [
          {
            key: 'create',
            label: t('editor.createSnapshot'),
            disabled: !hasScore,
            onClick: () => setCreateSnapshotOpen(true),
          },
          {
            key: 'open',
            label: t('editor.openSnapshot'),
            disabled: !hasScore,
            onClick: () => setOpenSnapshotOpen(true),
          },
          {
            key: 'published',
            label: t('editor.managePublished'),
            disabled: !hasScore,
            onClick: () => setManagePublishedOpen(true),
          },
        ],
        printDisabled: !hasScore,
        // An app route, not a shared one: it stays on the injected callback.
        onPrint: () =>
          onNavigate?.(`/project/${store.getState().projectId ?? ''}/print`),
        // music_types' format list, in its order, so the menu and the
        // documentation's export table cannot disagree.
        exportMenu: WRITABLE_EXPORT_FORMATS.map(format => ({
          key: format.id,
          label: t(format.labelKey),
          disabled: !hasScore,
          onClick: () => handleExport(format.id),
        })),
        exporting,
        badge: creditBadge,
        themeMenu: THEME_MODE_OPTIONS.map(({ value: mode, labelKey }) => ({
          key: mode,
          label: t(labelKey),
          selected: themeMode === mode,
          onClick: () => store.getState().setThemeMode(mode),
        })),
        docsHref: `/${lang}/docs`,
        onShortcuts: () => store.getState().openDialog('shortcutHelp'),
        developer: {
          enabled: developerMode,
          onToggle: () => store.getState().setDeveloperMode(!developerMode),
          onOpenSettings: () => store.getState().openDialog('devSettings'),
        },
      }}
      renderScore={slot =>
        renderScoreEditor({
          store,
          readOnly: slot.readOnly,
          inspectorOpen: slot.inspectorOpen,
          onToggleInspector: slot.onToggleInspector,
          // The same runner the Replace buttons use, so adding a track
          // behaves like every other generation: the strip appears, the
          // project is locked server-side, and leaving is safe.
          onGenerateTrackJob: request => startJob('generate-track', request),
          onGenerateInsertedBars: generateInsertedBars,
          onVoiceTranscriptionJob: (voiceProjectId, cancel, progress) =>
            setVoiceJob(
              voiceProjectId ? { cancel, progress: progress ?? null } : null
            ),
          onViewportHeight: slot.onViewportHeight,
        })
      }
      /*
        The generation panels are gone: whole-score generation moved to the
        dashboard, and region regeneration is the inspector's three Replace
        buttons, each submitting a job.
      */
      inspector={{
        onReplace: (scope, submission) => startReplacement(scope, submission),
        ...(projectId
          ? { origin: { origin: projectOrigin, projectId, hookContext } }
          : {}),
        ...(lastGeneration
          ? {
              generation: {
                record: lastGeneration,
                // Also while another job is being started, so a Replace in
                // flight cannot be raced by this one.
                generating: generation.generating || startingJob,
                // The same request, with only the locked choices kept and
                // everything else rolled again by the server.
                onGenerateAgain: (lockedKeys, groove) =>
                  startJob(
                    'generate-score',
                    regenerateWithLocks(lastGeneration, lockedKeys, groove)
                  ),
                onVaryGroove: varyDrums,
              },
            }
          : {}),
      }}
      /*
        While a job owns the project a status strip sits above the transport
        rather than a cover over the editor: the notes stream into the sheet
        as they are written. What must not happen meanwhile (an edit, a
        play) is refused by the store's lock, the read-only sheet and the
        disabled Play, not by hiding them.
      */
      statusStrip={
        generating || voiceJob ? (
          <GenerationStatusStrip
            status={
              voiceJob && !generating ? 'transcribing' : generation.status
            }
            onCancel={() =>
              voiceJob && !generating
                ? voiceJob.cancel()
                : void generation.cancel()
            }
            progress={
              voiceJob && !generating ? voiceJob.progress : generation.progress
            }
            live={generation.live}
            error={generation.error}
          />
        ) : null
      }
    >
      <Toasts store={store} />

      <CreateSnapshotDialog
        open={createSnapshotOpen}
        snapshotCount={snapshots.length}
        projectName={projectName}
        {...(history.defaultPublisherName
          ? { defaultPublisherName: history.defaultPublisherName }
          : {})}
        onCreate={(name, publisher, publicName) =>
          void createSnapshot(name, publisher, publicName)
        }
        creating={creatingSnapshot}
        onClose={() => setCreateSnapshotOpen(false)}
      />

      <ManagePublishedDialog
        open={managePublishedOpen}
        snapshots={snapshots}
        onRename={(id, publicName) =>
          history.rename(id, publicName).then(
            () => undefined,
            (err: unknown) => {
              reportError(err, { context: t('errors.renamePublished'), store });
            }
          )
        }
        onClose={() => setManagePublishedOpen(false)}
      />

      <OpenSnapshotDialog
        open={openSnapshotOpen}
        nodes={history.nodes}
        onOpen={id => void openSnapshot(id)}
        opening={openingSnapshot}
        onSnapshotFirst={() => {
          // The non-destructive escape: keep the work, then choose again.
          setOpenSnapshotOpen(false);
          setCreateSnapshotOpen(true);
        }}
        onClose={() => setOpenSnapshotOpen(false)}
      />

      <MidiFileImportWizard
        open={dialogs.midiImport === true}
        onClose={() => store.getState().closeDialog('midiImport')}
        store={store}
        midiService={midiService}
        onError={onImportError}
      />
      <MusicXmlFileImportDialog
        open={dialogs.musicXmlImport === true}
        onClose={() => store.getState().closeDialog('musicXmlImport')}
        store={store}
        musicXmlService={musicXmlService}
        onError={onImportError}
      />
      <ShortcutHelpDialog
        open={dialogs.shortcutHelp === true}
        onClose={() => store.getState().closeDialog('shortcutHelp')}
        lang={lang}
      />
      <ExportScopeDialog
        open={pendingExport !== null}
        hiddenCount={hiddenCount}
        busy={exportScopeChosen}
        onChoose={scope => {
          if (exporting) return;
          const format = pendingExport;
          const plan = format ? planExport(store, format, scope) : null;
          if (!plan) {
            setPendingExport(null);
            return;
          }
          setExportScopeChosen(scope);
          void runExport(() => writeExport(plan)).finally(() => {
            setExportScopeChosen(null);
            setPendingExport(null);
          });
        }}
        onCancel={() => setPendingExport(null)}
      />
      {pendingModule && (
        <TrackerFitDialog
          open
          format={pendingModule.format.toUpperCase()}
          report={pendingModule.report}
          busy={exporting}
          onCancel={() => setPendingModule(null)}
          onConfirm={() => {
            if (exporting) return;
            const pending = pendingModule;
            void runExport(() =>
              pending.write().catch(err => {
                reportError(err, { context: t('errors.moduleExport'), store });
              })
            ).finally(() => setPendingModule(null));
          }}
        />
      )}
      {developerMode &&
        renderDeveloperSettings?.({
          open: dialogs.devSettings === true,
          onClose: () => store.getState().closeDialog('devSettings'),
          store,
        })}
    </AppLayout>
  );
}
