/**
 * The MusicXML import flow that also picks the file and writes the store
 * (spec §17): choose a file, see the shared `MusicXmlImportSummary` (the
 * counts and the ignored-elements report), and Import. It lands as one
 * undoable command, via the same new-project-or-confirmed-replace flow
 * `MidiFileImportWizard` uses.
 *
 * One flow for both platforms: the file comes from `FileImportModal`'s
 * chooser as a `PickedFile` and the score lands in the `store` it is given.
 * A host that reads the file itself and owns its documents (the React Native
 * apps' document windows) shows the same summary through
 * `MusicXmlImportDialog` instead.
 */
import { useState } from 'react';
import type { PickedFile } from '@sudobility/ui/components';
import { importScore } from '@sudobility/music_editing';
import { useAppStore } from '@sudobility/music_lib';
import type { EditorStoreApi } from '@sudobility/music_lib';
import type { MusicXmlImportResult } from '@sudobility/music_types';
import { ConfirmDialog } from '../dialogs/ConfirmDialog';
import { useT } from '../host';
import { FileImportModal } from './FileImportModal';
import { MusicXmlImportSummary } from './MusicXmlImportSummary';

export type MusicXmlFileImportDialogProps = {
  open: boolean;
  onClose: () => void;
  /** Defaults to the app-wide singleton (`useAppStore`); tests inject an isolated store via `createAppStore()`. */
  store?: EditorStoreApi;
  /**
   * Defaults to `io.openMusicXml`; tests inject a fake.
   *
   * The dialog no longer builds a service around `io.xmlParser` — music_io owns
   * that pairing now, so `xmlParser` has left the app's field of view.
   */
  /**
   * The MusicXML import, injected by the host — built from the app's
   * `getAppServices().io.openMusicXml` with its localized warning copy.
   * Required so this shared dialog reaches no composition root; tests pass a fake.
   */
  musicXmlService: { import(text: string): Promise<MusicXmlImportResult> };
  /** Called after a successful import that created a brand-new project (no project was open), with the new project's id. */
  onImportedNewProject?: (projectId: string) => void;
  /** Always takes the "create a new project" path, even if `store` still has a `projectId` set from a previously-open project (see `MidiImportWizard`'s identical prop for why). Defaults to `false`. */
  forceNewProject?: boolean;
  /** Reports a failure (context + error) to the host's toast queue; the app binds it to `reportError`. */
  onError: (err: unknown, context: string) => void;
};

export function MusicXmlFileImportDialog({
  open,
  onClose,
  store = useAppStore,
  musicXmlService,
  onImportedNewProject,
  forceNewProject = false,
  onError,
}: MusicXmlFileImportDialogProps) {
  const t = useT();
  const service = musicXmlService;

  const [fileName, setFileName] = useState<string | null>(null);
  const [result, setResult] = useState<MusicXmlImportResult | null>(null);
  const [busy, setBusy] = useState(false);
  /** Writing a new project after Import was pressed: the button spins meanwhile. */
  const [importing, setImporting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirmingReplace, setConfirmingReplace] = useState(false);

  const reset = (): void => {
    setFileName(null);
    setResult(null);
    setError(null);
    setBusy(false);
  };

  const handleClose = (): void => {
    reset();
    onClose();
  };

  const handleFile = async (file: PickedFile): Promise<void> => {
    setBusy(true);
    setError(null);
    try {
      const text = await file.text();
      const imported = await service.import(text);
      setFileName(file.name);
      setResult(imported);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  };

  const commitImport = (): void => {
    if (!result || importing) return;
    const hasProject = !forceNewProject && store.getState().projectId !== null;
    if (hasProject) {
      importScore(store, result.score);
      handleClose();
      return;
    }
    setImporting(true);
    void store
      .getState()
      .newProject({
        name: fileName ?? result.score.metadata.title,
        score: result.score,
        origin: {
          kind: 'imported',
          format: 'musicxml',
          ...(fileName ? { fileName } : {}),
        },
      })
      .then(() => {
        const projectId = store.getState().projectId;
        handleClose();
        if (projectId) onImportedNewProject?.(projectId);
      })
      .catch((err: unknown) => onError(err, t('errors.musicXmlImport')))
      .finally(() => setImporting(false));
  };

  const handleImportClick = (): void => {
    if (!forceNewProject && store.getState().projectId !== null)
      setConfirmingReplace(true);
    else commitImport();
  };

  return (
    <>
      <FileImportModal
        open={open}
        title={t('dashboard.importMusicXml')}
        accept='.musicxml,.xml,application/vnd.recordare.musicxml+xml'
        fileKind={t('importXml.fileKind')}
        fileName={fileName}
        onFile={file => void handleFile(file)}
        onPickError={err => onError(err, t('errors.musicXmlImport'))}
        busy={busy}
        busyLabel={t('importXml.reading')}
        error={error}
        canImport={Boolean(result)}
        onImport={handleImportClick}
        importing={importing}
        onClose={handleClose}
        description={t('importXml.description')}
      >
        {result && (
          <MusicXmlImportSummary
            score={result.score}
            warnings={result.warnings}
          />
        )}
      </FileImportModal>

      <ConfirmDialog
        open={confirmingReplace}
        title={t('importXml.replaceTitle')}
        message={t('importXml.replaceMessage')}
        confirmLabel={t('importXml.replace')}
        onCancel={() => setConfirmingReplace(false)}
        onConfirm={() => {
          setConfirmingReplace(false);
          commitImport();
        }}
      />
    </>
  );
}
