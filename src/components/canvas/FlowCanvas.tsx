import { getHiddenNodeIds } from '../../utils/spoiler';
import { resolveEdgeHandles } from '../../utils/autoLayout';
import React, { useEffect, useMemo, useRef } from 'react';
import {
  ReactFlow,
  Background,
  Controls,
  BackgroundVariant,
  ConnectionMode,
  MarkerType,
  useReactFlow,
  type NodeTypes,
  type EdgeTypes,
} from '@xyflow/react';
import { Link2, Layers, X } from 'lucide-react';
import { FlowCardNode } from '../nodes/FlowCardNode';
import { LaneNode } from '../nodes/LaneNode';
import { InteractiveEdge } from '../edges/InteractiveEdge';
import { DraggableMiniMap } from './DraggableMiniMap';
import { useFlowStore } from '../../store/useFlowStore';
import { ACCENT_COLORS, UI_THEMES, normalizeHex } from '../../utils/colors';
import type { AppFlowEdge } from '../../types/flowchart';

const nodeTypes: NodeTypes = {
  flowCard: FlowCardNode,
  laneNode: LaneNode,
};

const edgeTypes: EdgeTypes = {
  interactive: InteractiveEdge,
  smoothstep: InteractiveEdge,
};

interface FlowCanvasProps {
  canvasWrapperRef: React.RefObject<HTMLDivElement | null>;
}

