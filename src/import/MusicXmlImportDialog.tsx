/**
 * The MusicXML import sheet for a host that has already read the file: the
 * file's name, `MusicXmlImportSummary`, and Import.
 *
 * The React Native apps use it as it is (the OS picker and the document are
 * theirs). The web's flow, which also picks the file and writes the app
 * store, is `MusicXmlFileImportDialog` in `./web`, over the same summary.
 */
import { Box, FormModal, Text } from '@sudobility/ui/components';
import type { Score } from '@sudobility/music_types';
import { useT } from '../host';
import { MusicXmlImportSummary } from './MusicXmlImportSummary';

export type MusicXmlImportDialogProps = {
  open: boolean;
  score: Score;
  warnings: readonly string[];
  fileName?: string;
  /** The import is under way: Import spins and the sheet stays up. */
  importing: boolean;
  onClose: () => void;
  onImport: () => void;
};

export function MusicXmlImportDialog({
  open,
  score,
  warnings,
  fileName,
  importing,
  onClose,
  onImport,
}: MusicXmlImportDialogProps) {
  const t = useT();
  return (
    <FormModal
      open={open}
      title={t('dashboard.importMusicXml')}
      onClose={() => {
        if (!importing) onClose();
      }}
      closeAriaLabel={t('common.closeDialog')}
      actions={[
        {
          label: t('common.cancel'),
          onClick: onClose,
          variant: 'ghost',
          disabled: importing,
        },
        {
          label: t('dashboard.importMusicXml'),
          onClick: onImport,
          variant: 'primary',
          loading: importing,
        },
      ]}
    >
      <Box className='flex flex-col gap-2'>
        {fileName ? <Text>{fileName}</Text> : null}
        <MusicXmlImportSummary score={score} warnings={warnings} />
      </Box>
    </FormModal>
  );
}
