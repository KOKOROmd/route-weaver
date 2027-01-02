import { hasLabel, labelAnchor, labelBlock, labelSize, lineShift, placeLabel } from '../../utils/edgeLabel';
import React, { memo, useRef, useState } from 'react';
import {
  BaseEdge,
  EdgeLabelRenderer,
  getBezierPath,
  getSmoothStepPath,
  getStraightPath,
  useInternalNode,
  useViewportStore,
  type EdgeProps,
} from '@xyflow/react';
import { Plus } from 'lucide-react';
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
  const [draggingLabel, setDraggingLabel] = useState(false);
  const zoom = useViewportStore((s) => s.transform[2]);
  const connectMode = useFlowStore((s) => s.connectMode);
  const editing = useFlowStore((s) => s.editingEdgeId === id);
  const originalLabel = useRef('');
  const labelDragRef = useRef<{
    pointerId: number;
    startX: number;
    startY: number;
    origOffsetX: number;
    origOffsetY: number;
    moved: boolean;
  } | null>(null);
  const suppressNextClickRef = useRef(false);
  const finish = () => {
    if (useFlowStore.getState().editingEdgeId === id) {
      useFlowStore.setState({ editingEdgeId: null });
    }
  };
  const updateEdgeProps = useFlowStore((s) => s.updateEdgeProps);
  const setSelectedEdgeId = useFlowStore((s) => s.setSelectedEdgeId);
  const setHoveredEdgeId = useFlowStore((s) => s.setHoveredEdgeId);
  const uiTheme = useFlowStore((s) => s.uiTheme);
  const defaults = useFlowStore((s) => s.defaults);
  const palette = UI_THEMES[uiTheme];

  const edges = useFlowStore((s) => s.getActiveBoard().edges);
  const labelPosition = data?.labelPosition ?? defaults.edgeLabelPosition;
  const labelStyle = data?.labelStyle ?? defaults.edgeLabelStyle;
  const curveStyle = data?.curveStyle ?? defaults.edgeCurveStyle;
  const meta = data?.__renderMeta;
  const isSearchMatched = Boolean(meta?.searchMatched);
  const diffStatus = meta?.diffStatus;
  const aggregatedCount = meta?.aggregatedCount;

  const anchor = labelAnchor(props, edges, labelPosition);
  const { shift, step } = lineShift(props, edges);
  const labeled =
    hasLabel(label) ||
    Boolean(diffStatus && diffStatus !== 'unchanged') ||
    Boolean(aggregatedCount && aggregatedCount > 1);
  const block = hasLabel(label) && curveStyle === 'smoothstep' ? labelBlock(props, edges) : null;
  const sourceSize = useInternalNode(props.source)?.measured;
  const point = block
    ? placeLabel({
        sx: sourceX,
        sy: sourceY,
        tx: targetX,
        ty: targetY,
        sourceSide: sourcePosition,
        targetSide: targetPosition,
        anchor,
        sourceSize,
        size: block,
      })
    : null;

  const verticalStart = sourcePosition === 'top' || sourcePosition === 'bottom';
  const verticalEnd = targetPosition === 'top' || targetPosition === 'bottom';
  const sameSide = sourcePosition === targetPosition;

  const adjSourceX = sourceX + (verticalStart ? shift : 0);
  const adjSourceY = sourceY + (verticalStart ? 0 : shift);
  const adjTargetX = targetX + (verticalEnd ? shift : 0);
  const adjTargetY = targetY + (verticalEnd ? 0 : shift);

  let edgePath: string;
  let midX: number;
  let midY: number;
  let baseMidX: number;
  let baseMidY: number;

  if (curveStyle === 'bezier') {
    [edgePath, midX, midY] = getBezierPath({
      sourceX: adjSourceX,
      sourceY: adjSourceY,
      sourcePosition,
      targetX: adjTargetX,
      targetY: adjTargetY,
      targetPosition,
      curvature: 0.25,
    });
    baseMidX = midX;
    baseMidY = midY;
  } else if (curveStyle === 'straight') {
    [edgePath, midX, midY] = getStraightPath({
      sourceX: adjSourceX,
      sourceY: adjSourceY,
      targetX: adjTargetX,
      targetY: adjTargetY,
    });
    baseMidX = midX;
    baseMidY = midY;
  } else {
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
    baseMidX = base[1];
    baseMidY = base[2];
    [edgePath, midX, midY] =
      shift || step
        ? getSmoothStepPath({
            ...pathOptions,
            sourceX: adjSourceX,
            sourceY: adjSourceY,
            targetX: adjTargetX,
            targetY: adjTargetY,
            offset: sameSide ? 20 + step : 20,
            centerY:
              !sameSide && verticalStart && verticalEnd
                ? (point?.centerY ?? (sourceY + targetY) / 2) -
                  shift * Math.sign(targetX - sourceX)
                : undefined,
            centerX:
              !sameSide && !verticalStart && !verticalEnd
                ? (point?.centerX ?? (sourceX + targetX) / 2) -
                  shift * Math.sign(targetY - sourceY)
                : undefined,
          })
        : base;
  }

  const isActive = Boolean(hovered || selected || editing || draggingLabel);
  const canQuickAddLabel = Boolean(
    !labeled &&
      !editing &&
      isActive &&
      !connectMode &&
      !aggregatedCount &&
      diffStatus !== 'removed'
  );
  const customHex = normalizeHex(data?.customColor);
  const pathDir = meta?.pathDirection;
  const pathDirHex =
    pathDir === 'up'
      ? palette.isLight
        ? '#7c3aed'
        : '#a78bfa'
      : pathDir === 'down'
      ? palette.isLight
        ? '#0284c7'
        : '#38bdf8'
      : pathDir === 'both'
      ? palette.isLight
        ? '#0d9488'
        : '#2dd4bf'
      : undefined;
  const accentColor =
    customHex ?? (data?.color ? ACCENT_COLORS[data.color]?.hex : undefined);
  const activeColor = accentColor ?? pathDirHex ?? palette.selectedEdgeHex;
  const effectiveLineStyle =
    data?.lineStyle ?? (data?.dashed ? 'dashed' : defaults.edgeLineStyle);
  const isThick = effectiveLineStyle === 'thick';

  let labelX = midX;
  let labelY = midY;
  if (block) {
    if (sameSide && labelPosition === 'center') {
      const own = labelSize(String(label));
      if (sourcePosition === 'right') labelX += own.w / 2 - 10;
      if (sourcePosition === 'bottom') labelY += own.h / 2 - 10;
    } else if (point) {
      labelX = point.labelX;
      labelY = point.labelY;
    } else {
      labelX = shift || step ? midX : baseMidX;
      labelY = shift || step ? midY : baseMidY;
    }
    labelY += block.dy;
  } else if (curveStyle !== 'smoothstep') {
    if (labelPosition === 'source') {
      labelX = adjSourceX * 0.68 + adjTargetX * 0.32;
      labelY = adjSourceY * 0.68 + adjTargetY * 0.32;
    } else if (labelPosition === 'target') {
      labelX = adjSourceX * 0.32 + adjTargetX * 0.68;
      labelY = adjSourceY * 0.32 + adjTargetY * 0.68;
    }
  }

  labelX += data?.labelOffsetX ?? 0;
  labelY += data?.labelOffsetY ?? 0;

  const isMermaidLabel = labelStyle === 'mermaid';

  const handleEnter = () => {
    setHovered(true);
    if (!aggregatedCount && diffStatus !== 'removed') {
      setHoveredEdgeId(id);
    }
  };

  const handleLeave = () => {
    if (labelDragRef.current) return;
    setHovered(false);
    if (useFlowStore.getState().hoveredEdgeId === id) {
      setHoveredEdgeId(null);
    }
  };

  const handleLabelPointerDown = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (e.button !== 0 || connectMode || aggregatedCount || diffStatus === 'removed') {
      return;
    }
    e.stopPropagation();
    labelDragRef.current = {
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      origOffsetX: data?.labelOffsetX ?? 0,
      origOffsetY: data?.labelOffsetY ?? 0,
      moved: false,
    };
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handleLabelPointerMove = (e: React.PointerEvent<HTMLButtonElement>) => {
    const st = labelDragRef.current;
    if (!st || st.pointerId !== e.pointerId) return;
    const dx = e.clientX - st.startX;
    const dy = e.clientY - st.startY;
    if (!st.moved && Math.hypot(dx, dy) < 4) return;
    if (!st.moved) {
      st.moved = true;
      setDraggingLabel(true);
    }
    e.stopPropagation();
    const scale = Math.max(zoom, 0.05);
    updateEdgeProps(id, {
      labelOffsetX: Math.round(st.origOffsetX + dx / scale),
      labelOffsetY: Math.round(st.origOffsetY + dy / scale),
    });
  };

  const finishLabelDrag = (e: React.PointerEvent<HTMLButtonElement>) => {
    const st = labelDragRef.current;
    if (!st || st.pointerId !== e.pointerId) return;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
    if (st.moved) {
      suppressNextClickRef.current = true;
      setTimeout(() => {
        suppressNextClickRef.current = false;
      }, 80);
    }
    labelDragRef.current = null;
    setDraggingLabel(false);
  };

  return (
    <>
      <g onMouseEnter={handleEnter} onMouseLeave={handleLeave}>
        <BaseEdge
          id={id}
          path={edgePath}
          markerStart={markerStart}
          markerEnd={markerEnd}
          interactionWidth={28}
          style={
            isActive
              ? {
                  ...style,
                  stroke: activeColor,
                  opacity: 1,
                  strokeWidth: Math.max(
                    Number(style?.strokeWidth ?? 0),
                    isThick ? 5 : 4
                  ),
                }
              : style
          }
        />
      </g>

      {(labeled || editing || canQuickAddLabel) && (
        <EdgeLabelRenderer>
          <div
            style={{
              position: 'absolute',
              zIndex: isActive ? 1002 : isSearchMatched ? 1001 : 1000,
              transform: `translate(-50%, -50%) translate(${labelX}px,${labelY}px)`,
              pointerEvents: diffStatus === 'removed' || aggregatedCount ? 'none' : 'all',
              opacity: data?.dimmed && !isActive && !isSearchMatched ? 0.15 : 1,
            }}
            onMouseEnter={handleEnter}
            onMouseLeave={handleLeave}
            className="nodrag nopan flex items-center"
          >
            {editing ? (
              <textarea
                autoFocus
                aria-label="線ラベル"
                className="nodrag nopan nowheel w-44 rounded border border-sky-500 bg-white p-1 text-xs text-slate-900 shadow-lg"
                value={String(label ?? '')}
                onFocus={(e) => {
                  originalLabel.current = e.currentTarget.value;
                }}
                onChange={(e) => updateEdgeProps(id, { label: e.target.value })}
                onBlur={finish}
                onKeyDown={(e) => {
                  if (e.nativeEvent.isComposing) return;
                  if (e.key === 'Escape' || (e.key === 'Enter' && !e.shiftKey)) {
                    e.preventDefault();
                    e.stopPropagation();
                    if (e.key === 'Escape') {
                      updateEdgeProps(id, { label: originalLabel.current });
                    }
                    finish();
                  }
                }}
              />
            ) : canQuickAddLabel ? (
              <button
                type="button"
                title="クリックして分岐・条件ラベルを入力"
                onClick={(e) => {
                  e.stopPropagation();
                  setSelectedEdgeId(id);
                  useFlowStore.setState({ editingEdgeId: id });
                }}
                className={`inline-flex items-center gap-0.5 rounded-full border px-2 py-0.5 text-[10px] font-semibold shadow-md transition hover:scale-105 ${
                  palette.isLight
                    ? 'border-indigo-300 bg-white/95 text-indigo-700 hover:bg-indigo-600 hover:text-white'
                    : 'border-indigo-500/60 bg-slate-900/95 text-indigo-200 hover:bg-indigo-600 hover:text-white'
                }`}
              >
                <Plus className="h-2.5 w-2.5" />
                <span>ラベル</span>
              </button>
            ) : (
              labeled && (
                <button
                  type="button"
                  title="ドラッグで位置調整 / ダブルクリックでラベル編集"
                  onPointerDown={handleLabelPointerDown}
                  onPointerMove={handleLabelPointerMove}
                  onPointerUp={finishLabelDrag}
                  onPointerCancel={finishLabelDrag}
                  onDoubleClick={(e) => {
                    e.stopPropagation();
                    if (
                      !useFlowStore.getState().connectMode &&
                      !aggregatedCount &&
                      diffStatus !== 'removed'
                    ) {
                      useFlowStore.setState({ editingEdgeId: id });
                    }
                  }}
                  onClick={(e) => {
                    e.stopPropagation();
                    if (suppressNextClickRef.current) {
                      suppressNextClickRef.current = false;
                      return;
                    }
                    if (!aggregatedCount && diffStatus !== 'removed') {
                      setSelectedEdgeId(id);
                    }
                  }}
                  style={
                    isMermaidLabel
                      ? {
                          backgroundColor: hexToRgba(palette.canvasBgHex, 0.92),
                          borderColor: isSearchMatched
                            ? '#f59e0b'
                            : isActive
                            ? activeColor
                            : accentColor
                            ? hexToRgba(accentColor, 0.45)
                            : 'transparent',
                          boxShadow: isSearchMatched
                            ? '0 0 0 2px rgba(245, 158, 11, 0.65)'
                            : isActive
                            ? `0 0 0 2px ${activeColor}66`
                            : undefined,
                          color:
                            accentColor && palette.isLight
                              ? accentColor
                              : palette.edgeLabelTextHex,
                        }
                      : {
                          backgroundColor: palette.edgeLabelBgHex,
                          borderColor: isSearchMatched
                            ? '#f59e0b'
                            : isActive
                            ? activeColor
                            : palette.edgeLabelBorderHex,
                          boxShadow: isSearchMatched
                            ? '0 0 0 2px rgba(245, 158, 11, 0.65)'
                            : isActive
                            ? `0 0 0 2px ${activeColor}80`
                            : undefined,
                          color: palette.edgeLabelTextHex,
                        }
                  }
                  className={
                    isMermaidLabel
                      ? `relative inline-flex w-max max-w-[195px] flex-wrap items-center justify-center gap-1 whitespace-pre-wrap break-words text-center leading-[15px] rounded border px-1.5 py-0.5 text-[11px] font-semibold transition ${
                          draggingLabel ? 'cursor-grabbing' : 'cursor-grab'
                        }`
                      : `relative inline-flex w-max max-w-[195px] flex-wrap items-center justify-center gap-1 whitespace-pre-wrap break-words text-center leading-[15px] rounded-md border px-2 py-0.5 text-[11px] font-semibold shadow-sm transition ${
                          draggingLabel ? 'cursor-grabbing' : 'cursor-grab'
                        }`
                  }
                >
                  {!isMermaidLabel && accentColor && (
                    <span
                      aria-hidden="true"
                      className="absolute inset-y-1 left-[2px] w-1 rounded-full"
                      style={{ backgroundColor: accentColor }}
                    />
                  )}
                  {diffStatus === 'added' && (
                    <span className="rounded bg-emerald-600 px-1 py-0.2 text-[9px] font-bold text-white">
                      +新規
                    </span>
                  )}
                  {diffStatus === 'changed' && (
                    <span className="rounded bg-amber-500 px-1 py-0.2 text-[9px] font-bold text-slate-950">
                      変化
                    </span>
                  )}
                  {diffStatus === 'removed' && (
                    <span className="rounded bg-rose-600 px-1 py-0.2 text-[9px] font-bold text-white">
                      消滅
                    </span>
                  )}
                  {aggregatedCount && aggregatedCount > 1 && (
                    <span className="rounded bg-indigo-600 px-1 py-0.2 text-[9px] font-bold text-white">
                      集約 {aggregatedCount}件
                    </span>
                  )}
                  {hasLabel(label) && <span>{String(label)}</span>}
                </button>
              )
            )}
          </div>
        </EdgeLabelRenderer>
      )}
    </>
  );
});

InteractiveEdge.displayName = 'InteractiveEdge';