export const FlowCanvas: React.FC<FlowCanvasProps> = ({ canvasWrapperRef }) => {
  const uiTheme = useFlowStore((s) => s.uiTheme);
  const palette = UI_THEMES[uiTheme];

  const project = useFlowStore((s) =>
    s.projects.find((p) => p.id === s.activeProjectId) ?? s.projects[0]
  );
  const board = useMemo(
    () =>
      project.boards.find((b) => b.id === project.activeBoardId) ??
      project.boards[0],
    [project]
  );

  const hidden = useMemo(() => getHiddenNodeIds(board.nodes, board.edges), [board.nodes, board.edges]);
  const hiddenKey = JSON.stringify([...hidden]);
  const viewNodes = useMemo(() => board.nodes.map(n => hidden.has(n.id) ? { ...n, hidden: true } : n),
    [board.nodes, hidden]);

  const onNodesChange = useFlowStore((s) => s.onNodesChange);
  const onEdgesChange = useFlowStore((s) => s.onEdgesChange);
  const onConnect = useFlowStore((s) => s.onConnect);
  const onReconnect = useFlowStore((s) => s.onReconnect);
  const selectedNodeId = useFlowStore((s) => s.selectedNodeId);
  const selectedEdgeId = useFlowStore((s) => s.selectedEdgeId);
  const syncSelection = useFlowStore((s) => s.syncSelection);
  useEffect(() => {
    syncSelection();
  }, [selectedNodeId, selectedEdgeId, board.id, hiddenKey, syncSelection]);

  const setSelectedNodeId = useFlowStore((s) => s.setSelectedNodeId);
  const setSelectedEdgeId = useFlowStore((s) => s.setSelectedEdgeId);

  const connectMode = useFlowStore((s) => s.connectMode);
  const connectSourceNodeId = useFlowStore((s) => s.connectSourceNodeId);
  const setConnectMode = useFlowStore((s) => s.setConnectMode);
  const handleConnectClickOnNode = useFlowStore((s) => s.handleConnectClickOnNode);

  const laneLinkTargetLaneId = useFlowStore((s) => s.laneLinkTargetLaneId);
  const startLaneLinkMode = useFlowStore((s) => s.startLaneLinkMode);
  const toggleNodeInLane = useFlowStore((s) => s.toggleNodeInLane);

  const pendingFocusNodeId = useFlowStore((s) => s.pendingFocusNodeId);
  const clearPendingFocus = useFlowStore((s) => s.clearPendingFocus);
  const addNode = useFlowStore((s) => s.addNode);
  const pushSnapshot = useFlowStore((s) => s.pushSnapshot);
  const undo = useFlowStore((s) => s.undo);
  const redo = useFlowStore((s) => s.redo);

  const { setCenter, fitView, screenToFlowPosition } = useReactFlow();
  const prevBoardIdRef = useRef<string>(board.id);

  const sourceNodeTitle = useMemo(() => {
    if (!connectSourceNodeId) return null;
    const source = board.nodes.find(n => n.id === connectSourceNodeId);
    return source?.data.spoilerMasked ? '???' : source?.data.title ?? null;
  }, [board.nodes, connectSourceNodeId]);

  const targetLinkLane = useMemo(() => {
    if (!laneLinkTargetLaneId) return null;
    return board.nodes.find((n) => n.id === laneLinkTargetLaneId) ?? null;
  }, [board.nodes, laneLinkTargetLaneId]);

  // ボード切替やジャンプ指定時にビューを合わせる
  useEffect(() => {
    const timer = setTimeout(() => {
      if (pendingFocusNodeId) {
        const target = board.nodes.find((n) => n.id === pendingFocusNodeId);
        if (hidden.has(pendingFocusNodeId)) {
          fitView({ padding: 0.18, duration: 320 });
        } else if (target) {
          setCenter(target.position.x + 145, target.position.y + 85, {
            zoom: 1.05,
            duration: 450,
          });
        }
        clearPendingFocus();
        prevBoardIdRef.current = board.id;
        return;
      }

      if (prevBoardIdRef.current !== board.id) {
        fitView({ padding: 0.18, duration: 320 });
        prevBoardIdRef.current = board.id;
      }
    }, 40);

    return () => clearTimeout(timer);
  }, [board.id, pendingFocusNodeId, board.nodes, hidden, setCenter, fitView, clearPendingFocus]);

  // Ctrl+Z / Ctrl+Y ＆ Escape（接続モード・枠リンクモード終了）ショートカット
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (laneLinkTargetLaneId) {
          startLaneLinkMode(null);
          return;
        }
        if (connectMode) {
          setConnectMode(false);
          return;
        }
      }
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return;
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        if (e.shiftKey) {
          redo();
        } else {
          undo();
        }
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') {
        e.preventDefault();
        redo();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [undo, redo, connectMode, setConnectMode, laneLinkTargetLaneId, startLaneLinkMode]);

  // ノード位置関係から最適な接続面を自動補完し、テーマに合わせた色・矢印を設定
  const styledEdges: AppFlowEdge[] = useMemo(() => {
    const nodeMap = new Map(board.nodes.map((n) => [n.id, n]));
    return board.edges.map((edge) => {
      const { sourceHandle, targetHandle } = resolveEdgeHandles(edge, nodeMap, board.edges);

      const customHex = normalizeHex(edge.data?.customColor);
      const colorKey = edge.data?.color;
      const strokeHex = customHex
        ? customHex
        : colorKey
        ? ACCENT_COLORS[colorKey]?.hex ?? '#6366f1'
        : edge.selected
        ? palette.selectedEdgeHex
        : palette.defaultEdgeHex;

      const lineStyle = edge.data?.lineStyle ?? (edge.data?.dashed ? 'dashed' : 'solid');
      const arrowType = edge.data?.arrowType ?? 'arrow';
      const marker = {
        type: MarkerType.ArrowClosed,
        color: strokeHex,
        width: lineStyle === 'thick' ? 20 : 18,
        height: lineStyle === 'thick' ? 20 : 18,
      };

      return {
        ...edge,
        ...(hidden.has(edge.source) || hidden.has(edge.target) ? { hidden: true } : {}),
        type: 'interactive',
        sourceHandle,
        targetHandle,
        reconnectable: true,
        markerStart: arrowType === 'both' ? marker : undefined,
        markerEnd: arrowType === 'none' ? undefined : marker,
        style: {
          ...edge.style,
          stroke: strokeHex,
          strokeWidth:
            lineStyle === 'thick'
              ? edge.selected
                ? 4.6
                : 3.6
              : edge.selected
              ? 3
              : 2.2,
          strokeDasharray: lineStyle === 'dashed' ? '6 4' : undefined,
        },
      };
    });
  }, [board.edges, board.nodes, hidden, palette]);

  return (
    <div
      ref={canvasWrapperRef}
      style={{ backgroundColor: palette.canvasBgHex }}
      className="relative h-full w-full flex-1 transition-colors duration-200"
    >
      {/* 枠リンク選択モード中のガイドバナー */}
      {targetLinkLane && (
        <div className="pointer-events-auto absolute left-1/2 top-3 z-30 -translate-x-1/2 flex items-center gap-3 rounded-full border border-sky-400/60 bg-sky-950/95 px-4 py-1.5 text-xs text-sky-100 shadow-xl">
          <Layers className="h-3.5 w-3.5 text-sky-400 shrink-0" />
          <span>
            枠<strong>「{targetLinkLane.data.title || '無題の枠'}」</strong>にリンクするノードをクリックで選択・解除（現在{' '}
            <strong>{targetLinkLane.data.laneLinkedNodeIds?.length ?? 0}件</strong>）
          </span>
          <button
            type="button"
            onClick={() => startLaneLinkMode(null)}
            className="inline-flex items-center gap-1 rounded-full bg-sky-700 px-2.5 py-0.5 text-[11px] font-semibold text-white hover:bg-sky-600 transition"
          >
            <X className="h-3 w-3" />
            完了 (Esc)
          </button>
        </div>
      )}

      {/* クリック接続・切り離しモード中のガイドバナー */}
      {connectMode && (
        <div className="pointer-events-auto absolute left-1/2 top-3 z-30 -translate-x-1/2 flex items-center gap-3 rounded-full border border-emerald-400/60 bg-emerald-950/95 px-4 py-1.5 text-xs text-emerald-100 shadow-xl">
          <Link2 className="h-3.5 w-3.5 text-emerald-400 shrink-0" />
          <span>
            {sourceNodeTitle ? (
              <>
                接続元: <strong>「{sourceNodeTitle}」</strong> → 相手ノードをクリックで
                <strong>線を追加</strong>（切り離しは相手の赤いボタン）
              </>
            ) : (
              <>接続元にしたいノードをクリックしてください</>
            )}
          </span>
          <button
            type="button"
            onClick={() => setConnectMode(false)}
            className="inline-flex items-center gap-1 rounded-full bg-emerald-800/80 px-2.5 py-0.5 text-[11px] font-semibold text-white hover:bg-emerald-700 transition"
          >
            <X className="h-3 w-3" />
            終了 (Esc)
          </button>
        </div>
      )}

      <ReactFlow
        multiSelectionKeyCode={['Control', 'Meta', 'Shift']}
        elementsSelectable={!connectMode}
        nodes={viewNodes}
        edges={styledEdges}
        nodeTypes={nodeTypes}
        edgeTypes={edgeTypes}
        onNodesChange={onNodesChange}
        onEdgesChange={onEdgesChange}
        onConnect={onConnect}
        onReconnect={onReconnect}
        edgesReconnectable
        onNodeDragStart={() => pushSnapshot()}
        onBeforeDelete={async ({ nodes, edges }) => {
          if (nodes.length || edges.length) pushSnapshot();
          return true;
        }}
        onNodeClick={(_e, node) => {
          if (laneLinkTargetLaneId && node.data.kind !== 'lane') {
            toggleNodeInLane(laneLinkTargetLaneId, node.id);
            return;
          }
          if (connectMode && node.data.kind !== 'lane') {
            handleConnectClickOnNode(node.id);
            return;
          }
          if (!_e.ctrlKey && !_e.metaKey && !_e.shiftKey) setSelectedNodeId(node.id);
        }}
        onEdgeClick={(e, edge) => {
          if (!e.ctrlKey && !e.metaKey && !e.shiftKey) setSelectedEdgeId(edge.id);
        }}
        onPaneClick={() => {
          setSelectedNodeId(null);
          setSelectedEdgeId(null);
        }}
        onDoubleClick={(e) => {
          const target = e.target as HTMLElement;
          if (target.classList.contains('react-flow__pane')) {
            const pos = screenToFlowPosition({ x: e.clientX, y: e.clientY });
            addNode('scene', { x: pos.x - 140, y: pos.y - 60 });
          }
        }}
        zoomOnDoubleClick={false}
        connectionMode={ConnectionMode.Loose}
        snapToGrid
        snapGrid={[15, 15]}
        fitView
        fitViewOptions={{ padding: 0.18 }}
        minZoom={0.05}
        maxZoom={2.2}
        deleteKeyCode={['Delete', 'Backspace']}
      >
        <Background
          variant={BackgroundVariant.Dots}
          gap={22}
          size={1.4}
          color={palette.gridDotHex}
        />
        <Controls position="bottom-left" />
        <DraggableMiniMap
          canvasWrapperRef={canvasWrapperRef}
          uiTheme={uiTheme}
        />
      </ReactFlow>
    </div>
  );
};
