/**
 * What to print, before printing it: a sheet that picks the scope, the paper
 * and the orientation, and hands them to the host's print service.
 *
 * For a host that prints by drawing the pages itself and handing them to the
 * system (`@sudobility/printing`'s page render loop, on React Native): the
 * score has no on-screen print layout to look at first, so the choices are a
 * sheet over the editor. The web prints the document the browser is showing,
 * so its choices sit on a page of their own (`PrintView` of `./web`); both
 * hold the same `PrintOptionFields`.
 *
 * The sheet only decides. Drawing each system into a picture, composing them
 * onto pages and handing the result to the print dialog is the caller's job
 * (`onPrint`), since it needs native surfaces this component does not own.
 */
import { useEffect } from 'react';
import { FormModal } from '@sudobility/ui/components';
import { usePrintOptions } from '@sudobility/printing';
import { WHOLE_SCORE } from '@sudobility/music_drawing';
import type { PrintPlanOptions } from '@sudobility/music_drawing';
import type { PaperSize, Score } from '@sudobility/music_types';
import { useT } from '../host';
import { PrintOptionFields, effectivePrintScope } from './PrintOptionFields';

export type PrintSheetProps = {
  open: boolean;
  score: Score;
  visibleTrackIds: readonly string[];
  onClose: () => void;
  onPrint: (options: PrintPlanOptions) => void;
  /** True while the pages are being drawn: the Print button spins and refuses a press. */
  printing?: boolean;
  /** The scope the sheet opens on, each time it opens (a track id, or the whole score). */
  initialScope?: string;
  /** The remembered paper (about the printer, so kept across printouts); `null` until chosen. */
  paperSize: PaperSize | null;
  onPaperSizeChange: (value: PaperSize) => void;
  /** The paper to assume until one is chosen: the region's. */
  defaultPaperSize: PaperSize;
};

export function PrintSheet({
  open,
  score,
  visibleTrackIds,
  onClose,
  onPrint,
  initialScope,
  printing = false,
  paperSize,
  onPaperSizeChange,
  defaultPaperSize,
}: PrintSheetProps) {
  const t = useT();
  // The shared options hook holds scope and orientation (about this printout)
  // and reflects the remembered paper (about the printer) back through
  // `onPaperSizeChange`: the same split the web print view uses.
  const { scope, setScope, paper, setPaper, orientation, setOrientation } =
    usePrintOptions({
      scope: WHOLE_SCORE,
      rememberedPaper: paperSize,
      defaultPaper: defaultPaperSize,
      onPaperChange: onPaperSizeChange,
    });
  // The sheet opens on a given track's part each time it opens; the hook
  // seeds scope once, so reassert it on open.
  useEffect(() => {
    if (open && initialScope) setScope(initialScope);
  }, [open, initialScope, setScope]);

  return (
    <FormModal
      open={open}
      title={t('print.action')}
      onClose={onClose}
      closeAriaLabel={t('common.closeDialog')}
      actions={[
        { label: t('common.cancel'), onClick: onClose, variant: 'ghost' },
        {
          label: t('print.action'),
          loading: printing,
          /*
            While the pages are being drawn the button draws its spinner, and
            "Preparing pages…" is its accessible name for the wait, where the
            host carries the words: "Print" on a button that cannot print is
            what a screen reader got instead.
          */
          ...(printing && t.exists('print.preparing')
            ? { ariaLabel: t('print.preparing') }
            : {}),
          onClick: () =>
            onPrint({
              // A part whose track has since been deleted prints the whole
              // score rather than nothing.
              scope: effectivePrintScope(score, scope),
              visibleTrackIds,
              paper,
              orientation,
            }),
        },
      ]}
    >
      <PrintOptionFields
        score={score}
        scope={scope}
        onScopeChange={setScope}
        paper={paper}
        onPaperChange={setPaper}
        orientation={orientation}
        onOrientationChange={setOrientation}
      />
    </FormModal>
  );
}
