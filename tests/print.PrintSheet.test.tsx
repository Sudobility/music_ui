/**
 * The shared print sheet and its option fields, on the web sides of their
 * leaves. (`music_app_rn/src/features/print/PrintSheet.test.tsx` holds the
 * React Native side.)
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, screen } from '@testing-library/react';
import type { ReactElement } from 'react';
import { KEY_TEXTS, renderWithHost } from './render';
import { twoTrackScore } from '@sudobility/music_types/test';
import { WHOLE_SCORE } from '@sudobility/music_drawing';
import { PrintSheet, effectivePrintScope } from '../src/print';

const render = (ui: ReactElement) => renderWithHost(ui, { texts: KEY_TEXTS });

describe('PrintSheet', () => {
  afterEach(cleanup);

  const score = twoTrackScore();
  const base = {
    open: true,
    score,
    visibleTrackIds: score.tracks.map(track => track.id),
    onClose: () => {},
    paperSize: null,
    onPaperSizeChange: () => {},
    defaultPaperSize: 'a4' as const,
  };

  it('names its three choices and shows the whole score by default', () => {
    render(<PrintSheet {...base} onPrint={() => {}} />);
    expect(screen.getByLabelText('print.whatToPrint')).toHaveTextContent(
      'print.wholeScore'
    );
    expect(screen.getByLabelText('print.paper')).toBeInTheDocument();
    expect(screen.getByLabelText('print.orientation')).toBeInTheDocument();
  });

  it('hands the chosen options to the host on Print', () => {
    const onPrint = vi.fn();
    render(<PrintSheet {...base} onPrint={onPrint} />);
    fireEvent.click(screen.getByRole('button', { name: 'print.action' }));
    expect(onPrint).toHaveBeenCalledWith({
      scope: WHOLE_SCORE,
      visibleTrackIds: base.visibleTrackIds,
      paper: 'a4',
      orientation: expect.any(String),
    });
  });

  it('opens on the given part', () => {
    const onPrint = vi.fn();
    const part = score.tracks[1]!;
    render(<PrintSheet {...base} initialScope={part.id} onPrint={onPrint} />);
    expect(screen.getByLabelText('print.whatToPrint')).toHaveTextContent(
      part.name
    );
    fireEvent.click(screen.getByRole('button', { name: 'print.action' }));
    expect(onPrint.mock.calls[0]![0].scope).toBe(part.id);
  });

  it('refuses a press and names the wait while the pages are drawn', () => {
    const onPrint = vi.fn();
    render(<PrintSheet {...base} printing onPrint={onPrint} />);
    const button = screen.getByRole('button', { name: 'print.preparing' });
    expect(button).toBeDisabled();
    fireEvent.click(button);
    expect(onPrint).not.toHaveBeenCalled();
  });

  it('falls back to the whole score for a part whose track is gone', () => {
    expect(effectivePrintScope(score, 'no-such-track')).toBe(WHOLE_SCORE);
    expect(effectivePrintScope(score, score.tracks[0]!.id)).toBe(
      score.tracks[0]!.id
    );
    expect(effectivePrintScope(null, score.tracks[0]!.id)).toBe(WHOLE_SCORE);
  });
});
