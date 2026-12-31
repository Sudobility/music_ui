/**
 * The print view: the score laid out for paper, with the controls that choose
 * what goes on it.
 *
 * A route of its own rather than an overlay, because printing prints the whole
 * document: mounting only this is simpler than hiding the editor's chrome
 * with print rules.
 *
 * It is the page of a host that prints the document it is showing (the
 * browser: `window.print()`, an `@page` rule, `@media print`, one canvas per
 * system), so the choices live on the page being printed. Those four things
 * are the host's (`./print-page-host`); the layout, the options, the plan,
 * the draw gate and the texts are here. A host that draws its own pages
 * (React Native) uses the shared `PrintSheet` instead; both hold the same
 * `PrintOptionFields`.
 *
 * The cross-platform pieces are `@sudobility/printing`: `usePrintOptions` holds
 * the scope/paper/orientation choices (and reflects the remembered paper),
 * `pageCss` emits the `@page` rule from one geometry, `useDrawGate` spins Print
 * until every page has drawn, and `PrintSlice` carries the never-break-here
 * rule. What reaches paper (the part or the marked full score, the
 * pagination) is still music_drawing's `printPlan`, shared with the native app.
 */
import { useMemo, useRef, useState } from 'react';
import { Box, Button, Text } from '@sudobility/ui/components';
import { selectVisibleTrackIds } from '@sudobility/music_editing';
import type { EditorStoreApi } from '@sudobility/music_lib';
import { WHOLE_SCORE, printPlan } from '@sudobility/music_drawing';
import { defaultPaperSizeFor } from '@sudobility/music_types';
import {
  PrintSlice,
  pageCss,
  useDrawGate,
  usePrintOptions,
} from '@sudobility/printing';
import { PendingButton } from '../controls';
import { useT } from '../host';
import { PrintOptionFields } from './PrintOptionFields';
import { PrintSystem } from './PrintSystem';
import { PRINT_CSS } from './print-css';
import { printPageHost } from './print-page-host';

export type PrintViewProps = {
  store: EditorStoreApi;
  onBack: () => void;
};

export function PrintView({ store, onBack }: PrintViewProps) {
  const t = useT();
  const { Style, print, languages } = printPageHost();
  const score = store(s => s.score);
  const visibleTrackIds = store(selectVisibleTrackIds);

  /*
    The paper is remembered (the `paperSize` device pref), because a reader's
    printer does not change between printouts; until they choose one it follows
    the browser's region — Letter where the region prints on Letter, A4
    elsewhere. Scope and orientation are about this printout, so `usePrintOptions`
    holds them locally and reflects the remembered paper back through
    `onPaperChange`.
  */
  const chosenPaper = store(s => s.paperSize);
  const [regionPaper] = useState(() => defaultPaperSizeFor([...languages()]));
  const {
    scope,
    setScope,
    paper,
    setPaper,
    orientation,
    setOrientation,
    geometry,
  } = usePrintOptions({
    scope: WHOLE_SCORE,
    rememberedPaper: chosenPaper ?? null,
    defaultPaper: regionPaper,
    onPaperChange: value => store.getState().setPaperSize(value),
  });

  /**
   * Everything that decides what reaches paper — which score (a part written
   * for its instrument, or the marked full score in concert pitch), which
   * tracks, which systems go on which page and for whose page turns — is
   * music_drawing's `printPlan`, because the native app prints the same
   * document. This view only picks the options and draws the slices.
   *
   * The plan draws through `displayScore`, so a note under an `8va` prints
   * where it is written.
   */
  const plan = useMemo(
    () =>
      score
        ? printPlan(score, { scope, visibleTrackIds, paper, orientation })
        : null,
    [score, scope, visibleTrackIds, paper, orientation]
  );
  // `PrintSystem` takes a mutable array; the plan's is read-only by contract.
  const trackIds = useMemo(() => (plan ? [...plan.trackIds] : []), [plan]);

  /*
    Print waits for the pages. Every system is drawn into its own canvas after
    the view commits, and a long score is seconds of VexFlow — so pressing
    Print before the last canvas has been drawn sent blank systems to paper.
    `useDrawGate` spins the button and refuses a press until every system of the
    current plan has reported itself drawn; a new plan restarts the count.
  */
  const systemCount = plan
    ? plan.pages.reduce((count, page) => count + page.systemIndices.length, 0)
    : 0;
  const { ready, markDrawn, reset } = useDrawGate(systemCount);
  // Reset the count the instant the plan changes, during render and so before
  // the new systems' draw effects run. A reset in an effect runs *after* the
  // child `PrintSystem` effects — children commit before parents — so it would
  // wipe the very draws it means to precede, and the button would spin forever.
  const planRef = useRef(plan);
  if (planRef.current !== plan) {
    planRef.current = plan;
    reset();
  }
  const preparing = systemCount > 0 && !ready;

  return (
    // The paper is white whatever the theme: this is the sheet, not the app.
    <Box className='min-h-screen bg-white text-black'>
      {/*
        The printer's page and the packer's page must be the same page. Both
        come from one `PageGeometry` via `pageCss`; a second margin written into
        a stylesheet is how they silently drift apart.
      */}
      <Style css={pageCss(geometry)} />
      <Style css={PRINT_CSS} />
      {/*
        The bar is the app's, so it takes the theme; only the paper under it
        is white. On the white wrapper a ghost button's ink is the dark
        theme's light grey, which is nearly the colour of the page.
      */}
      <Box className='print-chrome border-border bg-background text-foreground flex flex-row flex-wrap items-center gap-3 border-b px-4 py-3'>
        <PrintOptionFields
          layout='inline'
          score={score}
          scope={scope}
          onScopeChange={setScope}
          paper={paper}
          onPaperChange={setPaper}
          orientation={orientation}
          onOrientationChange={setOrientation}
        />

        <PendingButton
          type='button'
          variant='primary'
          onClick={() => print()}
          pending={preparing}
          pendingLabel={t('print.preparing')}
        >
          {t('print.action')}
        </PendingButton>
        <Button type='button' variant='ghost' onClick={onBack}>
          {t('print.backToEditor')}
        </Button>
      </Box>

      {plan && plan.pages.length > 0 ? (
        <Box className='print-pages mx-auto max-w-[1000px] px-4 py-6'>
          {plan.pages.map((page, pageIndex) => (
            <Box
              key={pageIndex}
              testID={`print-page-${pageIndex}`}
              className='print-page'
            >
              {page.systemIndices.map(systemIndex => (
                <PrintSlice key={systemIndex}>
                  <PrintSystem
                    score={plan.score}
                    slice={plan.slices[systemIndex]}
                    trackIds={trackIds}
                    onDrawn={markDrawn}
                  />
                </PrintSlice>
              ))}
            </Box>
          ))}
        </Box>
      ) : (
        <Text as='p' className='px-4 py-6 text-sm text-neutral-600'>
          {t('print.nothingToPrint')}
        </Text>
      )}
    </Box>
  );
}
