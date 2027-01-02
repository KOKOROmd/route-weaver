import { getHiddenNodeIds } from '../../utils/spoiler';
import { resolveEdgeHandles } from '../../utils/autoLayout';
import { getPath, isCardDimmed } from '../../utils/emphasis';
import { computeFlowBoardDiff } from '../../utils/boardDiff';
import { checkBoard } from '../../utils/boardCheck';
import { matchesEdgeText } from '../../utils/search';
import {
  computeSmartGuides,
  snapToGridValue,
  type SmartGuideLine,
} from '../../utils/smartGuides';
import {
  extractProjectFromPngBuffer,
  extractProjectFromSvgString,
  parseImportedProjectJson,
} from '../../utils/imageEmbed';
import { parseJsonCanvas } from '../../utils/jsonCanvas';
import { parseMermaidFlowchart } from '../../utils/mermaidImport';
import { parseFlowCsvImport } from '../../utils/formats';
import { ShortcutHelp } from './ShortcutHelp';
import { FlowLegend } from './FlowLegend';
import { CanvasCreationBar } from './CanvasCreationBar';
import { ConnectCreateMenu, type ConnectCreateState } from './ConnectCreateMenu';
import { SmartGuideOverlay } from './SmartGuideOverlay';
import React, { useCallback, useState, useEffect, useMemo, useRef } from 'react';
import {
  ReactFlow,
  Background,
  Controls,
  BackgroundVariant,
  ConnectionMode,
  MarkerType,
  NodeChangeset,
  Position,
  SelectionMode,
  useReactFlow,
  useViewportStore,
  type NodeTypes,
  type EdgeTypes,
  type OnConnectEnd,
  type OnConnectStart,
  type OnNodesChange,
} from '@xyflow/react';
import {
  AlignCenterHorizontal,
  AlignCenterVertical,
  AlignEndHorizontal,
  AlignEndVertical,
  AlignHorizontalSpaceAround,
  AlignStartHorizontal,
  AlignStartVertical,
  AlignVerticalSpaceAround,
  BoxSelect,
  CheckSquare,
  ChevronDown,
  ChevronUp,
  Layers,
  Link2,
  Minimize2,
  PanelRight,
  SlidersHorizontal,
  Trash2,
  Unlink,
  X,
} from 'lucide-react';
import { FlowCardNode } from '../nodes/FlowCardNode';
import { LaneNode } from '../nodes/LaneNode';
import { InteractiveEdge } from '../edges/InteractiveEdge';
import { DraggableMiniMap } from './DraggableMiniMap';
import { ContextMenu, type MenuTarget } from './ContextMenu';
import { useFlowStore, viewportSource } from '../../store/useFlowStore';
import { ACCENT_COLORS, UI_THEMES, normalizeHex } from '../../utils/colors';
import type { AlignMode } from '../../utils/align';
import type {
  AccentColor,
  AppFlowEdge,
  AppFlowNode,
  FlowEdgeRenderMeta,
} from '../../types/flowchart';

const CONTROLS_COLLAPSED_KEY = 'route-weaver-controls-collapsed';

const nodeTypes: NodeTypes = {
  flowCard: FlowCardNode,
  laneNode: LaneNode,
};

const edgeTypes: EdgeTypes = {
  interactive: InteractiveEdge,
  smoothstep: InteractiveEdge,
};

function isInput(target: EventTarget | null) {
  return (
    target instanceof HTMLElement &&
    (target.matches('input, textarea, select') || target.isContentEditable)
  );
}

interface FlowCanvasProps {
  exporting: boolean;
  canvasWrapperRef: React.RefObject<HTMLDivElement | null>;
}

