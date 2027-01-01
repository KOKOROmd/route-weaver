import { memo, useState } from 'react';
import {
  BaseEdge,
  EdgeLabelRenderer,
  getSmoothStepPath,
  type EdgeProps,
} from '@xyflow/react';
import { Unlink } from 'lucide-react';
import type { AppFlowEdge } from '../../types/flowchart';
import { useFlowStore } from '../../store/useFlowStore';
import { UI_THEMES } from '../../utils/colors';

export const InteractiveEdge = memo((props: EdgeProps<AppFlowEdge>) => {
  const {
    id,
    sourceX,
    sourceY,
    targetX,
    targetY,
    sourcePosition,
    targetPosition,
    style,
    markerEnd,
    label,
    selected,
  } = props;

  const [hovered, setHovered] = useState(false);
  const deleteEdge = useFlowStore((s) => s.deleteEdge);
  const setSelectedEdgeId = useFlowStore((s) => s.setSelectedEdgeId);
  const uiTheme = useFlowStore((s) => s.uiTheme);
  const palette = UI_THEMES[uiTheme];

  const [edgePath, labelX, labelY] = getSmoothStepPath({
    sourceX,
    sourceY,
    sourcePosition,
    targetX,
    targetY,
    targetPosition,
    borderRadius: 12,
  });

  const showControls = hovered || selected;
  const hasLabel = Boolean(label && String(label).trim() !== '');

  return (
    <>
      {/* 透明な太い当たり判定パスでホバー・クリックを簡単に */}
      <g
        onMouseEnter={() => setHovered(true)}
        onMouseLeave={() => setHovered(false)}
      >
        <BaseEdge
          id={id}
          path={edgePath}
          markerEnd={markerEnd}
          interactionWidth={28}
          style={style}
        />
      </g>

      {(hasLabel || showControls) && (
        <EdgeLabelRenderer>
          <div
            style={{
              position: 'absolute',
              transform: `translate(-50%, -50%) translate(${labelX}px,${labelY}px)`,
              pointerEvents: 'all',
            }}
            onMouseEnter={() => setHovered(true)}
            onMouseLeave={() => setHovered(false)}
            className="nodrag nopan flex items-center gap-1 z-20"
          >
            {hasLabel && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setSelectedEdgeId(id);
                }}
                style={{
                  backgroundColor: palette.edgeLabelBgHex,
                  borderColor: selected ? '#6366f1' : palette.edgeLabelBorderHex,
                  color: palette.edgeLabelTextHex,
                }}
                className="rounded-md border px-2 py-0.5 text-[11px] font-semibold shadow-sm transition hover:border-indigo-400"
              >
                {String(label)}
              </button>
            )}

            {showControls && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  deleteEdge(id);
                }}
                title="この接続線を切り離す"
                className="inline-flex items-center gap-0.5 rounded-full bg-rose-600 px-2 py-0.5 text-[10.5px] font-bold text-white shadow-md hover:bg-rose-500 transition cursor-pointer"
              >
                <Unlink className="h-3 w-3" />
                <span>切り離す</span>
              </button>
            )}
          </div>
        </EdgeLabelRenderer>
      )}
    </>
  );
});

InteractiveEdge.displayName = 'InteractiveEdge';
