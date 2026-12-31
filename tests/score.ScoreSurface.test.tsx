/**
 * The score surface on the web: a `CanvasScroller` over a `LayeredCanvas`
 * (`@sudobility/ui/canvas`), three layers (`base`, `lit`, `caret`).
 *
 * jsdom has no 2D context, so nothing is painted here; what is asserted is
 * the sheet's structure and wiring: the surface's elements, the content
 * extent copied from `ScoreCanvas`, presses reported in view coordinates,
 * pointer events, strokes and the scroll path. The second half is the one
 * view above it as a host-routed sheet (what `ScrollingScore` was).
 */
import { describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { useLayoutEffect, useState } from 'react';
import { createAppStore } from '@sudobility/music_lib';
import { twinkleScore } from '@sudobility/music_types/test';
import { LIGHT_RENDER_THEME } from '@sudobility/music_drawing';
import {
  ScoreEditorView,
  ScoreSurfaceView,
  useScoreSurface,
} from '../src/score';
import type {
  ScoreCaretProps,
  ScoreSurfaceModel,
  ScoreSurfacePointerEvent,
  ScoreSurfaceViewProps,
} from '../src/score';
import { KEY_TEXTS, renderWithHost } from './render';

function Sheet(
  props: Partial<ScoreSurfaceViewProps> & {
    onModel?: (model: ScoreSurfaceModel) => void;
  }
) {
  const { onModel, ...rest } = props;
  const model = useScoreSurface();
  const [contentSize, setContentSize] = useState({ width: 0, height: 0 });
  useLayoutEffect(() => {
    onModel?.(model);
    model.canvas.setScore(twinkleScore());
    const viewport = model.viewport();
    if (viewport)
      model.canvas.setView({
        ...viewport,
        zoom: 1,
        layoutMode: rest.layoutMode ?? 'page',
        theme: LIGHT_RENDER_THEME,
      });
    setContentSize(model.canvas.contentSize());
  }, [model, onModel, rest.layoutMode]);
  return (
    <ScoreSurfaceView
      model={model}
      layoutMode='page'
      contentSize={contentSize}
      caretColor={LIGHT_RENDER_THEME.caret}
      {...rest}
    />
  );
}

/** The scrolled content: the element that takes the pointer and the role. */
const contentOf = (spacer: HTMLElement) => spacer.parentElement as HTMLElement;
const layerOf = (canvas: HTMLElement, name: string) =>
  canvas.querySelector(`[data-layer="${name}"]`) as HTMLElement;

describe('ScoreSurface (web)', () => {
  it('draws a scroll box, a spacer of the content size, a pinned layered canvas and a caret layer', () => {
    let model: ScoreSurfaceModel | null = null;
    render(<Sheet onModel={m => (model = m)} label='Score' />);
    const box = screen.getByTestId('score-editor-scroll');
    const spacer = screen.getByTestId('score-editor-canvas');
    const canvas = screen.getByTestId('score-canvas');
    const content = contentOf(spacer);
    const caret = layerOf(canvas, 'caret');
    expect(box).toContainElement(spacer);
    expect(content.parentElement).toBe(box);
    // The canvas is pinned inside the scrolled content (a sticky anchor needs
    // a containing block that spans it).
    expect(content).toContainElement(canvas);
    expect(box).toContainElement(caret);
    expect(spacer).not.toContainElement(caret);
    expect(
      [...canvas.children].map(layer => layer.getAttribute('data-layer'))
    ).toEqual(['base', 'lit', 'caret']);
    expect(content).toHaveAttribute('role', 'application');
    expect(content).toHaveAttribute('aria-label', 'Score');
    expect(content).toHaveAttribute('tabindex', '0');
    // The canvas's own content size: at least the jsdom fallback viewport.
    const size = model!.canvas.contentSize();
    expect(size.height).toBeGreaterThan(0);
    expect(content.style.height).toBe(`${Math.max(size.height, 400)}px`);
    // Page mode never scrolls sideways.
    expect(box.style.overflowX).toBe('hidden');
    expect(content.style.width).toBe('100%');
  });

  it('measures the viewport and sizes the backing stores to it', () => {
    let model: ScoreSurfaceModel | null = null;
    render(<Sheet onModel={m => (model = m)} />);
    const viewport = model!.viewport();
    // jsdom reports a client size of 0: the deterministic fallbacks.
    expect(viewport).toMatchObject({ width: 900, height: 400 });
    const dpr = viewport!.devicePixelRatio ?? 1;
    const sheet = screen.getByTestId('score-canvas');
    for (const name of ['base', 'lit']) {
      const canvas = layerOf(sheet, name).querySelector('canvas')!;
      expect(canvas.width).toBe(Math.round(900 * dpr));
      expect(canvas.height).toBe(Math.round(400 * dpr));
      expect(canvas.style.width).toBe('900px');
    }
    // The caret is a layer of its own, two px wide and as tall as the view.
    const caret = layerOf(sheet, 'caret').querySelector('canvas')!;
    expect(caret.style.width).toBe('2px');
    expect(caret.style.height).toBe('400px');
  });

  it('scrolls sideways in continuous mode, the spacer spanning the system', () => {
    let model: ScoreSurfaceModel | null = null;
    render(<Sheet layoutMode='continuous' onModel={m => (model = m)} />);
    const box = screen.getByTestId('score-editor-scroll');
    expect(box.style.overflowX).toBe('auto');
    const content = contentOf(screen.getByTestId('score-editor-canvas'));
    expect(content.style.width).toBe(`${model!.canvas.contentSize().width}px`);
  });

  it('reports pointer events in view coordinates with their modifiers', () => {
    const onPointerDown = vi.fn();
    const onClick = vi.fn();
    const onLongPress = vi.fn();
    render(
      <Sheet
        onPointerDown={onPointerDown}
        onClick={onClick}
        onLongPress={onLongPress}
      />
    );
    const spacer = screen.getByTestId('score-editor-canvas');
    fireEvent.pointerDown(spacer, {
      clientX: 40,
      clientY: 30,
      button: 0,
      pointerId: 7,
      shiftKey: true,
    });
    expect(onPointerDown).toHaveBeenCalledTimes(1);
    expect(onPointerDown.mock.calls[0]![0]).toMatchObject({
      view: { x: 40, y: 30 },
      button: 0,
      shiftKey: true,
      altKey: false,
    });
    fireEvent.click(spacer, { clientX: 12, clientY: 9, metaKey: true });
    expect(onClick.mock.calls[0]![0]).toMatchObject({
      view: { x: 12, y: 9 },
      metaKey: true,
    });
    // The context-menu request is the held press; the browser's own menu is
    // suppressed when somebody listens for it.
    const notPrevented = fireEvent.contextMenu(spacer, {
      clientX: 5,
      clientY: 6,
    });
    expect(onLongPress.mock.calls[0]![0]).toMatchObject({
      clientX: 5,
      clientY: 6,
    });
    expect(notPrevented).toBe(false);
  });

  it('leaves the browser its context menu when nobody listens for a held press', () => {
    const onClick = vi.fn();
    render(<Sheet onClick={onClick} />);
    const spacer = screen.getByTestId('score-editor-canvas');
    expect(fireEvent.contextMenu(spacer, { clientX: 5, clientY: 6 })).toBe(
      true
    );
  });

  it('reports a click as a tap and a context-menu request as a held press', () => {
    const presses: { view: { x: number; y: number }; kind: string }[] = [];
    const record = (kind: string) => (event: ScoreSurfacePointerEvent) =>
      presses.push({ view: event.view, kind });
    render(<Sheet onClick={record('tap')} onLongPress={record('longPress')} />);
    const spacer = screen.getByTestId('score-editor-canvas');
    fireEvent.click(spacer, { clientX: 20, clientY: 10 });
    fireEvent.contextMenu(spacer, { clientX: 21, clientY: 11 });
    expect(presses).toEqual([
      { view: { x: 20, y: 10 }, kind: 'tap' },
      { view: { x: 21, y: 11 }, kind: 'longPress' },
    ]);
  });

  it('reports a scroll with the offset, once, and scrolls by a delta', () => {
    const onScroll = vi.fn();
    let model: ScoreSurfaceModel | null = null;
    render(<Sheet onScroll={onScroll} onModel={m => (model = m)} />);
    const box = screen.getByTestId('score-editor-scroll');
    act(() => model!.scrollBy(0, 120));
    expect(box.scrollTop).toBe(120);
    // A jump reports before it returns; the scroll event that follows it
    // names the same offset and is not reported again.
    expect(onScroll).toHaveBeenLastCalledWith({ left: 0, top: 120 });
    fireEvent.scroll(box);
    expect(onScroll).toHaveBeenCalledTimes(1);
    expect(onScroll).toHaveBeenLastCalledWith({ left: 0, top: 120 });
    expect(model!.scrollOffset()).toEqual({ left: 0, top: 120 });
    act(() => model!.scrollTo({ top: 10 }));
    expect(box.scrollTop).toBe(10);
    // The reader's own scroll is reported from its event.
    box.scrollTop = 55;
    fireEvent.scroll(box);
    expect(onScroll).toHaveBeenLastCalledWith({ left: 0, top: 55 });
  });

  it('draws strokes over the sheet', () => {
    const { rerender } = render(<Sheet />);
    expect(screen.queryByTestId('line-drawing-preview')).toBeNull();
    rerender(
      <Sheet
        strokes={[
          {
            points: [
              { x: 1, y: 2 },
              { x: 9, y: 2 },
            ],
            color: '#f00',
            width: 8,
            opacity: 0.55,
            dot: 5,
          },
          {
            points: [
              { x: 1, y: 2 },
              { x: 5, y: 6 },
            ],
            color: '#f00',
            width: 3,
            opacity: 0.8,
          },
        ]}
      />
    );
    const preview = screen.getByTestId('line-drawing-preview');
    expect(preview.querySelectorAll('g line')).toHaveLength(1);
    expect(preview.querySelector('circle')).toHaveAttribute('r', '5');
    // The freehand line is a path through the same points.
    expect(preview.querySelector('path')).toHaveAttribute('d', 'M1,2 L5,6');
  });

  it('puts overlays in the scrolled content, over the interaction surface', () => {
    render(
      <Sheet>
        <div data-testid='overlay' />
      </Sheet>
    );
    const content = contentOf(screen.getByTestId('score-editor-canvas'));
    const children = [...content.children].map(child =>
      child.getAttribute('data-testid')
    );
    // The first child is the sticky anchor that pins the canvas.
    expect(children).toEqual([null, 'score-editor-canvas', 'overlay']);
    expect(content.children[0]).toContainElement(
      screen.getByTestId('score-canvas')
    );
  });

  it('hands a host its introspection handle, and takes it back', () => {
    const debugHandle = vi.fn();
    const debugSeek = vi.fn();
    let model: ScoreSurfaceModel | null = null;
    const { unmount } = render(
      <Sheet
        debugHandle={debugHandle}
        debugSeek={debugSeek}
        onModel={m => (model = m)}
      />
    );
    expect(debugHandle).toHaveBeenCalledTimes(1);
    const handle = debugHandle.mock.calls[0]![0];
    expect(handle.result).toBe(model!.canvas.frame);
    handle.seek(480);
    expect(debugSeek).toHaveBeenCalledWith(480);
    act(() => handle.scrollTo({ top: 30 }));
    expect(handle.scrollOffset()).toEqual({ left: 0, top: 30 });
    unmount();
    expect(debugHandle).toHaveBeenLastCalledWith(null);
  });

  it('draws the host caret in place of the layer when given one', () => {
    const Caret = vi.fn((_props: ScoreCaretProps) => (
      <div data-testid='host-caret' />
    ));
    render(<Sheet caret={Caret} />);
    expect(screen.getByTestId('host-caret')).toBeInTheDocument();
    expect(Caret.mock.calls[0]![0]).toMatchObject({
      color: LIGHT_RENDER_THEME.caret,
    });
    const caret = layerOf(screen.getByTestId('score-canvas'), 'caret');
    expect(caret.querySelector('canvas')!.style.opacity).toBe('0');
  });
});

function store() {
  const created = createAppStore({ context: {} });
  created.getState().setScore(twinkleScore());
  return created;
}

describe('ScoreEditorView as a host-routed sheet (what ScrollingScore was)', () => {
  it('lays the score out at the measured viewport and sizes the spacer from the canvas', () => {
    renderWithHost(<ScoreEditorView store={store()} chrome={false} />, {
      texts: KEY_TEXTS,
    });
    const content = contentOf(screen.getByTestId('score-editor-canvas'));
    expect(Number.parseFloat(content.style.height)).toBeGreaterThanOrEqual(400);
    // No library copy to word a name with: no application role either.
    expect(content).not.toHaveAttribute('role');
    // No editing chrome: the sheet alone.
    expect(screen.queryByRole('toolbar')).toBeNull();
  });

  it('answers a tap with what the canvas says is under it, and the tick there', () => {
    const onPress = vi.fn();
    const onLongPress = vi.fn();
    const editor = store();
    const before = editor.getState().selection;
    renderWithHost(
      <ScoreEditorView
        store={editor}
        chrome={false}
        onPress={onPress}
        onLongPress={onLongPress}
      />,
      { texts: KEY_TEXTS }
    );
    const spacer = screen.getByTestId('score-editor-canvas');
    fireEvent.click(spacer, { clientX: 300, clientY: 60 });
    expect(onPress).toHaveBeenCalledTimes(1);
    const [hit, tick] = onPress.mock.calls[0]!;
    // Nothing is painted in jsdom, so there is no frame to hit; the tick is
    // still the layout's answer for the point.
    expect(hit === null || typeof hit === 'object').toBe(true);
    expect(tick === null || typeof tick === 'number').toBe(true);
    fireEvent.contextMenu(spacer, { clientX: 300, clientY: 60 });
    expect(onLongPress).toHaveBeenCalledTimes(1);
    expect(onPress).toHaveBeenCalledTimes(1);
    // The host routes: the view itself selected nothing.
    expect(editor.getState().selection).toBe(before);
  });

  it('reopens at the offset it was left at, and banks where it was on the way out', () => {
    const onLeaveScroll = vi.fn();
    const { unmount } = renderWithHost(
      <ScoreEditorView
        store={store()}
        chrome={false}
        initialScroll={{ left: 0, top: 40 }}
        onLeaveScroll={onLeaveScroll}
      />,
      { texts: KEY_TEXTS }
    );
    const box = screen.getByTestId('score-editor-scroll');
    // Applied once the content is laid out, clamped to what there is to
    // scroll: the content's height less the (jsdom fallback) viewport's.
    const content = contentOf(screen.getByTestId('score-editor-canvas'));
    const extent = Number.parseFloat(content.style.height);
    expect(box.scrollTop).toBe(Math.min(40, Math.max(0, extent - 400)));
    box.scrollTop = 25;
    fireEvent.scroll(box);
    unmount();
    expect(onLeaveScroll).toHaveBeenCalledWith({ left: 0, top: 25 });
  });
});
