/**
 * The pane rules around the editor: the sizes, what being a pane means for a
 * screen's padding and its side insets, and the frames.
 */
import type { ReactNode } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { renderHook, screen } from '@testing-library/react';
import {
  DETAIL_MAX_WIDTH,
  DETAIL_MIN_WIDTH,
  DETAIL_PADDING,
  DetailPane,
  EmbeddedScreen,
  PHONE_PRIMARY_PANEL_WIDTH,
  PRIMARY_PANEL_WIDTH,
  ScreenBackBar,
  SideClearance,
  routeKey,
  useContentPadding,
  useDetailScrollPadding,
  useEmbedded,
  usePrimaryPanelWidth,
  useSidesHandled,
} from '../src/layout';
import { KEY_TEXTS, renderWithHost } from './render';

const INSETS = { left: 59, right: 21 };
const BOTH = { left: true, right: true };

describe('pane sizes', () => {
  it('gives a phone a narrower list than a tablet or a desktop', () => {
    expect(PHONE_PRIMARY_PANEL_WIDTH).toBe(240);
    expect(PRIMARY_PANEL_WIDTH).toBe(320);
    // No form-factor service registered: a desktop surface.
    expect(renderHook(() => usePrimaryPanelWidth()).result.current).toBe(320);
  });

  it('splits wherever the list and a 280-point detail fit', () => {
    expect(DETAIL_MIN_WIDTH).toBe(280);
    expect(DETAIL_MAX_WIDTH).toBe(1024);
  });

  it('identifies a route by name and params', () => {
    expect(routeKey(null)).toBe('');
    expect(routeKey({ name: 'Topic', params: { id: 'a' } })).not.toBe(
      routeKey({ name: 'Topic', params: { id: 'b' } })
    );
    expect(routeKey({ name: 'Home' })).toBe(routeKey({ name: 'Home' }));
  });
});

describe('a pane', () => {
  const pane = ({ children }: { children: ReactNode }) => (
    <EmbeddedScreen>{children}</EmbeddedScreen>
  );
  const drilledIn = ({ children }: { children: ReactNode }) => (
    <EmbeddedScreen sidesHandled={false}>{children}</EmbeddedScreen>
  );

  it('is not one without a provider, and clears its own sides', () => {
    expect(renderHook(() => useEmbedded()).result.current).toBe(false);
    expect(renderHook(() => useSidesHandled()).result.current).toBe(false);
    expect(renderHook(() => useContentPadding(16)).result.current).toBe(16);
    expect(
      renderHook(() => useDetailScrollPadding({ insets: INSETS, edges: BOTH }))
        .result.current
    ).toEqual({
      gap: 16,
      paddingTop: 16,
      paddingBottom: 16,
      paddingLeft: 16 + 59,
      paddingRight: 16 + 21,
    });
  });

  it('takes the detail padding, and leaves the sides to the split view beside the list', () => {
    expect(
      renderHook(() => useContentPadding(16), { wrapper: pane }).result.current
    ).toBe(DETAIL_PADDING);
    expect(
      renderHook(
        () => useDetailScrollPadding({ insets: INSETS, edges: BOTH, gap: 8 }),
        { wrapper: pane }
      ).result.current
    ).toEqual({
      gap: 8,
      paddingTop: 24,
      paddingBottom: 24,
      paddingLeft: 24,
      paddingRight: 24,
    });
  });

  it('clears the sides itself when drawn full-width, and only the edges the rule names', () => {
    expect(
      renderHook(
        () =>
          useDetailScrollPadding({
            insets: INSETS,
            edges: { left: true, right: false },
          }),
        { wrapper: drilledIn }
      ).result.current
    ).toMatchObject({ paddingLeft: 24 + 59, paddingRight: 24 });
  });

  it('frames its content as a pane, capped to the reading column when asked', () => {
    function Probe() {
      return <span>{useEmbedded() ? 'as a pane' : 'as a screen'}</span>;
    }
    const { container } = renderWithHost(
      <DetailPane capped left={59}>
        <Probe />
      </DetailPane>
    );
    expect(screen.getByText('as a pane')).toBeInTheDocument();
    const widths = Array.from(container.querySelectorAll('div')).map(
      node => node.style.width || node.style.maxWidth
    );
    expect(widths).toContain('59px');
    expect(widths).toContain('1024px');
  });

  it('holds content clear of exactly the insets it is told', () => {
    const { container } = renderWithHost(
      <SideClearance left={0} right={21}>
        <span>content</span>
      </SideClearance>
    );
    const spacers = Array.from(container.querySelectorAll('div')).filter(
      node => node.style.width !== ''
    );
    expect(spacers.map(node => node.style.width)).toEqual(['21px']);
  });
});

describe('ScreenBackBar', () => {
  it('draws nothing where the platform offers its own way back', () => {
    // The web: the browser's Back. Only macOS draws the control.
    const { container } = renderWithHost(
      <ScreenBackBar canGoBack onBack={vi.fn()} />,
      { texts: KEY_TEXTS }
    );
    expect(container).toBeEmptyDOMElement();
  });
});
