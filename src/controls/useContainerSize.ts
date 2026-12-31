/**
 * A container's measured size, for a layout that depends on how wide its own
 * box is (a bar that collapses, a keyboard that fits its keys) rather than on
 * the window. Hand `onSize` to a `Region`.
 */
import { useCallback, useState } from 'react';
import type { RegionSize } from './Region';

export type ContainerSize = RegionSize;

export type Measured = {
  size: ContainerSize;
  onSize: (size: ContainerSize) => void;
  /** False until the first layout: draw nothing size-dependent before it. */
  measured: boolean;
};

export function useContainerSize(): Measured {
  const [size, setSize] = useState<ContainerSize>({ width: 0, height: 0 });
  const onSize = useCallback((next: ContainerSize) => {
    setSize(previous =>
      previous.width === next.width && previous.height === next.height
        ? previous
        : next
    );
  }, []);
  return { size, onSize, measured: size.width > 0 && size.height > 0 };
}
