import React, { useCallback, useEffect, useRef, useState } from 'react';
import { MiniMap, useReactFlow } from '@xyflow/react';
import { ChevronDown, ChevronUp, GripHorizontal, Maximize, RotateCcw } from 'lucide-react';
import { ACCENT_COLORS, UI_THEMES, normalizeHex } from '../../utils/colors';
import type { NodeCustomColors, UiThemeMode } from '../../types/flowchart';

interface DraggableMiniMapProps {
  canvasWrapperRef: React.RefObject<HTMLDivElement | null>;
  uiTheme: UiThemeMode;
}

interface MiniMapPos {
  x: number;
  y: number;
}

const STORAGE_KEY = 'route-weaver-minimap-pos';
const COLLAPSED_KEY = 'route-weaver-minimap-collapsed';
const EDGE_PADDING = 10;
const OBSTACLE_GAP = 8;

interface ObstacleRect {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

function loadSavedPos(): MiniMapPos | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<MiniMapPos>;
    if (
      typeof parsed.x === 'number' &&
      typeof parsed.y === 'number' &&
      Number.isFinite(parsed.x) &&
      Number.isFinite(parsed.y)
    ) {
      return { x: parsed.x, y: parsed.y };
    }
  } catch {
    // ignore storage errors
  }
  return null;
}

function savePos(pos: MiniMapPos | null) {
  try {
    if (pos === null) {
      localStorage.removeItem(STORAGE_KEY);
    } else {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(pos));
    }
  } catch {
    // ignore storage errors
  }
}

