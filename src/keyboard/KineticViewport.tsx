/**
 * A horizontal viewport whose scroll position is *driven* (by music_drawing's
 * `KineticScroller`: momentum after a drag, a spring back from past either
 * end) rather than left to the platform, with a strip along the bottom of its
 * content that is the handle for dragging it.
 *
 * Written once on the contract. The box is `ScrollArea`, scrolled from code
 * through its `handle`, its scrollbar hidden, a content narrower than it
 * centred (`centerContent`), never scrolling past an end
 * (`bounces={false}`), which is why the overscroll is a shift of the content
 * (`translateX`). A touch does not scroll it: a finger on the content is
 * meant for the content (a key), and what scrolls it is the strip, which
 * calls `scrollTo`. The wheel and the trackpad still do: on the web always,
 * on React Native where there is a pointer (macOS, Windows).
 *
 * The strip is the contract's `DragSurface` (pointer capture on the web, a
 * pan responder that does not give the touch up on React Native) over the
 * content's bottom edge, where nothing else takes a press (the labels there
 * take none).
 */
import {
  memo,
  useImperativeHandle,
  useRef,
  useState,
  type ComponentType,
  type ReactNode,
} from 'react';
import type { RefObject } from 'react';
import { UI_PLATFORM } from '@sudobility/ui';
import { Box, DragSurface, ScrollArea } from '@sudobility/ui/components';
import type { ScrollAreaHandle } from '@sudobility/ui/components';
import { IS_WEB } from '../controls';

export interface KineticViewportHandle {
  /** Scrolls the content to `x` (already clamped to the scrollable range). */
  scrollTo(x: number): void;
  /** Shifts the content by `px` to draw an overscroll; 0 clears it. */
  setOvershoot(px: number): void;
}

/**
 * Whether a drag on the box scrolls it. Never on the web (`false` there is
 * `touch-action: none`; the wheel and trackpad still scroll); on React Native
 * only where scrolling is a pointer's (trackpad, wheel), not a finger's.
 */
const SCROLLS_ITSELF = UI_PLATFORM === 'macos' || UI_PLATFORM === 'windows';

/** Web: fills its parent. */
const WEB_BOX = 'min-h-0 flex-1';

export interface KineticViewportProps {
  /** Filled while mounted, for the scroller's `apply`. */
  handleRef: RefObject<KineticViewportHandle | null>;
  /** The content's size. A content narrower than the viewport is centred. */
  contentWidth: number;
  contentHeight: number;
  /** The height of the drag strip along the content's bottom edge. */
  stripHeight: number;
  /**
   * React Native: the viewport's own height. Left out (the web), it fills
   * its parent.
   */
  height?: number;
  /** Names the content as one image for assistive technology (the web). */
  label?: string;
  contentTestID?: string;
  stripTestID?: string;
  /** The viewport's measured size, on layout and when it changes. */
  onSize: (size: { width: number; height: number }) => void;
  /** The reader scrolled it themselves (wheel, trackpad), to `x`. */
  onScroll: (x: number) => void;
  /** The strip was grabbed, dragged by `dx` from the grab, and let go. */
  onGrab: () => void;
  onDrag: (dx: number) => void;
  onRelease: () => void;
  /**
   * Whether to draw the content yet. React Native draws nothing before the
   * first layout.
   */
  ready: boolean;
  children: ReactNode;
}

export const KineticViewport: ComponentType<KineticViewportProps> = ({
  handleRef,
  contentWidth,
  contentHeight,
  stripHeight,
  height,
  label,
  contentTestID,
  stripTestID,
  onSize,
  onScroll,
  onGrab,
  onDrag,
  onRelease,
  ready,
  children,
}) => {
  // Only the web has a cursor to show it with.
  const [dragging, setDragging] = useState(false);
  const scroller = useRef<ScrollAreaHandle | null>(null);
  const shift = useRef<ContentHandle | null>(null);

  useImperativeHandle(
    handleRef,
    () => ({
      scrollTo: x => scroller.current?.scrollTo({ x }),
      setOvershoot: px => shift.current?.setOvershoot(px),
    }),
    []
  );

  const strip = (
    /*
      Over the content's bottom edge (labels, which take no press), above
      the keys. As tall as the spacer in it: `DragSurface` takes classes
      only, and the strip's height is a measured number.
    */
    <DragSurface
      {...(stripTestID ? { testID: stripTestID } : {})}
      className={
        IS_WEB
          ? dragging
            ? 'absolute bottom-0 left-0 right-0 z-10 cursor-grabbing'
            : 'absolute bottom-0 left-0 right-0 z-10 cursor-grab'
          : 'absolute bottom-0 left-0 right-0 z-10'
      }
      onDragStart={() => {
        if (IS_WEB) setDragging(true);
        onGrab();
      }}
      onDragMove={point => onDrag(point.dx)}
      onDragEnd={() => {
        if (IS_WEB) setDragging(false);
        onRelease();
      }}
    >
      <Box dynamicStyle={{ height: stripHeight }}>{null}</Box>
    </DragSurface>
  );

  const content = (
    <Content
      handleRef={shift}
      width={contentWidth}
      height={contentHeight}
      {...(label === undefined ? {} : { label })}
      {...(contentTestID ? { testID: contentTestID } : {})}
    >
      {ready ? children : null}
      {ready ? strip : null}
    </Content>
  );

  const box = (
    <ScrollArea
      direction='horizontal'
      hideScrollbar
      centerContent
      bounces={false}
      scrollEnabled={SCROLLS_ITSELF}
      keyboardShouldPersistTaps='always'
      handle={scroller}
      onScroll={offset => onScroll(offset.x)}
      onResize={onSize}
      {...(IS_WEB ? { className: WEB_BOX } : { className: 'flex-1' })}
    >
      {/* React Native draws nothing before the first layout. */}
      {IS_WEB || ready ? content : null}
    </ScrollArea>
  );
  // React Native: the box's own height is a measured number.
  if (height === undefined) return box;
  return <Box dynamicStyle={{ height }}>{box}</Box>;
};

interface ContentHandle {
  setOvershoot(px: number): void;
}

/**
 * The scrolled content, and the one piece of state an overscroll changes: the
 * shift is held here, so a frame of it renders this box and not what is in it
 * (the children are the same elements, which React skips).
 */
const Content = memo(function Content({
  handleRef,
  width,
  height,
  label,
  testID,
  children,
}: {
  handleRef: RefObject<ContentHandle | null>;
  width: number;
  height: number;
  label?: string;
  testID?: string;
  children: ReactNode;
}) {
  const [overshoot, setOvershoot] = useState(0);
  useImperativeHandle(handleRef, () => ({ setOvershoot }), []);
  return (
    <Box
      {...(label === undefined || !IS_WEB
        ? {}
        : { role: 'img' as const, 'aria-label': label })}
      {...(testID ? { testID } : {})}
      className='relative'
      dynamicStyle={{
        width,
        height,
        ...(overshoot === 0 ? {} : { translateX: overshoot }),
      }}
    >
      {children}
    </Box>
  );
});
