/**
 * The MIDI import flow that also picks the file and writes the store (spec
 * §15): choose a file, see the shared `MidiImportForm` (per-track summary
 * with include + target-clef controls, quantization/cleanup controls, the
 * performance-timing warning, a text preview of the would-be import), and a
 * single-command Import.
 *
 * One flow for both platforms: the file comes from `FileImportModal`'s
 * chooser (the browser's file input on the web, the app's registered picker
 * on React Native) as a `PickedFile`, and the score lands in the `store` it
 * is given. A host that reads the file itself and owns its documents (the
 * React Native apps' document windows) shows the same form through
 * `MidiImportWizard` instead.
 *
 * Import always lands as exactly one undoable command (spec §15: "Import
 * must be one undoable operation"): when no project is open yet (the
 * dashboard's "Import MIDI" button), a brand-new project is created with
 * the imported score already committed (nothing to confirm: there is no
 * existing work to lose); when a project is already open (the app bar's
 * import menu), replacing its score is a destructive edit and is
 * confirmed first, then dispatched via `importScoreCommand`.
 */
import { useState } from 'react';
import type { PickedFile } from '@sudobility/ui/components';
import { defaultMidiImportOptions } from '@sudobility/music_codecs';
import { importScore } from '@sudobility/music_editing';
import {
  canImportMidi,
  describeMidiImportPreview,
  patchMidiImportOptions,
  useAppStore,
} from '@sudobility/music_lib';
import type {
  EditorStoreApi,
  MidiImportOptions,
  MidiImportPatch,
  MidiSummary,
} from '@sudobility/music_lib';
import type { MidiImportResult } from '@sudobility/music_types';
import { ConfirmDialog } from '../dialogs/ConfirmDialog';
import { useT } from '../host';
import { FileImportModal } from './FileImportModal';
import { MidiImportForm } from './MidiImportForm';
import { pickedFileBuffer } from './file-chooser';

/** The parse half of the wizard, injectable so tests can force a failure. */
export type MidiImportApi = {
  analyze(buffer: ArrayBuffer): Promise<MidiSummary>;
  import(
    buffer: ArrayBuffer,
    options: MidiImportOptions
  ): Promise<MidiImportResult>;
};

export type MidiFileImportWizardProps = {
  open: boolean;
  onClose: () => void;
  /** Defaults to the app-wide singleton (`useAppStore`); tests inject an isolated store via `createAppStore()`. */
  store?: EditorStoreApi;
  /**
   * Defaults to the real parser. Tests inject a fake to drive the failure
   * branches without crafting corrupt MIDI bytes.
   *
   * This used to be a `MidiService`, whose job was to run the same two
   * functions on a worker thread. That worker was removed — parsing is a
   * one-shot action behind this modal, where the main thread is doing nothing
   * else — so the seam is now just the two functions, still promise-returning
   * because `handleFile` awaits the file read either way.
   */
  /**
   * The MIDI analyze/import pair, injected by the host — built from the app's
   * `getAppServices().io` (`analyzeMidi`/`openMidi`). Required so this shared
   * dialog reaches no composition root of its own; tests pass a fake.
   */
  midiService: MidiImportApi;
  /** Called after a successful import that created a brand-new project (no project was open), with the new project's id -- e.g. the dashboard navigates to `/project/:id`. */
  onImportedNewProject?: (projectId: string) => void;
  /**
   * Always takes the "create a new project" path, even if `store` still has
   * a `projectId` set from a previously-open project (e.g. the dashboard's
   * import buttons: the shared app-wide store's last-open project lingers
   * after navigating back to `/`, but the dashboard has no "current
   * project" to confirm replacing). Defaults to `false` (the app bar's
   * import menu, used from inside an already-open project, wants the
   * normal confirm-then-replace behavior).
   */
  forceNewProject?: boolean;
  /** Reports a failure (context + error) to the host's toast queue; the app binds it to `reportError`. */
  onError: (err: unknown, context: string) => void;
};

