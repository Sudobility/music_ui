/**
 * A small drawing made of vector shapes, in the theme's ink.
 *
 * The notation glyphs (`NOTATION_ICONS` of `@sudobility/music_types`), the
 * instrument icons and the brand marks are data: a list of shapes on a square
 * grid. This replays them on the contract's vector primitives (`<svg>` on
 * the web, `react-native-svg` on React Native).
 *
 * Ink: a web glyph draws `currentColor`, which its tone's class sets or its
 * control hands down (a pressed toggle inverts it); React Native's vector
 * library resolves neither, so there `useInk()` gives the tone as a value
 * and `currentColor` is replaced by it on the way through. Everything else
 * (geometry, fill rules, stroke widths) is replayed verbatim.
 */
import { memo, type ComponentType, type ReactElement } from 'react';
import {
  Svg,
  SvgCircle,
  SvgEllipse,
  SvgG,
  SvgPath,
  SvgRect,
  SvgText,
  cn,
} from '@sudobility/ui/components';
import type { NotationIconShape } from '@sudobility/music_types';
import { IS_WEB } from '../controls/bar';
import { INK_CLASS, useInk, type InkTone } from '../theme/ink';

export type GlyphShape = NotationIconShape;

/** Paint stated once on the root, inherited by every shape that names none. */
export interface GlyphPaint {
  /** Default `currentColor` (the tone). `none` for a stroked drawing. */
  fill?: 'currentColor' | 'none';
  stroke?: 'currentColor' | 'none';
  strokeWidth?: number;
  strokeLinecap?: 'butt' | 'round' | 'square';
  strokeLinejoin?: 'miter' | 'round' | 'bevel';
}

export interface GlyphProps {
  shapes: readonly GlyphShape[];
  /** The side of the square grid the shapes are drawn on. */
  viewBox: number;
  /** Side in points / CSS pixels. Default 18, the size of every bar glyph. */
  size?: number;
  /**
   * The ink. Left out, a web glyph inherits its control's colour (which is
   * how a pressed toggle inverts it) and a React Native one is `foreground`.
   */
  tone?: InkTone;
  /** A literal colour for a mark that is not themed (a brand logo). */
  color?: string;
  paint?: GlyphPaint;
  /** Extra classes (web: on the `<svg>`). */
  className?: string;
  /** Names the drawing; left out, it is decoration and hidden. */
  'aria-label'?: string;
}

function paintOf(value: string | undefined, ink: string): string | undefined {
  if (value === undefined) return undefined;
  return value === 'currentColor' ? ink : value;
}

function renderShape(
  shape: GlyphShape,
  /** What `currentColor` is drawn as. */
  ink: string,
  /** What a shape that names no fill draws in: the root's. */
  inheritedFill: string,
  key: number
): ReactElement | null {
  // The web's shapes inherit an unnamed fill from the root; React Native's
  // are each told it.
  const fill = paintOf(shape.fill, ink) ?? (IS_WEB ? undefined : inheritedFill);
  const stroke = paintOf(shape.stroke, ink);
  const common = {
    ...(fill === undefined ? {} : { fill }),
    ...(stroke === undefined ? {} : { stroke }),
    ...(shape.strokeWidth === undefined
      ? {}
      : { strokeWidth: shape.strokeWidth }),
    ...(shape.strokeLinecap ? { strokeLinecap: shape.strokeLinecap } : {}),
    ...(shape.strokeLinejoin ? { strokeLinejoin: shape.strokeLinejoin } : {}),
    ...(shape.strokeDasharray === undefined
      ? {}
      : { strokeDasharray: shape.strokeDasharray }),
    ...(shape.opacity === undefined ? {} : { opacity: shape.opacity }),
    ...(shape.transform === undefined ? {} : { transform: shape.transform }),
  };
  switch (shape.kind) {
    case 'path':
      return (
        <SvgPath
          key={key}
          {...common}
          d={shape.d}
          {...(shape.fillRule ? { fillRule: shape.fillRule } : {})}
        />
      );
    case 'rect':
      return (
        <SvgRect
          key={key}
          {...common}
          x={shape.x}
          y={shape.y}
          width={shape.width}
          height={shape.height}
          {...(shape.rx === undefined ? {} : { rx: shape.rx })}
        />
      );
    case 'ellipse':
      return (
        <SvgEllipse
          key={key}
          {...common}
          cx={shape.cx}
          cy={shape.cy}
          rx={shape.rx}
          ry={shape.ry}
        />
      );
    case 'circle':
      return (
        <SvgCircle
          key={key}
          {...common}
          cx={shape.cx}
          cy={shape.cy}
          r={shape.r}
        />
      );
    case 'text':
      return (
        <SvgText
          key={key}
          {...common}
          x={shape.x}
          y={shape.y}
          {...(shape.fontSize === undefined
            ? {}
            : { fontSize: shape.fontSize })}
          {...(shape.fontStyle
            ? { fontStyle: shape.fontStyle as 'normal' | 'italic' }
            : {})}
          {...(shape.textAnchor
            ? { textAnchor: shape.textAnchor as 'start' | 'middle' | 'end' }
            : {})}
        >
          {shape.content}
        </SvgText>
      );
    case 'group':
      return (
        <SvgG key={key} {...common}>
          {shape.shapes.map((child, index) =>
            renderShape(child, ink, fill ?? inheritedFill, index)
          )}
        </SvgG>
      );
    default:
      return null;
  }
}

export const Glyph: ComponentType<GlyphProps> = memo(function Glyph({
  shapes,
  viewBox,
  size = 18,
  tone,
  color,
  paint,
  className,
  'aria-label': ariaLabel,
}: GlyphProps) {
  const inks = useInk();
  // The web's is `currentColor` (no host resolver), so the tone's class or
  // the control around the glyph colours it; a literal colour is itself.
  const ink = color ?? inks[tone ?? 'foreground'];
  const rootFill = paint?.fill === 'none' ? 'none' : ink;
  const rootStroke = paintOf(paint?.stroke, ink);
  return (
    <Svg
      width={size}
      height={size}
      viewBox={`0 0 ${viewBox} ${viewBox}`}
      fill={rootFill}
      {...(rootStroke === undefined ? {} : { stroke: rootStroke })}
      {...(paint?.strokeWidth === undefined
        ? {}
        : { strokeWidth: paint.strokeWidth })}
      {...(paint?.strokeLinecap ? { strokeLinecap: paint.strokeLinecap } : {})}
      {...(paint?.strokeLinejoin
        ? { strokeLinejoin: paint.strokeLinejoin }
        : {})}
      {...(ariaLabel === undefined
        ? IS_WEB
          ? { 'aria-hidden': true }
          : {}
        : IS_WEB
          ? { role: 'img' as const, 'aria-label': ariaLabel }
          : { 'aria-label': ariaLabel })}
      {...(IS_WEB
        ? { className: cn('shrink-0', tone && INK_CLASS[tone], className) }
        : {})}
    >
      {shapes.map((shape, index) => renderShape(shape, ink, rootFill, index))}
    </Svg>
  );
});