export const DraggableMiniMap: React.FC<DraggableMiniMapProps> = ({
  canvasWrapperRef,
  uiTheme,
}) => {
  const palette = UI_THEMES[uiTheme];
  const { fitView } = useReactFlow();

  const containerRef = useRef<HTMLDivElement | null>(null);
  const [pos, setPos] = useState<MiniMapPos | null>(() => loadSavedPos());
  const [isDragging, setIsDragging] = useState(false);
  const [collapsed, setCollapsed] = useState<boolean>(() => {
    try {
      return localStorage.getItem(COLLAPSED_KEY) === '1';
    } catch {
      return false;
    }
  });

  const dragStateRef = useRef<{
    pointerId: number;
    startClientX: number;
    startClientY: number;
    originX: number;
    originY: number;
  } | null>(null);

  const clampPos = useCallback(
    (next: MiniMapPos): MiniMapPos => {
      const wrapper = canvasWrapperRef.current;
      const box = containerRef.current;
      if (!wrapper || !box) return next;
      const boxW = box.offsetWidth;
      const boxH = box.offsetHeight;
      const maxX = Math.max(EDGE_PADDING, wrapper.clientWidth - boxW - EDGE_PADDING);
      const maxY = Math.max(EDGE_PADDING, wrapper.clientHeight - boxH - EDGE_PADDING);
      const clampToBounds = (p: MiniMapPos): MiniMapPos => ({
        x: Math.min(Math.max(EDGE_PADDING, p.x), maxX),
        y: Math.min(Math.max(EDGE_PADDING, p.y), maxY),
      });

      const base = clampToBounds(next);
      if (boxW <= 0 || boxH <= 0) return base;

      const wrapperRect = wrapper.getBoundingClientRect();
      if (wrapperRect.width <= 0 || wrapperRect.height <= 0) return base;

      const obstacleEls = wrapper.querySelectorAll<HTMLElement>(
        '[data-minimap-obstacle="true"]'
      );
      const obstacles: ObstacleRect[] = [];
      obstacleEls.forEach((el) => {
        const r = el.getBoundingClientRect();
        if (r.width <= 0 || r.height <= 0) return;
        obstacles.push({
          left: r.left - wrapperRect.left - OBSTACLE_GAP,
          top: r.top - wrapperRect.top - OBSTACLE_GAP,
          right: r.right - wrapperRect.left + OBSTACLE_GAP,
          bottom: r.bottom - wrapperRect.top + OBSTACLE_GAP,
        });
      });

      if (obstacles.length === 0) return base;

      const intersects = (p: MiniMapPos, obs: ObstacleRect): boolean =>
        p.x < obs.right &&
        p.x + boxW > obs.left &&
        p.y < obs.bottom &&
        p.y + boxH > obs.top;

      const intersectsAny = (p: MiniMapPos): boolean =>
        obstacles.some((obs) => intersects(p, obs));

      if (!intersectsAny(base)) return base;

      // 凡例・操作パネルと重なる場合、上下左右へ押し出した候補（複数障害物の2段階回避を含む）から最も近い有効位置を選ぶ
      let frontier: MiniMapPos[] = [base];
      const candidates: MiniMapPos[] = [];

      for (let step = 0; step < 2; step++) {
        const nextFrontier: MiniMapPos[] = [];
        for (const pt of frontier) {
          for (const obs of obstacles) {
            if (!intersects(pt, obs)) continue;
            const pushed: MiniMapPos[] = [
              clampToBounds({ x: obs.right, y: pt.y }),
              clampToBounds({ x: obs.left - boxW, y: pt.y }),
              clampToBounds({ x: pt.x, y: obs.bottom }),
              clampToBounds({ x: pt.x, y: obs.top - boxH }),
            ];
            for (const cand of pushed) {
              if (!intersectsAny(cand)) {
                candidates.push(cand);
              } else {
                nextFrontier.push(cand);
              }
            }
          }
        }
        frontier = nextFrontier;
        if (frontier.length === 0) break;
      }

      if (candidates.length === 0) return base;

      let best = candidates[0];
      let bestDistSq = (best.x - base.x) ** 2 + (best.y - base.y) ** 2;
      for (let i = 1; i < candidates.length; i++) {
        const c = candidates[i];
        const dSq = (c.x - base.x) ** 2 + (c.y - base.y) ** 2;
        if (dSq < bestDistSq) {
          best = c;
          bestDistSq = dSq;
        }
      }
      return best;
    },
    [canvasWrapperRef]
  );

  useEffect(() => {
    const wrapper = canvasWrapperRef.current;
    if (!wrapper) return;
    const clampCurrent = () => {
      setPos((prev) => {
        if (!prev) return prev;
        const clamped = clampPos(prev);
        if (clamped.x === prev.x && clamped.y === prev.y) return prev;
        savePos(clamped);
        return clamped;
      });
    };
    clampCurrent();

    const resizeObserver = new ResizeObserver(clampCurrent);
    resizeObserver.observe(wrapper);
    if (containerRef.current) {
      resizeObserver.observe(containerRef.current);
    }

    const syncObservedObstacles = () => {
      wrapper
        .querySelectorAll<HTMLElement>('[data-minimap-obstacle="true"]')
        .forEach((el) => resizeObserver.observe(el));
    };
    syncObservedObstacles();

    const hostEl = containerRef.current?.parentElement ?? wrapper;
    const mutationObserver = new MutationObserver(() => {
      syncObservedObstacles();
      clampCurrent();
    });
    mutationObserver.observe(hostEl, { childList: true });

    return () => {
      resizeObserver.disconnect();
      mutationObserver.disconnect();
    };
  }, [canvasWrapperRef, clampPos, collapsed]);

  useEffect(() => {
    if (!pos) return;
    const clamped = clampPos(pos);
    if (clamped.x !== pos.x || clamped.y !== pos.y) {
      setPos(clamped);
      savePos(clamped);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0) return;
    const wrapper = canvasWrapperRef.current;
    const box = containerRef.current;
    if (!wrapper || !box) return;

    e.preventDefault();
    e.stopPropagation();

    const wrapperRect = wrapper.getBoundingClientRect();
    const boxRect = box.getBoundingClientRect();
    const originX = pos ? pos.x : boxRect.left - wrapperRect.left;
    const originY = pos ? pos.y : boxRect.top - wrapperRect.top;

    dragStateRef.current = {
      pointerId: e.pointerId,
      startClientX: e.clientX,
      startClientY: e.clientY,
      originX,
      originY,
    };
    setIsDragging(true);
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const drag = dragStateRef.current;
    if (!drag || drag.pointerId !== e.pointerId) return;
    e.stopPropagation();
    const dx = e.clientX - drag.startClientX;
    const dy = e.clientY - drag.startClientY;
    const clamped = clampPos({
      x: drag.originX + dx,
      y: drag.originY + dy,
    });
    setPos(clamped);
  };

  const finishDrag = (e: React.PointerEvent<HTMLDivElement>) => {
    const drag = dragStateRef.current;
    if (!drag || drag.pointerId !== e.pointerId) return;
    dragStateRef.current = null;
    setIsDragging(false);
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
    setPos((current) => {
      if (current) savePos(current);
      return current;
    });
  };

  const handleResetPosition = (e: React.MouseEvent) => {
    e.stopPropagation();
    setPos(null);
    savePos(null);
  };

  const handleFitView = (e: React.MouseEvent) => {
    e.stopPropagation();
    fitView({ padding: 0.12, duration: 320, minZoom: 0.05 });
  };

  const handleToggleCollapse = (e: React.MouseEvent) => {
    e.stopPropagation();
    setCollapsed((prev) => {
      const next = !prev;
      try {
        localStorage.setItem(COLLAPSED_KEY, next ? '1' : '0');
      } catch {
        // ignore
      }
      return next;
    });
  };

  const containerThemeClass =
    uiTheme === 'dark'
      ? 'border-slate-700/80 bg-slate-900 shadow-black/50'
      : uiTheme === 'paper'
      ? 'border-[#d6d0c0] bg-[#faf7ef] shadow-stone-900/15'
      : 'border-slate-300 bg-white shadow-slate-900/15';

  const headerThemeClass =
    uiTheme === 'dark'
      ? 'border-slate-800 bg-slate-800/90 text-slate-300'
      : uiTheme === 'paper'
      ? 'border-[#e5dfd0] bg-[#f2ede0] text-stone-700'
      : 'border-slate-200 bg-slate-100/95 text-slate-600';

  const iconBtnClass =
    uiTheme === 'dark'
      ? 'text-slate-400 hover:bg-slate-700 hover:text-white'
      : uiTheme === 'paper'
      ? 'text-stone-600 hover:bg-[#e7e0cf] hover:text-stone-900'
      : 'text-slate-500 hover:bg-slate-200 hover:text-slate-900';

  const positionStyle: React.CSSProperties = pos
    ? { left: `${pos.x}px`, top: `${pos.y}px` }
    : { right: '15px', bottom: '15px' };

  return (
    <div
      ref={containerRef}
      style={positionStyle}
      className={`draggable-minimap-container nopan nodrag absolute z-[25] overflow-hidden rounded-xl border shadow-xl ${containerThemeClass} ${
        isDragging ? 'ring-2 ring-indigo-500/60' : ''
      }`}
    >
      <div
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={finishDrag}
        onPointerCancel={finishDrag}
        onDoubleClick={handleResetPosition}
        title="ドラッグして全体図の位置を移動（ダブルクリックで右下に戻す）"
        className={`flex items-center justify-between gap-2 ${
          collapsed ? '' : 'border-b'
        } px-2 py-1 text-[11px] font-medium select-none ${headerThemeClass} ${
          isDragging ? 'cursor-grabbing' : 'cursor-grab'
        }`}
      >
        <div className="flex items-center gap-1.5">
          <GripHorizontal className="h-3.5 w-3.5 opacity-70" />
          <span>全体図</span>
        </div>

        <div
          className="flex items-center gap-0.5"
          onPointerDown={(e) => e.stopPropagation()}
        >
          <button
            type="button"
            onClick={handleFitView}
            title="全体を一画面に映す"
            className={`rounded p-0.5 transition ${iconBtnClass}`}
          >
            <Maximize className="h-3 w-3" />
          </button>
          {pos && (
            <button
              type="button"
              onClick={handleResetPosition}
              title="右下の初期位置に戻す"
              className={`rounded p-0.5 transition ${iconBtnClass}`}
            >
              <RotateCcw className="h-3 w-3" />
            </button>
          )}
          <button
            type="button"
            onClick={handleToggleCollapse}
            title={collapsed ? '全体図を展開する' : '全体図を折りたたむ'}
            className={`rounded p-0.5 transition ${iconBtnClass}`}
          >
            {collapsed ? (
              <ChevronUp className="h-3.5 w-3.5" />
            ) : (
              <ChevronDown className="h-3.5 w-3.5" />
            )}
          </button>
        </div>
      </div>

      {!collapsed && (
        <MiniMap
          pannable
          zoomable
          style={{
            position: 'static',
            margin: 0,
          }}
          nodeColor={(node) => {
            const customColors = node.data?.customColors as NodeCustomColors | undefined;
            const customHex =
              normalizeHex(customColors?.fill) ?? normalizeHex(customColors?.stroke);
            if (customHex) return customHex;
            const color = (node.data?.color as keyof typeof ACCENT_COLORS) ?? 'indigo';
            return ACCENT_COLORS[color]?.hex ?? '#6366f1';
          }}
          maskColor={palette.minimapMask}
        />
      )}
    </div>
  );
};
