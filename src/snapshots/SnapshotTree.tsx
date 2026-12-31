/**
 * The snapshot history, as something to pick a snapshot from.
 *
 * History is a tree: every snapshot has a parent and the live project hangs
 * off the one it was opened from (`snapshotTree` of `@sudobility/music_types`
 * computes `depth` and `lane` for both platforms). How it is *drawn* differs:
 * the web has room for lanes, so it is a flowchart (nodes placed by lane and
 * depth over vector edges, the live node drawn but not pressable); a phone
 * has not, so React Native draws the same shape as an indented list of full
 * touch-target rows, the live project among them.
 */
import type { ComponentType } from 'react';
import { UI_PLATFORM } from '@sudobility/ui';
import { Box, Pressable, Svg, SvgLine, Text } from '@sudobility/ui/components';
import type { TreeNode } from '@sudobility/music_types';
import { IS_WEB } from '../controls/bar';

export interface SnapshotTreeProps {
  nodes: readonly TreeNode[];
  /** The chosen node's id. */
  selected: string | null;
  onSelect: (id: string) => void;
  /** What the live project's node says ("Current work"). */
  liveLabel: string;
}

/** Pixels per generation and per lane in the flowchart. */
const DEPTH_STEP = 84;
const LANE_STEP = 120;

/** How far each generation is indented in the list. */
const DEPTH_INDENT = 16;
/** 44pt on iOS, macOS and Windows; 48dp on Android. */
const TOUCH_TARGET = UI_PLATFORM === 'android' ? 48 : 44;

/** Web: a flowchart, generations down, branches across. */
const SnapshotFlowchart: ComponentType<SnapshotTreeProps> = ({
  nodes,
  selected,
  onSelect,
  liveLabel,
}) => {
  const byId = new Map(nodes.map(n => [n.id, n]));
  return (
    <Box className='relative min-h-[200px] overflow-auto rounded border border-border p-3'>
      {/* Edges first, so nodes draw over them. */}
      <Svg
        aria-hidden
        className='pointer-events-none absolute inset-0 h-full w-full'
        testID='snapshot-edges'
      >
        {nodes.map(node => {
          const parent = node.parentId ? byId.get(node.parentId) : undefined;
          if (!parent) return null;
          return (
            <SvgLine
              key={`${parent.id}->${node.id}`}
              x1={parent.lane * LANE_STEP + 60}
              y1={parent.depth * DEPTH_STEP + 20}
              x2={node.lane * LANE_STEP + 60}
              y2={node.depth * DEPTH_STEP + 20}
              stroke='currentColor'
              className='text-border'
              strokeWidth={1}
            />
          );
        })}
      </Svg>

      {nodes.map(node =>
        node.isLive ? (
          // Drawn, never clickable: "open where you already are" is a
          // no-op that reads as if it might destroy something.
          <Text
            key={node.id}
            as='span'
            testID='snapshot-node-live'
            className='absolute rounded border border-dashed border-border bg-card px-2 py-1 text-xs text-muted-foreground'
            dynamicStyle={{
              left: node.lane * LANE_STEP,
              top: node.depth * DEPTH_STEP,
            }}
          >
            {liveLabel}
          </Text>
        ) : (
          <Pressable
            key={node.id}
            onClick={() => onSelect(node.id)}
            aria-pressed={selected === node.id}
            // Opaque, so the edges drawn beneath do not run through the
            // name; chosen is the pressed pair the toolbars use.
            className={
              selected === node.id
                ? 'absolute rounded border border-primary bg-primary px-2 py-1 text-xs text-primary-foreground'
                : 'absolute rounded border border-border bg-card px-2 py-1 text-xs text-card-foreground hover:bg-accent hover:text-accent-foreground'
            }
            dynamicStyle={{
              left: node.lane * LANE_STEP,
              top: node.depth * DEPTH_STEP,
            }}
          >
            <Text as='span' className='text-xs text-inherit'>
              {node.name}
            </Text>
          </Pressable>
        )
      )}
    </Box>
  );
};

/**
 * React Native: an indented list. A phone has no room for lanes; the shape
 * is the same.
 */
const SnapshotList: ComponentType<SnapshotTreeProps> = ({
  nodes,
  selected,
  onSelect,
  liveLabel,
}) => (
  <Box className='flex flex-col gap-1'>
    {nodes.map(node => (
      // The indent is a spacer beside the row, so the row's highlight starts
      // at its own generation.
      <Box key={node.id} className='flex flex-row'>
        <Box dynamicStyle={{ width: node.depth * DEPTH_INDENT }}>{null}</Box>
        <Pressable
          aria-label={node.name}
          aria-selected={selected === node.id}
          onClick={() => onSelect(node.id)}
          dynamicStyle={{ minHeight: TOUCH_TARGET }}
          className={
            selected === node.id
              ? 'flex-1 justify-center rounded bg-accent p-2'
              : 'flex-1 justify-center rounded p-2'
          }
        >
          <Text className='text-foreground text-base'>
            {/* The live project is in the tree so the branch point is
                visible, and it says so rather than showing a name. */}
            {node.isLive ? liveLabel : node.name}
          </Text>
        </Pressable>
      </Box>
    ))}
  </Box>
);

export const SnapshotTree: ComponentType<SnapshotTreeProps> = IS_WEB
  ? SnapshotFlowchart
  : SnapshotList;
