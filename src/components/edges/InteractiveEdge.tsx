import { hasLabel, labelAnchor, labelBlock, labelSize, lineShift, placeLabel } from '../../utils/edgeLabel';
import { memo, useState } from 'react';
import {
  BaseEdge,
  EdgeLabelRenderer,
  getSmoothStepPath,
  useInternalNode,
  type EdgeProps,
} from '@xyflow/react';
import { Unlink } from 'lucide-react';
import type { AppFlowEdge } from '../../types/flowchart';
import { useFlowStore } from '../../store/useFlowStore';
import { ACCENT_COLORS, UI_THEMES, hexToRgba, normalizeHex } from '../../utils/colors';

export const InteractiveEdge = memo((props: EdgeProps<AppFlowEdge>) => {
  const {
    id,
    sourceX,
    sourceY,
    targetX,
    targetY,
    sourcePosition,
    targetPosition,
    data,
    style,
    markerStart,
    markerEnd,
    label,
    selected,
  } = props;

  const [hovered, setHovered] = useState(false);
  const deleteEdge = useFlowStore((s) => s.deleteEdge);
  const setSelectedEdgeId = useFlowStore((s) => s.setSelectedEdgeId);
  const uiTheme = useFlowStore((s) => s.uiTheme);
  const palette = UI_THEMES[uiTheme];

  const edges = useFlowStore((s) => s.getActiveBoard().edges);
  const labelPosition = data?.labelPosition ?? 'center';
  const labelStyle = data?.labelStyle ?? 'mermaid';
  const anchor = labelAnchor(props, edges, labelPosition);
  const { shift, step } = lineShift(props, edges);
  const labeled = hasLabel(label);
  const block = labeled ? labelBlock(props, edges) : null;
  const sourceSize = useInternalNode(props.source)?.measured;
  const point = block ? placeLabel({
    sx: sourceX, sy: sourceY, tx: targetX, ty: targetY,
    sourceSide: sourcePosition, targetSide: targetPosition,
    anchor, sourceSize, size: block,
  }) : null;
  const pathOptions = {
    sourceX,
    sourceY,
    sourcePosition,
    targetX,
    targetY,
    targetPosition,
    borderRadius: 12,
    centerX: point?.centerX,
    centerY: point?.centerY,
  };
  const base = getSmoothStepPath(pathOptions);
  const verticalStart = sourcePosition === 'top' || sourcePosition === 'bottom';
  const verticalEnd = targetPosition === 'top' || targetPosition === 'bottom';
  const sameSide = sourcePosition === targetPosition;
  const [edgePath, midX, midY] = shift || step ? getSmoothStepPath({
    ...pathOptions,
    sourceX: sourceX + (verticalStart ? shift : 0),
    sourceY: sourceY + (verticalStart ? 0 : shift),
    targetX: targetX + (verticalEnd ? shift : 0),
    targetY: targetY + (verticalEnd ? 0 : shift),
    offset: sameSide ? 20 + step : 20,
    centerY: !sameSide && verticalStart && verticalEnd
      ? (point?.centerY ?? (sourceY + targetY) / 2) - shift * Math.sign(targetX - sourceX) : undefined,
    centerX: !sameSide && !verticalStart && !verticalEnd
      ? (point?.centerX ?? (sourceX + targetX) / 2) - shift * Math.sign(targetY - sourceY) : undefined,
  }) : base;

  const isActive = Boolean(hovered || selected);
  const customHex = normalizeHex(data?.customColor);
  const accentColor = customHex ?? (data?.color ? ACCENT_COLORS[data.color]?.hex : undefined);
  const activeColor = accentColor ?? palette.selectedEdgeHex;
  const isThick = data?.lineStyle === 'thick';

  let labelX = midX, labelY = midY;
  if (block) {
    if (sameSide && labelPosition === 'center') {
      const own = labelSize(String(label));
      if (sourcePosition === 'right') labelX += own.w / 2 - 10;
      if (sourcePosition === 'bottom') labelY += own.h / 2 - 10;
    } else if (point) {
      labelX = point.labelX;
      labelY = point.labelY;
    } else {
      labelX = shift || step ? midX : base[1];
      labelY = shift || step ? midY : base[2];
    }
    labelY += block.dy;
  }

  labelX += data?.labelOffsetX ?? 0;
  labelY += data?.labelOffsetY ?? 0;

  const isMermaidLabel = labelStyle === 'mermaid';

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
          markerStart={markerStart}
          markerEnd={markerEnd}
          interactionWidth={28}
          style={
            isActive
              ? { ...style, stroke: activeColor, strokeWidth: isThick ? 5 : 4 }
              : style
          }
        />
      </g>

      {(labeled || isActive) && (
        <EdgeLabelRenderer>
          <div
            style={{
              position: 'absolute',
              zIndex: isActive ? 1002 : 1001,
              transform: `translate(-50%, -50%) translate(${labelX}px,${labelY}px)`,
              pointerEvents: 'all',
            }}
            onMouseEnter={() => setHovered(true)}
            onMouseLeave={() => setHovered(false)}
            className="nodrag nopan flex items-center"
          >
            {labeled && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setSelectedEdgeId(id);
                }}
                style={
                  isMermaidLabel
                    ? {
                        backgroundColor: hexToRgba(palette.canvasBgHex, 0.9),
                        borderColor: isActive
                          ? activeColor
                          : accentColor
                          ? hexToRgba(accentColor, 0.45)
                          : 'transparent',
                        boxShadow: isActive ? `0 0 0 2px ${activeColor}66` : undefined,
                        color: accentColor && palette.isLight ? accentColor : palette.edgeLabelTextHex,
                      }
                    : {
                        backgroundColor: palette.edgeLabelBgHex,
                        borderColor: isActive ? activeColor : palette.edgeLabelBorderHex,
                        boxShadow: isActive ? `0 0 0 2px ${activeColor}80` : undefined,
                        color: palette.edgeLabelTextHex,
                      }
                }
                className={
                  isMermaidLabel
                    ? 'relative w-max max-w-[180px] whitespace-pre-wrap break-words text-center leading-[15px] rounded border px-1.5 py-0.5 text-[11px] font-semibold transition'
                    : 'relative w-max max-w-[180px] whitespace-pre-wrap break-words text-center leading-[15px] rounded-md border px-2 py-0.5 text-[11px] font-semibold shadow-sm transition'
                }
              >
                {!isMermaidLabel && accentColor && (
                  <span
                    aria-hidden="true"
                    className="absolute inset-y-1 left-[2px] w-1 rounded-full"
                    style={{ backgroundColor: accentColor }}
                  />
                )}
                {String(label)}
              </button>
            )}

            {isActive && (
              <span className={labeled ? 'absolute left-full flex w-max pl-1' : 'flex'}>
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
              </span>
            )}
          </div>
        </EdgeLabelRenderer>
      )}
    </>
  );
});

InteractiveEdge.displayName = 'InteractiveEdge';
