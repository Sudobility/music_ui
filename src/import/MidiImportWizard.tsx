/**
 * The MIDI import sheet for a host that has already read the file: it is
 * handed the file's analysis, shows `MidiImportForm`, and hands back the
 * options to import with.
 *
 * **It opens pre-filled and answerable in one press.** `defaultOptions` turns
 * the analysis into a complete answer: every non-empty track included, a clef
 * guessed per track from its note centroid, and the grid the file is *already
 * written on* rather than a straight one imposed on it.
 *
 * The React Native apps use it as it is (the OS picker and the document are
 * theirs). The web's flow, which also picks the file and writes the app
 * store, is `MidiFileImportWizard` in `./web`, over the same form.
 */
import { useEffect, useState } from 'react';
import { Box, FormModal, Text } from '@sudobility/ui/components';
import {
  canImportMidi,
  describeMidiImportPreview,
  patchMidiImportOptions,
} from '@sudobility/music_lib';
import type {
  MidiImportOptions,
  MidiImportPatch,
  MidiSummary,
} from '@sudobility/music_lib';
import type { Score } from '@sudobility/music_types';
import { useT } from '../host';
import { MidiImportForm, type MidiImportPreview } from './MidiImportForm';

export type MidiImportWizardProps = {
  open: boolean;
  /** The file's own analysis; `null` before one has been read. */
  summary: MidiSummary | null;
  defaultOptions: (summary: MidiSummary) => MidiImportOptions;
  onCancel: () => void;
  onImport: (options: MidiImportOptions) => void;
  /** A trial import with the options as they stand. Left out, no preview is offered. */
  onPreview?: (
    options: MidiImportOptions
  ) => { score: Score; warnings: readonly string[] } | null;
  /**
   * The import is under way: Import spins and the sheet stays up, every way
   * out refused, until the document is there.
   */
  importing?: boolean;
};

function ignore(): void {}

export function MidiImportWizard({
  open,
  summary,
  defaultOptions,
  onCancel,
  onImport,
  onPreview,
  importing = false,
}: MidiImportWizardProps) {
  const t = useT();
  const [preview, setPreview] = useState<MidiImportPreview | null>(null);
  const [previewError, setPreviewError] = useState<string | null>(null);
  const [options, setOptions] = useState<MidiImportOptions | null>(null);

  /*
    Re-seeded from each file's analysis rather than carried across: the grid,
    the clefs and the track list are all answers *about this file*, and
    keeping the last file's would silently apply them to the next one.
  */
  useEffect(() => {
    setOptions(summary ? defaultOptions(summary) : null);
    setPreview(null);
    setPreviewError(null);
  }, [defaultOptions, summary]);

  if (!summary || !options) return null;

  // A preview describes the options it was made with: any change retires it.
  const patch = (next: MidiImportPatch): void => {
    setPreview(null);
    setPreviewError(null);
    setOptions(current =>
      current ? patchMidiImportOptions(current, next) : current
    );
  };

  const showPreview = (): void => {
    setPreviewError(null);
    try {
      const result = onPreview?.(options);
      if (!result) return;
      setPreview({
        ...describeMidiImportPreview(result.score, t('importMidi.previewNone')),
        warnings: result.warnings,
      });
    } catch (error) {
      setPreview(null);
      setPreviewError(error instanceof Error ? error.message : String(error));
    }
  };

  return (
    <FormModal
      open={open}
      title={t('importMidi.fileKind')}
      onClose={importing ? ignore : onCancel}
      saving={importing}
      actions={[
        {
          label: t('common.cancel'),
          onClick: onCancel,
          variant: 'ghost',
          disabled: importing,
        },
        {
          label: t('dashboard.importMidi'),
          onClick: () => onImport(options),
          variant: 'primary',
          loading: importing,
          // Importing nothing produces an empty score, which is not what
          // anybody means by it.
          ...(canImportMidi(options) ? {} : { disabled: true }),
        },
      ]}
      closeAriaLabel={t('common.closeDialog')}
      size='large'
    >
      <Box className='flex flex-col gap-4 p-1'>
        <Text className='text-muted-foreground text-base'>
          {t('importMidi.description')}
        </Text>
        <MidiImportForm
          summary={summary}
          options={options}
          onPatch={patch}
          {...(onPreview ? { onPreview: showPreview } : {})}
          previewDisabled={importing || !canImportMidi(options)}
          preview={preview}
          previewError={previewError}
        />
      </Box>
    </FormModal>
  );
}