export const FlowCanvas: React.FC<FlowCanvasProps> = ({ canvasWrapperRef, exporting }) => {
  const showHelp = useFlowStore((s) => s.showHelp);
  const lod = useFlowStore((s) => s.ui.lod);
  const focusHighlight = useFlowStore((s) => s.ui.focusHighlight);
  const showInspectMarkers = useFlowStore((s) => s.ui.showInspectMarkers);
  const showLeft = useFlowStore((s) => s.ui.showLeft);
  const leftSidebarTab = useFlowStore((s) => s.leftSidebarTab);
  const zoomedOut = useViewportStore((s) => s.transform[2] < 0.55);
  const [menu, setMenu] = useState<MenuTarget | null>(null);
  const [connectCreateTarget, setConnectCreateTarget] =
    useState<ConnectCreateState | null>(null);
  const [smartGuides, setSmartGuides] = useState<SmartGuideLine[]>([]);
  const connectStartClientRef = useRef<{ x: number; y: number } | null>(null);
  const altPressedRef = useRef(false);

  useEffect(() => {
    const syncAlt = (e: KeyboardEvent) => {
      altPressedRef.current = e.altKey;
    };
    const clearAlt = () => {
      altPressedRef.current = false;
    };
    window.addEventListener('keydown', syncAlt);
    window.addEventListener('keyup', syncAlt);
    window.addEventListener('blur', clearAlt);
    return () => {
      window.removeEventListener('keydown', syncAlt);
      window.removeEventListener('keyup', syncAlt);
      window.removeEventListener('blur', clearAlt);
    };
  }, []);
  const [controlsCollapsed, setControlsCollapsed] = useState<boolean>(() => {
    try {
      return localStorage.getItem(CONTROLS_COLLAPSED_KEY) === '1';
    } catch {
      return false;
    }
  });
  const toggleControlsCollapsed = useCallback(() => {
    setControlsCollapsed((prev) => {
      const next = !prev;
      try {
        localStorage.setItem(CONTROLS_COLLAPSED_KEY, next ? '1' : '0');
      } catch {
        // ignore
      }
      return next;
    });
  }, []);

  const pendingViewport = useFlowStore((s) => s.pendingViewport);
  const uiTheme = useFlowStore((s) => s.uiTheme);
  const defaults = useFlowStore((s) => s.defaults);
  const palette = UI_THEMES[uiTheme];

  const project = useFlowStore(
    (s) => s.projects.find((p) => p.id === s.activeProjectId) ?? s.projects[0]
  );
  const board = useMemo(
    () =>
      project.boards.find((b) => b.id === project.activeBoardId) ??
      project.boards[0],
    [project]
  );
  const entityMap = useMemo(
    () => new Map((project.entities ?? []).map((e) => [e.id, e])),
    [project.entities]
  );

  const hidden = useMemo(() => getHiddenNodeIds(board.nodes, board.edges), [board.nodes, board.edges]);
  const hiddenKey = JSON.stringify([...hidden]);
  const onNodesChange = useFlowStore((s) => s.onNodesChange);
  const onEdgesChange = useFlowStore((s) => s.onEdgesChange);
  const onConnect = useFlowStore((s) => s.onConnect);
  const onReconnect = useFlowStore((s) => s.onReconnect);
  const selectedNodeId = useFlowStore((s) => s.selectedNodeId);
  const selectedEdgeId = useFlowStore((s) => s.selectedEdgeId);
  const hoveredNodeId = useFlowStore((s) => s.hoveredNodeId);
  const hoveredEdgeId = useFlowStore((s) => s.hoveredEdgeId);
  const setHoveredNodeId = useFlowStore((s) => s.setHoveredNodeId);
  const diffCompareBoardId = useFlowStore((s) => s.diffCompareBoardId);
  const setDiffCompareBoardId = useFlowStore((s) => s.setDiffCompareBoardId);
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
  const alignSelected = useFlowStore((s) => s.alignSelected);
  const wrapInLane = useFlowStore((s) => s.wrapInLane);
  const updateNodeData = useFlowStore((s) => s.updateNodeData);
  const deleteNode = useFlowStore((s) => s.deleteNode);
  const deleteEdge = useFlowStore((s) => s.deleteEdge);
  const syncBoxSelectionEdges = useFlowStore((s) => s.syncBoxSelectionEdges);
  const isBoxSelectingRef = useRef(false);
  const showRight = useFlowStore((s) => s.ui.showRight);
  const setUi = useFlowStore((s) => s.setUi);

  const laneLinkTargetLaneId = useFlowStore((s) => s.laneLinkTargetLaneId);
  const startLaneLinkMode = useFlowStore((s) => s.startLaneLinkMode);
  const toggleNodeInLane = useFlowStore((s) => s.toggleNodeInLane);

  const traceMode = useFlowStore((s) => s.traceMode);
  const searchQuery = useFlowStore((s) => s.searchQuery);
  const filterRouteTag = useFlowStore((s) => s.filterRouteTag);
  const filterLocation = useFlowStore((s) => s.filterLocation);
  const filterKind = useFlowStore((s) => s.filterKind);
  const filterEdgeLineStyle = useFlowStore((s) => s.filterEdgeLineStyle);
  const saveFocus = useFlowStore((s) => s.saveFocus);
  const loadFocus = useFlowStore((s) => s.loadFocus);

  const importProjectJson = useFlowStore((s) => s.importProjectJson);
  const importJsonCanvasToActiveBoard = useFlowStore((s) => s.importJsonCanvasToActiveBoard);
  const importMermaidToActiveBoard = useFlowStore((s) => s.importMermaidToActiveBoard);
  const importBatchDataToActiveBoard = useFlowStore((s) => s.importBatchDataToActiveBoard);
  const dropEntityOnCanvas = useFlowStore((s) => s.dropEntityOnCanvas);
  const notify = useFlowStore((s) => s.notify);

  // 折りたたまれているレーン枠とそのメンバー対応表
  const { collapsedLaneIds, nodeToCollapsedLane } = useMemo(() => {
    const collapsed = new Set<string>();
    const map = new Map<string, string>();
    for (const n of board.nodes) {
      if (n.data.kind === 'lane' && n.data.laneCollapsed) {
        collapsed.add(n.id);
        for (const memberId of n.data.laneLinkedNodeIds ?? []) {
          if (!map.has(memberId)) map.set(memberId, n.id);
        }
      }
    }
    return { collapsedLaneIds: collapsed, nodeToCollapsedLane: map };
  }, [board.nodes]);

  // ボード間差分比較（有効時）
  const diffBaseBoard = useMemo(
    () =>
      diffCompareBoardId && diffCompareBoardId !== board.id
        ? project.boards.find((b) => b.id === diffCompareBoardId) ?? null
        : null,
    [diffCompareBoardId, board.id, project.boards]
  );

  const boardDiff = useMemo(() => {
    if (!diffBaseBoard) return null;
    return computeFlowBoardDiff(diffBaseBoard, board);
  }, [diffBaseBoard, board]);

  // 点検マーカー（点検タブ表示中 または 常時表示ON時）
  const shouldShowInspect =
    !exporting && (showInspectMarkers || (showLeft && leftSidebarTab === '点検'));
  const inspectMap = useMemo(() => {
    if (!shouldShowInspect) return null;
    const res = checkBoard(project, board.id);
    const map = new Map<string, string[]>();
    const pushIssue = (id: string, label: string) => {
      const list = map.get(id) ?? [];
      list.push(label);
      map.set(id, list);
    };
    for (const id of res.unreachable) pushIssue(id, '未到達');
    for (const id of res.noDestination) pushIssue(id, '遷移先未設定');
    for (const id of res.deadEnd) pushIssue(id, '行き止まり');
    for (const id of res.singleBranch) pushIssue(id, '選択肢不足');
    return map;
  }, [shouldShowInspect, project, board]);

  const selected = useMemo(
    () =>
      board.nodes.filter(
        (n) =>
          n.selected &&
          !n.hidden &&
          !hidden.has(n.id) &&
          !nodeToCollapsedLane.has(n.id)
      ),
    [board.nodes, hidden, nodeToCollapsedLane]
  );
  const multiSelectedCards = useMemo(
    () => selected.filter((n) => n.data.kind !== 'lane'),
    [selected]
  );
  const selectedEdges = useMemo(
    () =>
      board.edges.filter(
        (e) => e.selected && !e.hidden && !hidden.has(e.source) && !hidden.has(e.target)
      ),
    [board.edges, hidden]
  );
  const totalSelectedCount = selected.length + selectedEdges.length;
  const isBoxSelectActive = selectionMode && !connectMode && !laneLinkTargetLaneId;
  const card =
    selected.length === 1 &&
    selected[0].data.kind !== 'lane' &&
    !board.edges.some((e) => e.selected)
      ? selected[0]
      : null;

  // ホバー連動または選択カード基準のトレース経路
  const path = useMemo(() => {
    if (!focusHighlight || connectMode || laneLinkTargetLaneId || exporting) return null;
    const visibleEdges = board.edges.filter(
      (e) =>
        !e.hidden &&
        !hidden.has(e.source) &&
        !hidden.has(e.target) &&
        !nodeToCollapsedLane.has(e.source) &&
        !nodeToCollapsedLane.has(e.target)
    );
    if (hoveredEdgeId) {
      const he = visibleEdges.find((e) => e.id === hoveredEdgeId);
      if (he) {
        return {
          nodeIds: new Set([he.source, he.target]),
          edgeIds: new Set([he.id]),
          upstreamNodeIds: new Set([he.source]),
          downstreamNodeIds: new Set([he.target]),
          upstreamEdgeIds: new Set<string>(),
          downstreamEdgeIds: new Set([he.id]),
        };
      }
    }
    const focusNodeId = hoveredNodeId ?? card?.id ?? null;
    if (!focusNodeId) return null;
    const focusNode = board.nodes.find((n) => n.id === focusNodeId);
    if (!focusNode || focusNode.data.kind === 'lane') return null;
    return getPath(visibleEdges, focusNodeId, traceMode);
  }, [
    focusHighlight,
    connectMode,
    laneLinkTargetLaneId,
    exporting,
    board.edges,
    board.nodes,
    hidden,
    nodeToCollapsedLane,
    hoveredEdgeId,
    hoveredNodeId,
    card,
    traceMode,
  ]);

  const dimmed = useMemo(() => {
    const filters = {
      searchQuery,
      filterRouteTag,
      filterLocation,
      filterKind,
      saveFocus,
      loadFocus,
      entityMap,
    };
    return new Set(
      board.nodes
        .filter((n) => n.data.kind !== 'lane' && isCardDimmed(n.data, filters))
        .map((n) => n.id)
    );
  }, [
    board.nodes,
    searchQuery,
    filterRouteTag,
    filterLocation,
    filterKind,
    saveFocus,
    loadFocus,
    entityMap,
  ]);

  const viewNodes: AppFlowNode[] = useMemo(() => {
    const focusAnchorId = hoveredNodeId ?? card?.id ?? null;
    return board.nodes.map((n) => {
      if (hidden.has(n.id) || nodeToCollapsedLane.has(n.id)) {
        return { ...n, hidden: true };
      }
      if (n.data.kind === 'lane') {
        const isCollapsed = collapsedLaneIds.has(n.id);
        return {
          ...n,
          zIndex: isCollapsed ? 22 : -10,
          dragHandle: '.lane-node-header',
          selectable: isCollapsed,
          selected: Boolean(n.selected || n.id === selectedNodeId),
          style: isCollapsed
            ? { ...n.style, width: 260, height: 'auto', pointerEvents: 'auto' as const }
            : { ...n.style, pointerEvents: 'none' as const },
        };
      }

      const diffStatus =
        !exporting && boardDiff ? boardDiff.nodeStatusMap.get(n.id) : undefined;
      const classes: string[] = [];
      if (n.className) classes.push(n.className);
      if (diffStatus === 'added') classes.push('rw-diff-added');
      else if (diffStatus === 'changed') classes.push('rw-diff-changed');

      if (path && n.id !== focusAnchorId) {
        const inUp = path.upstreamNodeIds.has(n.id);
        const inDown = path.downstreamNodeIds.has(n.id);
        if (inUp && inDown) classes.push('rw-path-both');
        else if (inUp) classes.push('rw-path-up');
        else if (inDown) classes.push('rw-path-down');
        else if (path.nodeIds.has(n.id)) classes.push('rw-path');
        else if (!dimmed.has(n.id)) classes.push('rw-path-dim');
      } else if (
        !exporting &&
        boardDiff &&
        diffStatus === 'unchanged' &&
        !n.selected
      ) {
        classes.push('rw-path-dim');
      }

      const inspectIssues = inspectMap?.get(n.id);
      let nextData = n.data;
      const desiredDiff =
        diffStatus && diffStatus !== 'unchanged' ? diffStatus : undefined;
      const desiredInspect =
        inspectIssues && inspectIssues.length > 0 ? inspectIssues : undefined;
      if (
        nextData.diffStatus !== desiredDiff ||
        nextData.inspectIssues !== desiredInspect
      ) {
        nextData = {
          ...nextData,
          diffStatus: desiredDiff,
          inspectIssues: desiredInspect,
        };
      }

      return {
        ...n,
        data: nextData,
        ...(classes.length > 0 ? { className: classes.join(' ') } : {}),
      };
    });
  }, [
    board.nodes,
    hidden,
    nodeToCollapsedLane,
    collapsedLaneIds,
    selectedNodeId,
    exporting,
    boardDiff,
    inspectMap,
    path,
    hoveredNodeId,
    card,
    dimmed,
  ]);

  const pendingFocusNodeId = useFlowStore((s) => s.pendingFocusNodeId);
  const clearPendingFocus = useFlowStore((s) => s.clearPendingFocus);
  const pendingFocusEdgeId = useFlowStore((s) => s.pendingFocusEdgeId);
  const clearPendingFocusEdge = useFlowStore((s) => s.clearPendingFocusEdge);
  const addNode = useFlowStore((s) => s.addNode);
  const pushSnapshot = useFlowStore((s) => s.pushSnapshot);
  const undo = useFlowStore((s) => s.undo);
  const redo = useFlowStore((s) => s.redo);

  const { setCenter, fitView, screenToFlowPosition, getViewport, setViewport } = useReactFlow();
  useEffect(() => {
    viewportSource.get = getViewport;
    return () => {
      delete viewportSource.get;
    };
  }, [getViewport]);
  useEffect(() => {
    setMenu(null);
    setConnectCreateTarget(null);
    setSmartGuides([]);
  }, [project.id, board.id]);

  function openMenu(e: React.MouseEvent | MouseEvent, type: MenuTarget['type'], id = '') {
    if (isInput(e.target)) return;
    e.preventDefault();
    if (type === 'node') {
      if (selected.length > 1 && selected.some((n) => n.id === id)) type = 'selection';
      else setSelectedNodeId(id);
    }
    if (type === 'edge') setSelectedEdgeId(id);
    setMenu({ x: e.clientX, y: e.clientY, type, id });
  }
  const prevBoardIdRef = useRef<string>(board.id);

  const sourceNodeTitle = useMemo(() => {
    if (!connectSourceNodeId) return null;
    const source = board.nodes.find((n) => n.id === connectSourceNodeId);
    return source?.data.spoilerMasked ? '???' : source?.data.title ?? null;
  }, [board.nodes, connectSourceNodeId]);

  const targetLinkLane = useMemo(() => {
    if (!laneLinkTargetLaneId) return null;
    return board.nodes.find((n) => n.id === laneLinkTargetLaneId) ?? null;
  }, [board.nodes, laneLinkTargetLaneId]);

  // ボード切替・ノード指定・エッジ指定時にビューを合わせる
  useEffect(() => {
    if (pendingViewport) {
      setViewport(pendingViewport);
      prevBoardIdRef.current = board.id;
      useFlowStore.setState({ pendingViewport: null });
      return;
    }
    const timer = setTimeout(() => {
      if (pendingFocusEdgeId) {
        const edge = board.edges.find((e) => e.id === pendingFocusEdgeId);
        if (edge && !hidden.has(edge.source) && !hidden.has(edge.target)) {
          fitView({
            nodes: [{ id: edge.source }, { id: edge.target }],
            padding: 0.35,
            duration: 420,
            maxZoom: 1.15,
          });
        }
        clearPendingFocusEdge();
        prevBoardIdRef.current = board.id;
        return;
      }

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
  }, [
    board.id,
    board.nodes,
    board.edges,
    pendingViewport,
    setViewport,
    pendingFocusNodeId,
    pendingFocusEdgeId,
    hidden,
    setCenter,
    fitView,
    clearPendingFocus,
    clearPendingFocusEdge,
  ]);

  // キーボードショートカット（モーダル表示中は `[data-modal-open="true"]` でガード）
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.isComposing || isInput(e.target)) return;
      const plain = !e.ctrlKey && !e.metaKey && !e.altKey;
      if (showHelp) {
        if (e.key === 'Escape' || (plain && !e.repeat && e.key === '?')) {
          useFlowStore.setState({ showHelp: false });
        }
        return;
      }
      if (
        document.querySelector('[data-modal-open="true"]') ||
        document.querySelector('.fixed.inset-0')
      ) {
        return;
      }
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
      if (
        (e.ctrlKey || e.metaKey) &&
        key === 'c' &&
        selected.length &&
        !window.getSelection()?.toString()
      ) {
        e.preventDefault();
        if (!e.repeat) useFlowStore.getState().copyNodes(selected.map((n) => n.id));
        return;
      }
      if ((e.ctrlKey || e.metaKey) && key === 'v' && useFlowStore.getState().clipboard) {
        e.preventDefault();
        const rect = canvasWrapperRef.current?.getBoundingClientRect();
        if (!e.repeat && rect) {
          useFlowStore.getState().pasteClipboard(
            screenToFlowPosition({
              x: rect.left + rect.width / 2,
              y: rect.top + rect.height / 2,
            })
          );
        }
        return;
      }
      if ((e.ctrlKey || e.metaKey) && key === 'd' && selected.length) {
        e.preventDefault();
        if (!e.repeat) useFlowStore.getState().duplicateNode(selected.map((n) => n.id));
        return;
      }
      if (!e.repeat && plain && key === 'f2' && selectedNodeId) {
        const targetNode = board.nodes.find((n) => n.id === selectedNodeId);
        if (targetNode && !targetNode.data.spoilerMasked) {
          useFlowStore.setState({ titleEditNodeId: targetNode.id });
          return;
        }
      }
      if (!e.repeat && plain && card && !card.data.spoilerMasked) {
        if (key === 'tab') {
          e.preventDefault();
          useFlowStore.getState().addConnectedChild(card.id, e.shiftKey ? 'right' : 'down');
        }
        if (key === 'enter' && !e.shiftKey) {
          e.preventDefault();
          useFlowStore.getState().addSiblingNode(card.id);
        }
        if (key === 'n') {
          useFlowStore.getState().addConnectedChild(card.id, e.shiftKey ? 'right' : 'down');
        }
        if (key === 'b') {
          useFlowStore.getState().addBranchPair(card.id, e.shiftKey ? 'right' : 'down');
        }
      }
      if (e.key === 'Escape') {
        if (menu) {
          setMenu(null);
          return;
        }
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
  }, [
    canvasWrapperRef,
    screenToFlowPosition,
    showHelp,
    menu,
    selected,
    selectedNodeId,
    board.nodes,
    selectedEdges,
    card,
    undo,
    redo,
    connectMode,
    setConnectMode,
    selectionMode,
    setSelectionMode,
    selectAllVisible,
    clearAllSelection,
    laneLinkTargetLaneId,
    startLaneLinkMode,
  ]);

  // エッジの集約（折りたたみレーン）・線種フィルタ・差分ゴースト・検索ハイライト・最適接続面を構築
  const styledEdges: AppFlowEdge[] = useMemo(() => {
    const nodeMap = new Map(viewNodes.map((n) => [n.id, n]));
    const baseList =
      !exporting && boardDiff
        ? [...board.edges, ...boardDiff.removedGhostEdges]
        : board.edges;

    const rawEntries: { edge: AppFlowEdge; aggregatedCount?: number }[] = [];
    const aggBuckets = new Map<
      string,
      { src: string; tgt: string; edges: AppFlowEdge[] }
    >();

    for (const edge of baseList) {
      if (hidden.has(edge.source) || hidden.has(edge.target)) continue;
      const isDiffRemoved = edge.id.startsWith('diff_removed_');
      const lineStyle =
        edge.data?.lineStyle ?? (edge.data?.dashed ? 'dashed' : defaults.edgeLineStyle);

      if (!isDiffRemoved && filterEdgeLineStyle && lineStyle !== filterEdgeLineStyle) {
        continue;
      }

      const mappedSrc = nodeToCollapsedLane.get(edge.source) ?? edge.source;
      const mappedTgt = nodeToCollapsedLane.get(edge.target) ?? edge.target;
      if (mappedSrc === mappedTgt) continue;

      if (mappedSrc !== edge.source || mappedTgt !== edge.target) {
        const key = `${mappedSrc}-->${mappedTgt}`;
        const bucket = aggBuckets.get(key) ?? {
          src: mappedSrc,
          tgt: mappedTgt,
          edges: [],
        };
        bucket.edges.push(edge);
        aggBuckets.set(key, bucket);
      } else {
        rawEntries.push({ edge });
      }
    }

    for (const [key, bucket] of aggBuckets) {
      const sample = bucket.edges[0];
      rawEntries.push({
        aggregatedCount: bucket.edges.length,
        edge: {
          ...sample,
          id: `agg_${key}`,
          source: bucket.src,
          target: bucket.tgt,
          selectable: false,
          label: bucket.edges.length === 1 ? sample.label : '',
          data: {
            ...(sample.data ?? {}),
            lineStyle: bucket.edges.length > 1 ? 'thick' : sample.data?.lineStyle,
          },
        },
      });
    }

    const allResolvedEdges = rawEntries.map((x) => x.edge);

    return rawEntries.map(({ edge, aggregatedCount }) => {
      const { sourceHandle, targetHandle } = resolveEdgeHandles(
        edge,
        nodeMap,
        allResolvedEdges
      );

      const diffStatus: FlowEdgeRenderMeta['diffStatus'] =
        !exporting && boardDiff
          ? edge.id.startsWith('diff_removed_')
            ? 'removed'
            : boardDiff.edgeStatusMap.get(edge.id) ?? 'unchanged'
          : undefined;

      const searchMatched =
        !exporting &&
        searchQuery.trim() !== '' &&
        matchesEdgeText(edge, searchQuery);

      const onPath = path?.edgeIds.has(edge.id);
      const inUp = Boolean(path?.upstreamEdgeIds.has(edge.id));
      const inDown = Boolean(path?.downstreamEdgeIds.has(edge.id));
      const pathDirection: FlowEdgeRenderMeta['pathDirection'] =
        inUp && inDown ? 'both' : inUp ? 'up' : inDown ? 'down' : undefined;
      const pathStrokeHex =
        pathDirection === 'up'
          ? palette.isLight
            ? '#7c3aed'
            : '#a78bfa'
          : pathDirection === 'down'
          ? palette.isLight
            ? '#0284c7'
            : '#38bdf8'
          : pathDirection === 'both'
          ? palette.isLight
            ? '#0d9488'
            : '#2dd4bf'
          : null;

      const fade =
        !edge.selected &&
        !searchMatched &&
        !(diffStatus && diffStatus !== 'unchanged') &&
        (dimmed.has(edge.source) ||
          dimmed.has(edge.target) ||
          (path && !onPath) ||
          (!exporting && boardDiff && diffStatus === 'unchanged'));

      const diffHex =
        diffStatus === 'added'
          ? '#10b981'
          : diffStatus === 'changed'
          ? '#f59e0b'
          : diffStatus === 'removed'
          ? '#f43f5e'
          : null;

      const customHex = normalizeHex(edge.data?.customColor);
      const colorKey = edge.data?.color;
      const strokeHex = diffHex
        ? diffHex
        : searchMatched
        ? '#f59e0b'
        : customHex
        ? customHex
        : colorKey
        ? ACCENT_COLORS[colorKey]?.hex ?? '#6366f1'
        : edge.selected
        ? palette.selectedEdgeHex
        : pathStrokeHex
        ? pathStrokeHex
        : onPath
        ? palette.selectedEdgeHex
        : palette.defaultEdgeHex;

      const lineStyle =
        diffStatus === 'removed'
          ? 'dashed'
          : edge.data?.lineStyle ??
            (edge.data?.dashed ? 'dashed' : defaults.edgeLineStyle);
      const arrowType = edge.data?.arrowType ?? defaults.edgeArrowType;
      const marker = {
        type: MarkerType.ArrowClosed,
        color: strokeHex,
        width: lineStyle === 'thick' ? 20 : 18,
        height: lineStyle === 'thick' ? 20 : 18,
      };

      const renderMeta: FlowEdgeRenderMeta = {
        searchMatched,
        diffStatus,
        aggregatedCount,
        pathDirection,
      };

      return {
        ...edge,
        type: 'interactive',
        animated: Boolean(edge.animated) || diffStatus === 'added',
        data: {
          ...edge.data,
          ...(fade ? { dimmed: true } : { dimmed: false }),
          __renderMeta: renderMeta,
        },
        sourceHandle,
        targetHandle,
        reconnectable: !aggregatedCount && diffStatus !== 'removed',
        markerStart: arrowType === 'both' ? marker : undefined,
        markerEnd: arrowType === 'none' ? undefined : marker,
        style: {
          ...edge.style,
          stroke: strokeHex,
          ...(fade ? { opacity: 0.15 } : {}),
          strokeWidth:
            (lineStyle === 'thick'
              ? edge.selected
                ? 4.6
                : 3.6
              : edge.selected
              ? 3
              : 2.2) +
            (onPath || searchMatched ? 1.4 : 0),
          strokeDasharray: lineStyle === 'dashed' ? '6 4' : undefined,
        },
      };
    });
  }, [
    board.edges,
    viewNodes,
    hidden,
    nodeToCollapsedLane,
    filterEdgeLineStyle,
    exporting,
    boardDiff,
    searchQuery,
    palette,
    path,
    dimmed,
    defaults,
  ]);

  // 名簿エンティティ＆各種ファイルのドラッグ＆ドロップ読込
  const handleDragOver = useCallback((e: React.DragEvent<HTMLDivElement>) => {
    if (
      e.dataTransfer.types.includes('application/routeweaver-entity-id') ||
      e.dataTransfer.types.includes('Files')
    ) {
      e.preventDefault();
      e.dataTransfer.dropEffect = 'copy';
    }
  }, []);

  const handleDrop = useCallback(
    async (e: React.DragEvent<HTMLDivElement>) => {
      const entityId = e.dataTransfer.getData('application/routeweaver-entity-id');
      if (entityId) {
        e.preventDefault();
        const pos = screenToFlowPosition({ x: e.clientX, y: e.clientY });
        dropEntityOnCanvas(entityId, {
          x: Math.round(pos.x - 140),
          y: Math.round(pos.y - 65),
        });
        return;
      }

      const file = e.dataTransfer.files?.[0];
      if (!file) return;
      e.preventDefault();
      const lower = file.name.toLowerCase();
      try {
        if (lower.endsWith('.png')) {
          const buf = await file.arrayBuffer();
          const proj = extractProjectFromPngBuffer(buf);
          if (proj) {
            importProjectJson(proj);
            notify(`PNG画像から「${proj.name}」を復元しました`);
          } else {
            alert('このPNG画像にはRouteWeaverの編集データが埋め込まれていません。');
          }
        } else if (lower.endsWith('.svg')) {
          const text = await file.text();
          const proj = extractProjectFromSvgString(text);
          if (proj) {
            importProjectJson(proj);
            notify(`SVG画像から「${proj.name}」を復元しました`);
          } else {
            alert('このSVG画像にはRouteWeaverの編集データが埋め込まれていません。');
          }
        } else if (lower.endsWith('.canvas')) {
          const text = await file.text();
          const parsed = parseJsonCanvas(text);
          if (parsed.nodes.length > 0) {
            importJsonCanvasToActiveBoard({
              nodes: parsed.nodes,
              edges: parsed.edges,
              mode: 'append',
            });
          }
        } else if (lower.endsWith('.json')) {
          const text = await file.text();
          const proj = parseImportedProjectJson(text);
          if (proj) {
            importProjectJson(proj);
            notify(`JSONから「${proj.name}」を読み込みました`);
          } else {
            alert('有効なRouteWeaverプロジェクトJSONではありません。');
          }
        } else if (lower.endsWith('.csv')) {
          const text = await file.text();
          const parsed = parseFlowCsvImport(text, project);
          if (parsed.nodes.length > 0) {
            importBatchDataToActiveBoard({
              nodes: parsed.nodes,
              edges: parsed.edges,
              mode: 'append',
              layout: parsed.edges.length > 0 ? 'TB' : 'none',
            });
          }
        } else if (lower.endsWith('.mmd') || lower.endsWith('.mermaid')) {
          const text = await file.text();
          const parsed = parseMermaidFlowchart(text);
          if (parsed.nodes.length > 0) {
            importMermaidToActiveBoard({
              nodes: parsed.nodes,
              edges: parsed.edges,
              mode: 'append',
              direction: parsed.direction,
            });
          }
        }
      } catch {
        alert('ドロップされたファイルの読み込みに失敗しました。');
      }
    },
    [
      screenToFlowPosition,
      dropEntityOnCanvas,
      importProjectJson,
      importJsonCanvasToActiveBoard,
      importBatchDataToActiveBoard,
      importMermaidToActiveBoard,
      notify,
      project,
    ]
  );

  const multiCardIds = useMemo(
    () => multiSelectedCards.map((n) => n.id),
    [multiSelectedCards]
  );
  const allMultiMinimized =
    multiSelectedCards.length > 0 &&
    multiSelectedCards.every((n) => Boolean(n.data.minimized));

  // カードドラッグ時のスマートガイド（整列スナップ補助線）＋15pxグリッド制御
  const handleNodesChange: OnNodesChange<AppFlowNode> = useCallback(
    (changes) => {
      const list = changes.toArray();
      const draggingPosChanges = list.filter(
        (c): c is Extract<(typeof list)[number], { type: 'position' }> =>
          c.type === 'position' && Boolean(c.dragging && c.position)
      );
      const endedPosChanges = list.some(
        (c) => c.type === 'position' && c.dragging === false
      );

      let nextChangeset = changes;

      if (draggingPosChanges.length === 1) {
        const dc = draggingPosChanges[0];
        const movingNode = viewNodes.find((n) => n.id === dc.id);
        if (movingNode && dc.position) {
          const snapped = computeSmartGuides(
            movingNode,
            dc.position,
            viewNodes,
            altPressedRef.current
          );
          setSmartGuides(snapped.guides);
          nextChangeset = new NodeChangeset(
            list.map((c) =>
              c.type === 'position' && c.id === dc.id
                ? { ...c, position: snapped.position }
                : c
            )
          );
        }
      } else if (draggingPosChanges.length >= 2) {
        if (smartGuides.length > 0) setSmartGuides([]);
        if (!altPressedRef.current) {
          const first = draggingPosChanges[0].position!;
          const dx = snapToGridValue(first.x) - first.x;
          const dy = snapToGridValue(first.y) - first.y;
          nextChangeset = new NodeChangeset(
            list.map((c) =>
              c.type === 'position' && c.dragging && c.position
                ? {
                    ...c,
                    position: {
                      x: Math.round(c.position.x + dx),
                      y: Math.round(c.position.y + dy),
                    },
                  }
                : c
            )
          );
        }
      } else if (endedPosChanges) {
        setSmartGuides([]);
      }

      onNodesChange(nextChangeset);
      if (isBoxSelectingRef.current) {
        syncBoxSelectionEdges();
      }
    },
    [viewNodes, smartGuides.length, onNodesChange, syncBoxSelectionEdges]
  );

  // ハンドルから空白へドロップしたときの新規作成メニュー起動
  const handleConnectStart: OnConnectStart = useCallback((event) => {
    const pt = 'touches' in event ? event.touches[0] : event;
    connectStartClientRef.current = pt
      ? { x: pt.clientX, y: pt.clientY }
      : null;
  }, []);

  const handleConnectEnd: OnConnectEnd = useCallback(
    (event, connectionState) => {
      const startPt = connectStartClientRef.current;
      connectStartClientRef.current = null;
      if (connectMode || laneLinkTargetLaneId) return;
      if (
        connectionState.isValid ||
        !connectionState.fromNode ||
        connectionState.toNode
      ) {
        return;
      }

      const origin = board.nodes.find(
        (n) => n.id === connectionState.fromNode.id
      );
      if (
        !origin ||
        origin.data.kind === 'lane' ||
        origin.data.spoilerMasked
      ) {
        return;
      }

      const targetEl = event.target as HTMLElement | null;
      if (
        targetEl?.closest('.react-flow__node-flowCard') ||
        targetEl?.closest('[data-minimap-obstacle="true"]') ||
        targetEl?.closest('.draggable-minimap-container')
      ) {
        return;
      }

      const pt =
        'changedTouches' in event ? event.changedTouches[0] : event;
      if (!pt) return;
      if (
        startPt &&
        Math.hypot(pt.clientX - startPt.x, pt.clientY - startPt.y) < 26
      ) {
        return;
      }

      const flowPos = screenToFlowPosition(
        { x: pt.clientX, y: pt.clientY },
        { snapToGrid: false }
      );
      const reverseDirection =
        connectionState.fromPosition === Position.Top ||
        connectionState.fromPosition === Position.Left;

      setConnectCreateTarget({
        clientX: pt.clientX,
        clientY: pt.clientY,
        flowPos,
        fromNodeId: origin.id,
        fromNodeTitle: origin.data.title || '無題',
        reverseDirection,
      });
    },
    [connectMode, laneLinkTargetLaneId, board.nodes, screenToFlowPosition]
  );

  return (
    <div
      ref={canvasWrapperRef}
      onDragOver={handleDragOver}
      onDrop={handleDrop}
      data-lod={zoomedOut && lod && !exporting ? '' : undefined}
      onKeyDownCapture={(e) => {
        if (
          !e.key.startsWith('Arrow') ||
          isInput(e.target) ||
          e.nativeEvent.isComposing ||
          document.querySelector('[data-modal-open="true"]') ||
          document.querySelector('.fixed.inset-0') ||
          !(e.target instanceof Element)
        ) {
          return;
        }
        const node = e.target.closest('.react-flow__node');
        const moving = selected.filter((n) => n.draggable !== false);
        if (
          moving.length &&
          (node
            ? moving.some((n) => n.id === node.getAttribute('data-id'))
            : e.target.closest('.react-flow__nodesselection-rect'))
        ) {
          pushSnapshot('move:' + moving.map((n) => n.id).join(','));
        }
      }}
      style={{ backgroundColor: palette.canvasBgHex }}
      className="relative h-full w-full flex-1 transition-colors duration-200"
    >
      {/* ボード間差分（Diff）比較バナー */}
      {!exporting && boardDiff && diffBaseBoard && (
        <div
          className={`pointer-events-auto absolute left-1/2 top-3 z-30 -translate-x-1/2 flex flex-wrap items-center gap-2 rounded-xl border px-3 py-1.5 text-[11px] shadow-xl ${
            palette.isLight
              ? 'border-indigo-300 bg-white/95 text-slate-800'
              : 'border-indigo-500/40 bg-slate-900/95 text-slate-100'
          }`}
        >
          <span className="font-bold text-indigo-500">
            差分比較: 「{diffBaseBoard.name}」→「{board.name}」
          </span>
          <span className="rounded-full bg-emerald-500/15 px-2 py-0.5 font-bold text-emerald-500">
            +新規 {boardDiff.counts.addedNodes}カード / {boardDiff.counts.addedEdges}線
          </span>
          <span className="rounded-full bg-amber-500/15 px-2 py-0.5 font-bold text-amber-500">
            変化 {boardDiff.counts.changedNodes}カード / {boardDiff.counts.changedEdges}線
          </span>
          <span className="rounded-full bg-rose-500/15 px-2 py-0.5 font-bold text-rose-500">
            消滅 {boardDiff.counts.removedNodes}カード / {boardDiff.counts.removedEdges}線
          </span>
          <button
            type="button"
            onClick={() => setDiffCompareBoardId(null)}
            className="ml-1 inline-flex items-center gap-0.5 rounded-md bg-slate-500/20 px-2 py-0.5 font-semibold hover:bg-slate-500/35 transition"
          >
            <X className="h-3 w-3" />
            比較終了
          </button>
        </div>
      )}

      {/* 複数カード選択時のフローティング整列・一括操作バー */}
      {!exporting &&
        !boardDiff &&
        multiSelectedCards.length >= 2 &&
        !connectMode &&
        !laneLinkTargetLaneId && (
          <div
            className={`pointer-events-auto absolute left-1/2 top-3 z-30 -translate-x-1/2 flex flex-wrap items-center gap-1 rounded-xl border px-2.5 py-1.5 text-[11px] shadow-2xl ${
              palette.isLight
                ? 'border-slate-300 bg-white/95 text-slate-800'
                : 'border-slate-700 bg-slate-900/95 text-slate-100'
            }`}
          >
            <span className="px-1.5 font-bold text-indigo-500">
              {multiSelectedCards.length}件選択中
            </span>
            <div className="h-4 w-px bg-slate-500/30" />
            {(
              [
                { mode: 'left' as AlignMode, title: '左揃え', icon: AlignStartVertical, min: 2 },
                { mode: 'centerX' as AlignMode, title: '左右中央揃え', icon: AlignCenterVertical, min: 2 },
                { mode: 'right' as AlignMode, title: '右揃え', icon: AlignEndVertical, min: 2 },
                { mode: 'top' as AlignMode, title: '上揃え', icon: AlignStartHorizontal, min: 2 },
                { mode: 'centerY' as AlignMode, title: '上下中央揃え', icon: AlignCenterHorizontal, min: 2 },
                { mode: 'bottom' as AlignMode, title: '下揃え', icon: AlignEndHorizontal, min: 2 },
                { mode: 'distributeX' as AlignMode, title: '横に等間隔配置', icon: AlignHorizontalSpaceAround, min: 3 },
                { mode: 'distributeY' as AlignMode, title: '縦に等間隔配置', icon: AlignVerticalSpaceAround, min: 3 },
              ] as const
            ).map((btn) => {
              if (multiSelectedCards.length < btn.min) return null;
              const Icon = btn.icon;
              return (
                <button
                  key={btn.mode}
                  type="button"
                  title={btn.title}
                  onClick={() => alignSelected(multiCardIds, btn.mode)}
                  className={`rounded p-1 transition ${
                    palette.isLight
                      ? 'hover:bg-indigo-100 hover:text-indigo-700'
                      : 'hover:bg-slate-800 hover:text-indigo-300'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                </button>
              );
            })}
            <div className="h-4 w-px bg-slate-500/30" />
            <button
              type="button"
              title="選択カードを新しい枠/レーンで囲む"
              onClick={() => wrapInLane(multiCardIds)}
              className={`inline-flex items-center gap-1 rounded px-1.5 py-1 font-semibold transition ${
                palette.isLight
                  ? 'hover:bg-sky-100 text-sky-700'
                  : 'hover:bg-sky-500/20 text-sky-300'
              }`}
            >
              <Layers className="h-3.5 w-3.5" />
              <span>枠で囲む</span>
            </button>
            <button
              type="button"
              title={allMultiMinimized ? '選択カードを展開' : '選択カードを最小化'}
              onClick={() =>
                updateNodeData(multiCardIds, { minimized: !allMultiMinimized })
              }
              className={`inline-flex items-center gap-1 rounded px-1.5 py-1 font-medium transition ${
                palette.isLight ? 'hover:bg-slate-100' : 'hover:bg-slate-800'
              }`}
            >
              <Minimize2 className="h-3.5 w-3.5" />
              <span>{allMultiMinimized ? '展開' : '最小化'}</span>
            </button>
            <div className="flex items-center gap-1 px-1">
              {(Object.keys(ACCENT_COLORS) as AccentColor[]).map((c) => (
                <button
                  key={c}
                  type="button"
                  title={`選択カードの色を${ACCENT_COLORS[c].label}に変更`}
                  onClick={() =>
                    updateNodeData(multiCardIds, { color: c, customColors: undefined })
                  }
                  style={{ backgroundColor: ACCENT_COLORS[c].hex }}
                  className="h-3.5 w-3.5 rounded-full opacity-80 hover:opacity-100 hover:scale-115 transition"
                />
              ))}
            </div>
            <div className="h-4 w-px bg-slate-500/30" />
            {!showRight && (
              <button
                type="button"
                title="右パネルを開いて一括詳細設定"
                onClick={() => setUi({ showRight: true })}
                className="inline-flex items-center gap-1 rounded bg-indigo-600 px-2 py-1 font-semibold text-white hover:bg-indigo-500 transition"
              >
                <PanelRight className="h-3.5 w-3.5" />
                <span>一括設定</span>
              </button>
            )}
            <button
              type="button"
              title="選択カードを一括削除"
              onClick={() => deleteNode(multiCardIds)}
              className="inline-flex items-center gap-1 rounded px-1.5 py-1 font-semibold text-rose-500 hover:bg-rose-500/15 transition"
            >
              <Trash2 className="h-3.5 w-3.5" />
              <span>削除</span>
            </button>
            <button
              type="button"
              title="選択を解除 (Esc)"
              onClick={clearAllSelection}
              className={`rounded p-1 transition ${
                palette.isLight
                  ? 'text-slate-500 hover:bg-slate-200 hover:text-slate-900'
                  : 'text-slate-400 hover:bg-slate-800 hover:text-white'
              }`}
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        )}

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

      {/* 範囲選択モード中のガイドバナー（複数カード選択バーが出ていないとき） */}
      {isBoxSelectActive && multiSelectedCards.length < 2 && (
        <div className="pointer-events-auto absolute left-1/2 top-3 z-30 -translate-x-1/2 flex flex-wrap items-center gap-2.5 rounded-full border border-indigo-400/60 bg-indigo-950/95 px-4 py-1.5 text-xs text-indigo-100 shadow-xl">
          <BoxSelect className="h-3.5 w-3.5 text-indigo-300 shrink-0" />
          <span>
            <strong>範囲選択モード</strong>：ドラッグで囲んで選択（現在{' '}
            <strong>{totalSelectedCount}件</strong>・中/右ドラッグで移動）
          </span>
          <button
            type="button"
            onClick={selectAllVisible}
            className="inline-flex items-center gap-1 rounded-full bg-indigo-700/80 px-2.5 py-0.5 text-[11px] font-semibold text-white hover:bg-indigo-600 transition"
          >
            <CheckSquare className="h-3 w-3" />
            全選択
          </button>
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

      {/* 接続線選択中のフローティング操作バー */}
      {!exporting &&
        !isBoxSelectActive &&
        !connectMode &&
        !laneLinkTargetLaneId &&
        selectedEdges.length >= 1 &&
        selected.length === 0 && (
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
              title={
                selectedEdges.length === 1
                  ? 'この接続線を切り離す'
                  : '選択中の接続線をすべて切り離す'
              }
              className="inline-flex items-center gap-1 rounded-full bg-rose-600 px-2.5 py-0.5 text-[11px] font-bold text-white shadow-sm hover:bg-rose-500 transition cursor-pointer"
            >
              <Unlink className="h-3 w-3" />
              <span>
                {selectedEdges.length === 1
                  ? '切り離す'
                  : `${selectedEdges.length}本を切り離す`}
              </span>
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

      {showHelp && (
        <ShortcutHelp onClose={() => useFlowStore.setState({ showHelp: false })} />
      )}
      {menu && (
        <ContextMenu
          menu={menu}
          selected={selected.map((n) => n.id)}
          close={() => setMenu(null)}
        />
      )}
      {connectCreateTarget && (
        <ConnectCreateMenu
          target={connectCreateTarget}
          onClose={() => setConnectCreateTarget(null)}
        />
      )}
      {!exporting && <SmartGuideOverlay guides={smartGuides} />}
      <ReactFlow
        disableKeyboardA11y={showHelp}
        onMoveStart={() => {
          setMenu(null);
          setConnectCreateTarget(null);
        }}
        onPaneContextMenu={(e) => openMenu(e, 'pane')}
        onNodeContextMenu={(e, n) => openMenu(e, 'node', n.id)}
        onEdgeContextMenu={(e, edge) => {
          if (!edge.id.startsWith('agg_') && !edge.id.startsWith('diff_removed_')) {
            openMenu(e, 'edge', edge.id);
          }
        }}
        onSelectionContextMenu={(e) => openMenu(e, 'selection')}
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
          const cardOrCollapsed = selNodes.filter(
            (n) => n.data.kind !== 'lane' || n.data.laneCollapsed
          );
          if (cardOrCollapsed.length === 1 && selEdges.length === 0) {
            if (selectedNodeId !== cardOrCollapsed[0].id || selectedEdgeId !== null) {
              setSelectedNodeId(cardOrCollapsed[0].id);
            }
          } else if (cardOrCollapsed.length === 0 && selEdges.length === 1) {
            if (selectedEdgeId !== selEdges[0].id || selectedNodeId !== null) {
              setSelectedEdgeId(selEdges[0].id);
            }
          } else if (cardOrCollapsed.length >= 2 || selEdges.length >= 2) {
            if (selectedNodeId !== null || selectedEdgeId !== null) {
              setSelectedNodeId(null);
              setSelectedEdgeId(null);
            }
          }
        }}
        elementsSelectable={!connectMode}
        nodes={viewNodes}
        edges={styledEdges}
        nodeTypes={nodeTypes}
        edgeTypes={edgeTypes}
        onNodesChange={handleNodesChange}
        onEdgesChange={(changes) => {
          onEdgesChange(changes);
          if (isBoxSelectingRef.current) {
            syncBoxSelectionEdges();
          }
        }}
        onConnect={onConnect}
        onConnectStart={handleConnectStart}
        onConnectEnd={handleConnectEnd}
        onReconnect={onReconnect}
        edgesReconnectable
        onNodeDragStart={() => pushSnapshot()}
        onNodeDragStop={() => setSmartGuides([])}
        onBeforeDelete={async ({ nodes, edges }) => {
          if (nodes.length || edges.length) pushSnapshot();
          return true;
        }}
        onNodeMouseEnter={(_e, node) => {
          if (node.data.kind !== 'lane') {
            setHoveredNodeId(node.id);
          }
        }}
        onNodeMouseLeave={(_e, node) => {
          if (useFlowStore.getState().hoveredNodeId === node.id) {
            setHoveredNodeId(null);
          }
        }}
        onNodeClick={(_e, node) => {
          if (node.data.kind === 'lane') {
            const targetEl = _e.target as HTMLElement | null;
            if (!targetEl?.closest('.lane-node-header')) return;
            setSelectedNodeId(node.id);
            return;
          }
          if (laneLinkTargetLaneId) {
            toggleNodeInLane(laneLinkTargetLaneId, node.id);
            return;
          }
          if (connectMode) {
            handleConnectClickOnNode(node.id);
            return;
          }
          if (!_e.ctrlKey && !_e.metaKey && !_e.shiftKey) {
            setSelectedNodeId(node.id);
          }
        }}
        onEdgeClick={(e, edge) => {
          if (edge.id.startsWith('agg_') || edge.id.startsWith('diff_removed_')) return;
          if (!e.ctrlKey && !e.metaKey && !e.shiftKey) setSelectedEdgeId(edge.id);
        }}
        onEdgeDoubleClick={(_, edge) => {
          if (
            !connectMode &&
            !edge.id.startsWith('agg_') &&
            !edge.id.startsWith('diff_removed_')
          ) {
            useFlowStore.setState({ editingEdgeId: edge.id });
          }
        }}
        onPaneClick={() => {
          useFlowStore.setState({ editingEdgeId: null, selectedEntityId: null });
          setConnectCreateTarget(null);
          setSelectedNodeId(null);
          setSelectedEdgeId(null);
          setHoveredNodeId(null);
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
        snapToGrid={false}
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
        {/* 左上：折りたたみ可能な自動凡例（使用中のノード種別・線種・SAVE/LOADのみ表示） */}
        {!exporting && <FlowLegend nodes={viewNodes} edges={styledEdges} />}

        {/* 下部中央：フローティング作成・接続ドックバー */}
        {!exporting && <CanvasCreationBar />}

        {/* 左下：折りたたみ可能なズーム・ロックコントロール */}
        {!exporting && (
          <div
            data-minimap-obstacle="true"
            style={{ left: 15, bottom: 15 }}
            className="collapsible-controls-shell nopan nodrag absolute z-20 flex flex-col items-start gap-1.5 select-none"
          >
            {!controlsCollapsed && <Controls />}
            <button
              type="button"
              onClick={toggleControlsCollapsed}
              title={
                controlsCollapsed
                  ? 'ズーム・ロック操作バーを表示'
                  : 'ズーム・ロック操作バーを折りたたむ'
              }
              className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[10.5px] font-semibold shadow-md transition ${
                palette.isLight
                  ? uiTheme === 'paper'
                    ? 'border-[#d6d0c0] bg-[#faf7ef]/95 text-stone-700 hover:bg-[#f2ede0]'
                    : 'border-slate-300 bg-white/95 text-slate-700 hover:bg-slate-100'
                  : 'border-slate-700/80 bg-slate-900/95 text-slate-300 hover:bg-slate-800 hover:text-white'
              }`}
            >
              {controlsCollapsed ? (
                <>
                  <SlidersHorizontal className="h-3 w-3" />
                  <span>操作</span>
                  <ChevronUp className="h-3 w-3 opacity-70" />
                </>
              ) : (
                <>
                  <ChevronDown className="h-3 w-3 opacity-70" />
                  <span>隠す</span>
                </>
              )}
            </button>
          </div>
        )}

        {!exporting && (
          <DraggableMiniMap
            canvasWrapperRef={canvasWrapperRef}
            uiTheme={uiTheme}
          />
        )}
      </ReactFlow>
    </div>
  );
};
