import { getHiddenNodeIds } from '../../utils/spoiler';
import { resolveEdgeHandles } from '../../utils/autoLayout';
import { getPath, isCardDimmed } from '../../utils/emphasis';
import { ShortcutHelp } from './ShortcutHelp';
import React, { useState, useEffect, useMemo, useRef } from 'react';
import {
  ReactFlow,
  Background,
  Controls,
  BackgroundVariant,
  ConnectionMode,
  MarkerType,
  SelectionMode,
  useReactFlow, useViewportStore,
  type NodeTypes,
  type EdgeTypes,
} from '@xyflow/react';
import { Link2, Unlink, Layers, X, BoxSelect, PanelRight } from 'lucide-react';
import { FlowCardNode } from '../nodes/FlowCardNode';
import { LaneNode } from '../nodes/LaneNode';
import { InteractiveEdge } from '../edges/InteractiveEdge';
import { DraggableMiniMap } from './DraggableMiniMap';
import { ContextMenu, type MenuTarget } from './ContextMenu';
import { useFlowStore, viewportSource } from '../../store/useFlowStore';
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

function isInput(target: EventTarget | null) {
  return target instanceof HTMLElement && (target.matches('input, textarea, select') || target.isContentEditable);
}

interface FlowCanvasProps {
  exporting: boolean;
  canvasWrapperRef: React.RefObject<HTMLDivElement | null>;
}