export function MidiFileImportWizard({
  open,
  onClose,
  store = useAppStore,
  midiService,
  onImportedNewProject,
  forceNewProject = false,
  onError,
}: MidiFileImportWizardProps) {
  const t = useT();
  const service = midiService;

  const [fileName, setFileName] = useState<string | null>(null);
  const [fileBuffer, setFileBuffer] = useState<ArrayBuffer | null>(null);
  const [summary, setSummary] = useState<MidiSummary | null>(null);
  const [options, setOptions] = useState<MidiImportOptions | null>(null);
  const [preview, setPreview] = useState<{
    noteCount: number;
    text: string;
    warnings: string[];
  } | null>(null);
  const [busy, setBusy] = useState(false);
  /** Which CTA started the current work, so that one spins: Preview or Import. */
  const [pressed, setPressed] = useState<'preview' | 'import' | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [confirmingReplace, setConfirmingReplace] = useState(false);

  const reset = (): void => {
    setFileName(null);
    setFileBuffer(null);
    setSummary(null);
    setOptions(null);
    setPreview(null);
    setError(null);
    setBusy(false);
    setPressed(null);
  };

  const handleClose = (): void => {
    reset();
    onClose();
  };

  const handleFile = async (file: PickedFile): Promise<void> => {
    setBusy(true);
    setError(null);
    try {
      const buffer = await pickedFileBuffer(file);
      const parsedSummary = await service.analyze(buffer);
      setFileName(file.name);
      setFileBuffer(buffer);
      setSummary(parsedSummary);
      setOptions(defaultMidiImportOptions(parsedSummary));
      setPreview(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  };

  const handlePreview = async (): Promise<void> => {
    if (!fileBuffer || !options || busy) return;
    setBusy(true);
    setPressed('preview');
    setError(null);
    try {
      const result = await service.import(fileBuffer, options);
      setPreview({
        ...describeMidiImportPreview(result.score, t('importMidi.previewNone')),
        warnings: result.warnings,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
      setPressed(null);
    }
  };

  const commitImport = async (): Promise<void> => {
    if (!fileBuffer || !options || busy) return;
    setBusy(true);
    setPressed('import');
    setError(null);
    try {
      const result = await service.import(fileBuffer, options);
      const hasProject =
        !forceNewProject && store.getState().projectId !== null;
      if (hasProject) {
        importScore(store, result.score);
        handleClose();
      } else {
        await store.getState().newProject({
          name: fileName ?? result.score.metadata.title,
          score: result.score,
          origin: {
            kind: 'imported',
            format: 'midi',
            ...(fileName ? { fileName } : {}),
          },
        });
        const projectId = store.getState().projectId;
        handleClose();
        if (projectId) onImportedNewProject?.(projectId);
      }
    } catch (err) {
      onError(err, t('errors.midiImport'));
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
      setPressed(null);
    }
  };

  const handleImportClick = (): void => {
    if (!forceNewProject && store.getState().projectId !== null) {
      setConfirmingReplace(true);
    } else {
      void commitImport();
    }
  };

  /*
    Every change goes through `patchMidiImportOptions`, which owns the field
    rules — the split point clamped to MIDI 0-127 with 0 kept as a note, the
    minimum duration floored at 0 — shared with the native sheet.
  */
  const patchOptions = (patch: MidiImportPatch): void => {
    setOptions(prev => (prev ? patchMidiImportOptions(prev, patch) : prev));
  };

  return (
    <>
      <FileImportModal
        open={open}
        title={t('dashboard.importMidi')}
        accept='.mid,.midi,audio/midi'
        fileKind={t('importMidi.fileKind')}
        fileName={fileName}
        onFile={file => void handleFile(file)}
        onPickError={err => onError(err, t('errors.midiImport'))}
        busy={busy}
        busyLabel={t('import.readingFile')}
        error={error}
        canImport={Boolean(summary) && canImportMidi(options)}
        onImport={handleImportClick}
        importing={pressed === 'import'}
        onClose={handleClose}
        size='large'
        description={t('importMidi.description')}
      >
        {summary && options && (
          <MidiImportForm
            summary={summary}
            options={options}
            onPatch={patchOptions}
            onPreview={() => void handlePreview()}
            previewDisabled={busy}
            previewPending={pressed === 'preview'}
            preview={preview}
          />
        )}
      </FileImportModal>

      <ConfirmDialog
        open={confirmingReplace}
        title={t('importXml.replaceTitle')}
        message={t('importMidi.replaceMessage')}
        confirmLabel={t('importXml.replace')}
        onCancel={() => setConfirmingReplace(false)}
        onConfirm={() => {
          setConfirmingReplace(false);
          void commitImport();
        }}
      />
    </>
  );
}