export const FlowCanvas: React.FC<FlowCanvasProps> = ({ canvasWrapperRef, exporting }) => {
  const showHelp = useFlowStore(s => s.showHelp);
  const lod = useFlowStore(s => s.ui.lod);
  const zoomedOut = useViewportStore(s => s.transform[2] < 0.55);
  const [menu, setMenu] = useState<MenuTarget | null>(null);
  const pendingViewport = useFlowStore(s => s.pendingViewport);
  const uiTheme = useFlowStore((s) => s.uiTheme);
  const defaults = useFlowStore((s) => s.defaults);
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

  const selectionMode = useFlowStore((s) => s.selectionMode);
  const setSelectionMode = useFlowStore((s) => s.setSelectionMode);
  const selectAllVisible = useFlowStore((s) => s.selectAllVisible);
  const clearAllSelection = useFlowStore((s) => s.clearAllSelection);
  const deleteEdge = useFlowStore((s) => s.deleteEdge);
  const syncBoxSelectionEdges = useFlowStore((s) => s.syncBoxSelectionEdges);
  const isBoxSelectingRef = useRef(false);
  const showRight = useFlowStore((s) => s.ui.showRight);
  const setUi = useFlowStore((s) => s.setUi);

  const laneLinkTargetLaneId = useFlowStore((s) => s.laneLinkTargetLaneId);
  const startLaneLinkMode = useFlowStore((s) => s.startLaneLinkMode);
  const toggleNodeInLane = useFlowStore((s) => s.toggleNodeInLane);

  const traceMode = useFlowStore(s => s.traceMode);
  const searchQuery = useFlowStore(s => s.searchQuery);
  const filterRouteTag = useFlowStore(s => s.filterRouteTag);
  const filterLocation = useFlowStore(s => s.filterLocation);
  const saveFocus = useFlowStore(s => s.saveFocus);
  const loadFocus = useFlowStore(s => s.loadFocus);
  const selected = useMemo(() => board.nodes.filter(n => n.selected && !n.hidden && !hidden.has(n.id)), [board.nodes, hidden]);
  const selectedEdges = useMemo(
    () => board.edges.filter(e => e.selected && !e.hidden && !hidden.has(e.source) && !hidden.has(e.target)),
    [board.edges, hidden]
  );
  const totalSelectedCount = selected.length + selectedEdges.length;
  const isBoxSelectActive = selectionMode && !connectMode && !laneLinkTargetLaneId;
  const card = selected.length === 1 && selected[0].data.kind !== 'lane' && !board.edges.some(e => e.selected)
    ? selected[0] : null;
  const path = useMemo(() => {
    if (!card || connectMode || laneLinkTargetLaneId || exporting) return null;
    return getPath(board.edges.filter(e => !e.hidden && !hidden.has(e.source) && !hidden.has(e.target)), card.id, traceMode);
  }, [card, connectMode, laneLinkTargetLaneId, exporting, board.edges, hidden, traceMode]);
  const dimmed = useMemo(() => {
    const filters = { searchQuery, filterRouteTag, filterLocation, saveFocus, loadFocus };
    return new Set(board.nodes.filter(n => n.data.kind !== 'lane' && isCardDimmed(n.data, filters)).map(n => n.id));
  }, [board.nodes, searchQuery, filterRouteTag, filterLocation, saveFocus, loadFocus]);
  const viewNodes = useMemo(() => board.nodes.map(n => {
    if (hidden.has(n.id)) return { ...n, hidden: true };
    if (!path || n.data.kind === 'lane' || n.id === card?.id) return n;
    const cls = path.nodeIds.has(n.id) ? 'rw-path' : dimmed.has(n.id) ? '' : 'rw-path-dim';
    return cls ? { ...n, className: [n.className, cls].filter(Boolean).join(' ') } : n;
  }), [board.nodes, hidden, path, card, dimmed]);

  const pendingFocusNodeId = useFlowStore((s) => s.pendingFocusNodeId);
  const clearPendingFocus = useFlowStore((s) => s.clearPendingFocus);
  const addNode = useFlowStore((s) => s.addNode);
  const pushSnapshot = useFlowStore((s) => s.pushSnapshot);
  const undo = useFlowStore((s) => s.undo);
  const redo = useFlowStore((s) => s.redo);

  const { setCenter, fitView, screenToFlowPosition, getViewport, setViewport } = useReactFlow();
  useEffect(() => {
    viewportSource.get = getViewport;
    return () => { delete viewportSource.get; };
  }, [getViewport]);
  useEffect(() => setMenu(null), [project.id, board.id]);

  function openMenu(e: React.MouseEvent | MouseEvent, type: MenuTarget['type'], id = '') {
    if (isInput(e.target)) return;
    e.preventDefault();
    if (type === 'node') {
      if (selected.length > 1 && selected.some(n => n.id === id)) type = 'selection';
      else setSelectedNodeId(id);
    }
    if (type === 'edge') setSelectedEdgeId(id);
    setMenu({ x: e.clientX, y: e.clientY, type, id });
  }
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
    if (pendingViewport) {
      setViewport(pendingViewport);
      prevBoardIdRef.current = board.id;
      useFlowStore.setState({ pendingViewport: null });
      return;
    }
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
  }, [board.id, pendingViewport, setViewport, pendingFocusNodeId, board.nodes, hidden, setCenter, fitView, clearPendingFocus]);

  // Ctrl+Z / Ctrl+Y ＆ Escape（接続モード・枠リンクモード終了）ショートカット
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.isComposing || isInput(e.target)) return;
      const plain = !e.ctrlKey && !e.metaKey && !e.altKey;
      if (showHelp) {
        if (e.key === 'Escape' || (plain && !e.repeat && e.key === '?')) useFlowStore.setState({ showHelp: false });
        return;
      }
      if (document.querySelector('.fixed.inset-0')) return;
      const key = e.key.toLowerCase();
      if (plain && key === '?') {
        if (!e.repeat) useFlowStore.setState({ showHelp: true });
        return;
      }
      if ((e.ctrlKey || e.metaKey) && key === 'a') {
        e.preventDefault();
        if (!e.repeat) selectAllVisible();
        return;
      }
      if (plain && !e.repeat && key === 's') {
        e.preventDefault();
        setSelectionMode(!selectionMode);
        return;
      }
      if ((e.ctrlKey || e.metaKey) && key === 'c' && selected.length && !window.getSelection()?.toString()) {
        e.preventDefault();
        if (!e.repeat) useFlowStore.getState().copyNodes(selected.map(n => n.id));
        return;
      }
      if ((e.ctrlKey || e.metaKey) && key === 'v' && useFlowStore.getState().clipboard) {
        e.preventDefault();
        const rect = canvasWrapperRef.current?.getBoundingClientRect();
        if (!e.repeat && rect) useFlowStore.getState().pasteClipboard(screenToFlowPosition({
          x: rect.left + rect.width / 2, y: rect.top + rect.height / 2,
        }));
        return;
      }
      if ((e.ctrlKey || e.metaKey) && key === 'd' && selected.length) {
        e.preventDefault();
        if (!e.repeat) useFlowStore.getState().duplicateNode(selected.map(n => n.id));
        return;
      }
      if (!e.repeat && plain && card && !card.data.spoilerMasked) {
        if (key === 'f2') useFlowStore.setState({ titleEditNodeId: card.id });
        if (key === 'tab') {
          e.preventDefault();
          useFlowStore.getState().addConnectedChild(card.id, e.shiftKey ? 'right' : 'down');
        }
        if (key === 'enter' && !e.shiftKey) {
          e.preventDefault();
          useFlowStore.getState().addSiblingNode(card.id);
        }
        if (key === 'n') useFlowStore.getState().addConnectedChild(card.id, e.shiftKey ? 'right' : 'down');
        if (key === 'b') useFlowStore.getState().addBranchPair(card.id, e.shiftKey ? 'right' : 'down');
      }
      if (e.key === 'Escape') {
        if (laneLinkTargetLaneId) {
          startLaneLinkMode(null);
          return;
        }
        if (connectMode) {
          setConnectMode(false);
          return;
        }
        if (selectionMode) {
          setSelectionMode(false);
          return;
        }
        if (selected.length > 0 || selectedEdges.length > 0) {
          clearAllSelection();
          return;
        }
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
  }, [canvasWrapperRef, screenToFlowPosition, showHelp, selected, selectedEdges, card, undo, redo, connectMode, setConnectMode, selectionMode, setSelectionMode, selectAllVisible, clearAllSelection, laneLinkTargetLaneId, startLaneLinkMode]);

  // ノード位置関係から最適な接続面を自動補完し、テーマに合わせた色・矢印を設定
  const styledEdges: AppFlowEdge[] = useMemo(() => {
    const nodeMap = new Map(board.nodes.map((n) => [n.id, n]));
    return board.edges.map((edge) => {
      const { sourceHandle, targetHandle } = resolveEdgeHandles(edge, nodeMap, board.edges);

      const onPath = path?.edgeIds.has(edge.id);
      const fade = !edge.selected && (dimmed.has(edge.source) || dimmed.has(edge.target) || (path && !onPath));
      const customHex = normalizeHex(edge.data?.customColor);
      const colorKey = edge.data?.color;
      const strokeHex = customHex
        ? customHex
        : colorKey
        ? ACCENT_COLORS[colorKey]?.hex ?? '#6366f1'
        : edge.selected || onPath
        ? palette.selectedEdgeHex
        : palette.defaultEdgeHex;

      const lineStyle = edge.data?.lineStyle ?? (edge.data?.dashed ? 'dashed' : defaults.edgeLineStyle);
      const arrowType = edge.data?.arrowType ?? defaults.edgeArrowType;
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
        data: fade ? { ...edge.data, dimmed: true } : edge.data,
        sourceHandle,
        targetHandle,
        reconnectable: true,
        markerStart: arrowType === 'both' ? marker : undefined,
        markerEnd: arrowType === 'none' ? undefined : marker,
        style: {
          ...edge.style,
          stroke: strokeHex,
          ...(fade ? { opacity: 0.15 } : {}),
          strokeWidth: (lineStyle === 'thick' ? (edge.selected ? 4.6 : 3.6) : (edge.selected ? 3 : 2.2))
            + (onPath ? 1.5 : 0),
          strokeDasharray: lineStyle === 'dashed' ? '6 4' : undefined,
        },
      };
    });
  }, [board.edges, board.nodes, hidden, palette, path, dimmed, defaults]);

  return (
    <div
      ref={canvasWrapperRef}
      data-lod={zoomedOut && lod && !exporting ? '' : undefined}
      onKeyDownCapture={e => {
        if (!e.key.startsWith('Arrow') || isInput(e.target) || e.nativeEvent.isComposing ||
            document.querySelector('.fixed.inset-0') || !(e.target instanceof Element)) return;
        const node = e.target.closest('.react-flow__node');
        const moving = selected.filter(n => n.draggable !== false);
        if (moving.length && (node ? moving.some(n => n.id === node.getAttribute('data-id'))
          : e.target.closest('.react-flow__nodesselection-rect'))) {
          pushSnapshot('move:' + moving.map(n => n.id).join(','));
        }
      }}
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

      {/* 範囲選択モード中のガイドバナー */}
      {isBoxSelectActive && (
        <div className="pointer-events-auto absolute left-1/2 top-3 z-30 -translate-x-1/2 flex flex-wrap items-center gap-2.5 rounded-full border border-indigo-400/60 bg-indigo-950/95 px-4 py-1.5 text-xs text-indigo-100 shadow-xl">
          <BoxSelect className="h-3.5 w-3.5 text-indigo-300 shrink-0" />
          <span>
            <strong>範囲選択モード</strong>：ドラッグで囲んで選択（現在{' '}
            <strong>{totalSelectedCount}件</strong>・中/右ドラッグで移動）
          </span>
          {!showRight && totalSelectedCount >= 2 && (
            <button
              type="button"
              onClick={() => setUi({ showRight: true })}
              className="inline-flex items-center gap-1 rounded-full bg-indigo-600 px-2.5 py-0.5 text-[11px] font-semibold text-white hover:bg-indigo-500 transition"
            >
              <PanelRight className="h-3 w-3" />
              一括設定を開く
            </button>
          )}
          {totalSelectedCount > 0 && (
            <button
              type="button"
              onClick={clearAllSelection}
              className="rounded-full border border-indigo-400/50 px-2 py-0.5 text-[11px] font-semibold text-indigo-200 hover:bg-indigo-800/80 transition"
            >
              選択解除
            </button>
          )}
          <button
            type="button"
            onClick={() => setSelectionMode(false)}
            className="inline-flex items-center gap-1 rounded-full bg-indigo-800/90 px-2.5 py-0.5 text-[11px] font-semibold text-white hover:bg-indigo-700 transition"
          >
            <X className="h-3 w-3" />
            終了 (Esc)
          </button>
        </div>
      )}

      {/* 接続線選択中のフローティング操作バー（線の上での誤クリック防止） */}
      {!exporting && !isBoxSelectActive && !connectMode && !laneLinkTargetLaneId && selectedEdges.length >= 1 && selected.length === 0 && (
        <div
          className={`pointer-events-auto absolute left-1/2 top-3 z-30 -translate-x-1/2 flex items-center gap-2.5 rounded-full border px-3.5 py-1.5 text-xs shadow-xl ${
            palette.isLight
              ? 'border-slate-300 bg-white/95 text-slate-800'
              : 'border-slate-700 bg-slate-900/95 text-slate-100'
          }`}
        >
          <span className="max-w-[200px] truncate font-medium">
            {selectedEdges.length === 1
              ? selectedEdges[0].label
                ? `接続線「${String(selectedEdges[0].label)}」`
                : '接続線を選択中'
              : `接続線 ${selectedEdges.length}本を選択中`}
          </span>
          <button
            type="button"
            onClick={() => deleteEdge(selectedEdges.map((e) => e.id))}
            title={selectedEdges.length === 1 ? 'この接続線を切り離す' : '選択中の接続線をすべて切り離す'}
            className="inline-flex items-center gap-1 rounded-full bg-rose-600 px-2.5 py-0.5 text-[11px] font-bold text-white shadow-sm hover:bg-rose-500 transition cursor-pointer"
          >
            <Unlink className="h-3 w-3" />
            <span>{selectedEdges.length === 1 ? '切り離す' : `${selectedEdges.length}本を切り離す`}</span>
          </button>
          <button
            type="button"
            onClick={clearAllSelection}
            title="選択解除 (Esc)"
            className={`rounded-full p-0.5 transition cursor-pointer ${
              palette.isLight
                ? 'text-slate-500 hover:bg-slate-100 hover:text-slate-800'
                : 'text-slate-400 hover:bg-slate-800 hover:text-white'
            }`}
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* 右パネルが閉じている状態で複数選択したときの一括設定ショートカット */}
      {!isBoxSelectActive && !connectMode && !laneLinkTargetLaneId && !showRight && totalSelectedCount >= 2 && (
        <button
          type="button"
          onClick={() => setUi({ showRight: true })}
          className="pointer-events-auto absolute right-3 top-3 z-30 inline-flex items-center gap-1.5 rounded-full border border-indigo-400/60 bg-indigo-600 px-3.5 py-1.5 text-xs font-semibold text-white shadow-lg hover:bg-indigo-500 transition"
        >
          <PanelRight className="h-3.5 w-3.5" />
          {totalSelectedCount}件を選択中：一括設定を開く
        </button>
      )}

      {showHelp && <ShortcutHelp onClose={() => useFlowStore.setState({ showHelp: false })} />}
      {menu && <ContextMenu menu={menu} selected={selected.map(n => n.id)} close={() => setMenu(null)} />}
      <ReactFlow
        disableKeyboardA11y={showHelp}
        onMoveStart={() => setMenu(null)}
        onPaneContextMenu={e => openMenu(e, 'pane')}
        onNodeContextMenu={(e, n) => openMenu(e, 'node', n.id)}
        onEdgeContextMenu={(e, edge) => openMenu(e, 'edge', edge.id)}
        onSelectionContextMenu={e => openMenu(e, 'selection')}
        multiSelectionKeyCode={['Control', 'Meta', 'Shift']}
        selectionKeyCode="Shift"
        selectionOnDrag={isBoxSelectActive}
        selectionMode={SelectionMode.Partial}
        panOnDrag={isBoxSelectActive ? [1, 2] : true}
        onSelectionStart={() => {
          isBoxSelectingRef.current = true;
        }}
        onSelectionEnd={() => {
          syncBoxSelectionEdges();
          isBoxSelectingRef.current = false;
        }}
        onSelectionChange={({ nodes: selNodes, edges: selEdges }) => {
          if (selNodes.length === 1 && selEdges.length === 0) {
            if (selectedNodeId !== selNodes[0].id || selectedEdgeId !== null) {
              setSelectedNodeId(selNodes[0].id);
            }
          } else if (selNodes.length === 0 && selEdges.length === 1) {
            if (selectedEdgeId !== selEdges[0].id || selectedNodeId !== null) {
              setSelectedEdgeId(selEdges[0].id);
            }
          } else if (selectedNodeId !== null || selectedEdgeId !== null) {
            setSelectedNodeId(null);
            setSelectedEdgeId(null);
          }
        }}
        elementsSelectable={!connectMode}
        nodes={viewNodes}
        edges={styledEdges}
        nodeTypes={nodeTypes}
        edgeTypes={edgeTypes}
        onNodesChange={(changes) => {
          onNodesChange(changes);
          if (isBoxSelectingRef.current) {
            syncBoxSelectionEdges();
          }
        }}
        onEdgesChange={(changes) => {
          onEdgesChange(changes);
          if (isBoxSelectingRef.current) {
            syncBoxSelectionEdges();
          }
        }}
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
        onEdgeDoubleClick={(_, edge) => {
          if (!connectMode) useFlowStore.setState({ editingEdgeId: edge.id });
        }}
        onPaneClick={() => {
          useFlowStore.setState({ editingEdgeId: null });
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
        deleteKeyCode={showHelp ? null : ['Delete', 'Backspace']}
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
