import type { Viewport } from '@xyflow/react';
import { alignNodes, type AlignMode } from '../utils/align';
import { cloneSubgraph, pickSubgraph, type Clip } from '../utils/clipboard';
import { getHiddenNodeIds, setFlags } from '../utils/spoiler';
import { normalizeProject } from '../utils/normalizeProject';
import { create } from 'zustand';
import {
  reconnectEdge,
  type OnNodesChange,
  type OnEdgesChange,
  type Connection,
} from '@xyflow/react';
import type {
  AccentColor,
  AppDefaults,
  AppFlowEdge,
  AppFlowNode,
  CustomFieldDefinition,
  EdgeArrowType,
  EdgeCurveStyle,
  EdgeLabelPosition,
  EdgeLabelStyle,
  EdgeLineStyle,
  FlowBoard,
  FlowEntityKind,
  FlowEntityProfile,
  FlowEdgeData,
  FlowNodeData,
  FlowNodeKind,
  FlowProject,
  NodeBorderStyle,
  NodeCustomColors,
  NodeShape,
  ProjectDomainPreset,
  UiThemeMode,
} from '../types/flowchart';
import {
  createBlankProject,
  createSampleGameProject,
  CUSTOM_FIELD_PRESETS,
} from '../data/presets';
import { ENTITY_KIND_META, NODE_KIND_META } from '../utils/colors';
import { computeAutoLayout, resolveNodeOverlaps } from '../utils/autoLayout';
import { computeElkLayout } from '../utils/elkLayout';
import { findNodeIdsInsideLane, syncLinkedLanes } from '../utils/laneSync';
import type { TraceDepthMode } from '../utils/emphasis';

const STORAGE_KEY = 'routeweaver_projects_v1';
const ACTIVE_PROJECT_KEY = 'routeweaver_active_project_id_v1';
const UI_THEME_KEY = 'routeweaver_ui_theme_v1';
const DEFAULTS_KEY = 'routeweaver_defaults_v1';

export const DEFAULT_APP_DEFAULTS: AppDefaults = {
  edgeLabelPosition: 'center',
  edgeLabelStyle: 'mermaid',
  edgeLineStyle: 'solid',
  edgeArrowType: 'arrow',
  edgeCurveStyle: 'smoothstep',
  edgeAnimated: false,
  nodeShape: 'rounded',
  nodeBorderStyle: 'solid',
  nodeMinimized: false,
};

function loadDefaults(): AppDefaults {
  const result: AppDefaults = { ...DEFAULT_APP_DEFAULTS };
  try {
    const saved = JSON.parse(localStorage.getItem(DEFAULTS_KEY) ?? '{}');
    if (saved && typeof saved === 'object') {
      if (['center', 'source', 'target', 'auto'].includes(saved.edgeLabelPosition)) {
        result.edgeLabelPosition = saved.edgeLabelPosition as EdgeLabelPosition;
      }
      if (['mermaid', 'card'].includes(saved.edgeLabelStyle)) {
        result.edgeLabelStyle = saved.edgeLabelStyle as EdgeLabelStyle;
      }
      if (['solid', 'dashed', 'thick'].includes(saved.edgeLineStyle)) {
        result.edgeLineStyle = saved.edgeLineStyle as EdgeLineStyle;
      }
      if (['arrow', 'both', 'none'].includes(saved.edgeArrowType)) {
        result.edgeArrowType = saved.edgeArrowType as EdgeArrowType;
      }
      if (['smoothstep', 'bezier', 'straight'].includes(saved.edgeCurveStyle)) {
        result.edgeCurveStyle = saved.edgeCurveStyle as EdgeCurveStyle;
      }
      if (typeof saved.edgeAnimated === 'boolean') {
        result.edgeAnimated = saved.edgeAnimated;
      }
      if (['rounded', 'rect', 'stadium', 'subroutine', 'hexagon'].includes(saved.nodeShape)) {
        result.nodeShape = saved.nodeShape as NodeShape;
      }
      if (['solid', 'dashed', 'thick'].includes(saved.nodeBorderStyle)) {
        result.nodeBorderStyle = saved.nodeBorderStyle as NodeBorderStyle;
      }
      if (typeof saved.nodeMinimized === 'boolean') {
        result.nodeMinimized = saved.nodeMinimized;
      }
    }
  } catch { /* 初期値を使う */ }
  return result;
}

export const viewportSource: { get?: () => Viewport } = {};
const PREFS_KEY = 'routeweaver_ui_prefs_v1';
export type LeftSidebarTab = 'ルート一覧' | '名簿' | '目次' | '点検';

type UiPrefs = {
  showLeft: boolean;
  showRight: boolean;
  lod: boolean;
  sketchStyle: boolean;
  focusHighlight: boolean;
  showInspectMarkers: boolean;
  creationDockCollapsed: boolean;
  closedSections: string[];
};

function loadPrefs(): UiPrefs {
  const ui: UiPrefs = {
    showLeft: true,
    showRight: true,
    lod: true,
    sketchStyle: false,
    focusHighlight: true,
    showInspectMarkers: false,
    creationDockCollapsed: false,
    closedSections: [],
  };
  try {
    const saved = JSON.parse(localStorage.getItem(PREFS_KEY) ?? '{}');
    for (const key of [
      'showLeft',
      'showRight',
      'lod',
      'sketchStyle',
      'focusHighlight',
      'showInspectMarkers',
      'creationDockCollapsed',
    ] as const) {
      if (typeof saved?.[key] === 'boolean') ui[key] = saved[key];
    }
    if (Array.isArray(saved?.closedSections) && saved.closedSections.every((v: unknown) => typeof v === 'string'))
      ui.closedSections = saved.closedSections;
  } catch { /* 初期値を使う */ }
  return ui;
}

interface BoardSnapshot {
  boardId: string;
  nodes: AppFlowNode[];
  edges: AppFlowEdge[];
  entities?: FlowEntityProfile[];
}

type HistoryEntry = BoardSnapshot | { boardId: string; deleted: FlowBoard; index: number };

interface StoredState {
  projects: FlowProject[];
  activeProjectId: string;
  uiTheme: UiThemeMode;
}

function loadInitialState(): StoredState {
  let uiTheme: UiThemeMode = 'dark';
  try {
    const savedTheme = localStorage.getItem(UI_THEME_KEY) as UiThemeMode | null;
    if (savedTheme === 'light' || savedTheme === 'paper' || savedTheme === 'dark') {
      uiTheme = savedTheme;
    }
  } catch {
    // ignore
  }

  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const saved: unknown = JSON.parse(raw);
      const parsed = Array.isArray(saved) ? saved.map(normalizeProject).filter((p) => p !== null) : [];
      if (parsed.length > 0) {
        const savedActive = localStorage.getItem(ACTIVE_PROJECT_KEY);
        const validActive =
          parsed.find((p) => p.id === savedActive)?.id ?? parsed[0].id;
        return { projects: parsed, activeProjectId: validActive, uiTheme };
      }
    }
  } catch (e) {
    console.warn('Failed to parse saved projects:', e);
  }
  const sample = createSampleGameProject();
  return { projects: [sample], activeProjectId: sample.id, uiTheme };
}

let pending: Pick<StoredState, 'projects' | 'activeProjectId'> | null = null;
let timer: ReturnType<typeof setTimeout> | undefined;

function persistProjects(projects: FlowProject[], activeProjectId: string) {
  pending = { projects, activeProjectId };
  timer ??= setTimeout(flushSave, 400);
}

export function flushSave() {
  clearTimeout(timer);
  timer = undefined;
  if (!pending) return;
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(pending.projects));
    localStorage.setItem(ACTIVE_PROJECT_KEY, pending.activeProjectId);
    pending = null;
  } catch {
    useFlowStore.setState({ saveFailed: true });
    return;
  }
  useFlowStore.setState({ saveFailed: false });
}

if (typeof window !== 'undefined') {
  window.addEventListener('beforeunload', flushSave);
  window.addEventListener('pagehide', flushSave);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) flushSave();
  });
}

export interface FlowStoreState {
  projects: FlowProject[];
  activeProjectId: string;
  uiTheme: UiThemeMode;

  saveFailed: boolean;
  dismissSaveError: () => void;
  traceMode: TraceDepthMode;
  hoveredNodeId: string | null;
  hoveredEdgeId: string | null;
  setHoveredNodeId: (id: string | null) => void;
  setHoveredEdgeId: (id: string | null) => void;
  diffCompareBoardId: string | null;
  setDiffCompareBoardId: (boardId: string | null) => void;
  editingEdgeId: string | null;
  titleEditNodeId: string | null;
  reverseEdge: (id: string) => void;
  insertNodeOnEdge: (id: string) => void;

  // UI Selection, Easy Connect Mode & Navigation
  selectedNodeId: string | null;
  selectedEdgeId: string | null;
  selectedEntityId: string | null;
  setSelectedEntityId: (id: string | null) => void;
  saveFocus: boolean;
  toggleSaveFocus: () => void;
  loadFocus: boolean;
  toggleLoadFocus: () => void;
  connectMode: boolean;
  connectSourceNodeId: string | null;
  selectionMode: boolean;
  laneLinkTargetLaneId: string | null;
  pendingFocusNodeId: string | null;
  pendingFocusEdgeId: string | null;
  requestFocusEdge: (boardId: string, edgeId: string) => void;
  clearPendingFocusEdge: () => void;
  boardHistory: { boardId: string; viewport?: Viewport }[];
  pendingViewport: Viewport | null;
  leftSidebarTab: LeftSidebarTab;
  setLeftSidebarTab: (tab: LeftSidebarTab) => void;
  ui: UiPrefs;
  setUi: (patch: Partial<UiPrefs>) => void;
  defaults: AppDefaults;
  updateDefaults: (patch: Partial<AppDefaults>) => void;
  resetDefaults: () => void;
  applyDefaultsToActiveBoard: (scope: 'edges' | 'nodes' | 'all') => void;
  showHelp: boolean;
  toasts: { id: string; message: string }[];
  notify: (message: string) => void;
  dismissToast: (id: string) => void;
  clipboard: Clip | null;
  copyNodes: (ids: string[]) => void;
  pasteClipboard: (center: { x: number; y: number }) => void;
  alignSelected: (ids: string[], mode: AlignMode) => void;
  wrapInLane: (ids: string[]) => void;

  // Undo / Redo Stacks
  past: HistoryEntry[];
  future: HistoryEntry[];

  // Search & Filter
  searchQuery: string;
  filterRouteTag: string;
  filterLocation: string;
  filterKind: FlowNodeKind | '';
  filterEdgeLineStyle: EdgeLineStyle | '';

  // Getters
  getActiveProject: () => FlowProject;
  getActiveBoard: () => FlowBoard;
  getEntityById: (entityId?: string) => FlowEntityProfile | undefined;

  // Theme
  setUiTheme: (theme: UiThemeMode) => void;

  // Project actions
  switchProject: (projectId: string) => void;
  createProject: (name: string, preset: ProjectDomainPreset) => void;
  resetSampleProject: () => void;
  deleteProject: (projectId: string) => void;
  updateProjectMeta: (
    patch: Partial<
      Pick<
        FlowProject,
        | 'name'
        | 'subtitle'
        | 'timeAxisLabel'
        | 'phaseAxisLabel'
        | 'locationAxisLabel'
      >
    >
  ) => void;
  importProjectJson: (project: FlowProject) => void;

  // Custom fields actions
  addCustomField: (field: Omit<CustomFieldDefinition, 'id'>) => void;
  updateCustomField: (id: string, patch: Partial<CustomFieldDefinition>) => void;
  removeCustomField: (id: string, patch?: never) => void;
  applyPresetCustomFields: (preset: ProjectDomainPreset) => void;

  // Entity Registry (プロジェクト共通キャラクター・場所・用語マスター)
  createEntity: (
    kind: FlowEntityKind,
    overrides?: Partial<FlowEntityProfile>
  ) => FlowEntityProfile;
  updateEntity: (entityId: string, patch: Partial<FlowEntityProfile>) => void;
  deleteEntity: (entityId: string) => void;
  toggleEntityOnNodes: (
    nodeIds: string | string[],
    entityId: string,
    forceAttach?: boolean
  ) => void;
  dropEntityOnCanvas: (
    entityId: string,
    position: { x: number; y: number },
    targetNodeId?: string
  ) => void;

  // Board actions
  setActiveBoard: (boardId: string, focusNodeId?: string, recordHistory?: boolean) => void;
  goBackBoard: () => void;
  clearPendingFocus: () => void;
  addBoard: (params: {
    name: string;
    category: string;
    episodeOrScope?: string;
    color?: AccentColor;
  }) => string;
  duplicateBoard: (boardId: string) => string;
  updateBoardMeta: (
    boardId: string,
    patch: Partial<
      Pick<
        FlowBoard,
        | 'name'
        | 'category'
        | 'episodeOrScope'
        | 'defaultLocation'
        | 'defaultTimeRange'
        | 'color'
        | 'description'
      >
    >
  ) => void;
  deleteBoard: (boardId: string) => void;
  moveBoardOrder: (boardId: string, direction: 'up' | 'down') => void;

  // Selection, Connect Mode, Lane Link Mode & Filter
  syncSelection: () => void;
  setSelectedNodeId: (id: string | null) => void;
  setSelectedEdgeId: (id: string | null) => void;
  setSelectionMode: (enabled: boolean) => void;
  selectAllVisible: () => void;
  clearAllSelection: () => void;
  setSelection: (nodeIds: string[], edgeIds?: string[]) => void;
  syncBoxSelectionEdges: () => void;
  setConnectMode: (enabled: boolean) => void;
  startConnectFromNode: (nodeId: string) => void;
  handleConnectClickOnNode: (targetNodeId: string) => void;
  connectNodesDirect: (
    sourceId: string,
    targetId: string,
    label?: string,
    extraData?: Partial<FlowEdgeData>
  ) => string | null;
  disconnectBetweenNodes: (nodeA: string, nodeB: string) => void;
  disconnectAllNodeEdges: (nodeId: string) => void;

  // Lane-Node Linking & Collapse
  startLaneLinkMode: (laneId: string | null) => void;
  toggleNodeInLane: (laneId: string, nodeId: string) => void;
  linkNodesToLane: (laneId: string, nodeIds: string[], mode: 'add' | 'remove') => void;
  setLaneLinkedNodes: (laneId: string, nodeIds: string[]) => void;
  linkNodesInsideLane: (laneId: string) => void;
  autoLinkLaneByAttributes: (laneId: string) => number;
  fitLaneToLinkedNodes: (laneId: string) => void;
  setLaneAutoFit: (laneId: string, enabled: boolean) => void;
  toggleLaneCollapsed: (laneId: string) => void;

  setSearchQuery: (q: string) => void;
  setFilterRouteTag: (tag: string) => void;
  setFilterLocation: (loc: string) => void;
  setFilterKind: (kind: FlowNodeKind | '') => void;
  setFilterEdgeLineStyle: (st: EdgeLineStyle | '') => void;

  // History
  pushSnapshot: (coalesceKey?: string) => void;
  undo: () => void;
  redo: () => void;

  // Canvas Node & Edge actions
  onNodesChange: OnNodesChange<AppFlowNode>;
  onEdgesChange: OnEdgesChange<AppFlowEdge>;
  onConnect: (connection: Connection) => void;
  onReconnect: (oldEdge: AppFlowEdge, newConnection: Connection) => void;

  addNode: (
    kind: FlowNodeKind,
    position?: { x: number; y: number },
    overrides?: Partial<FlowNodeData>
  ) => string;
  addConnectedChild: (
    parentNodeId: string,
    direction: 'down' | 'right',
    kind?: FlowNodeKind,
    edgeLabel?: string
  ) => void;
  createConnectedNodeAt: (params: {
    fromNodeId: string;
    kind: Exclude<FlowNodeKind, 'lane'>;
    position: { x: number; y: number };
    reverseDirection?: boolean;
    edgeLabel?: string;
  }) => string | null;
  addSiblingNode: (nodeId: string) => void;
  addBranchPair: (parentNodeId: string, direction: 'down' | 'right') => void;
  addBranches: (parentNodeId: string, direction: 'down' | 'right', count: number) => void;
  addSwimlaneBatch: (params: {
    titles: string[];
    orientation: 'horizontal' | 'vertical';
    color: AccentColor;
    subtitlePrefix?: string;
  }) => void;
  duplicateNode: (nodeId: string | string[]) => void;
  updateNodeData: (nodeId: string | string[], patch: Partial<FlowNodeData>) => void;
  updateNodeCustomColors: (nodeId: string | string[], patch: Partial<NodeCustomColors> | null) => void;
  applySpoilerChange: (change: (nodes: AppFlowNode[], edges: AppFlowEdge[]) => AppFlowNode[]) => void;
  setSpoiler: (nodeIds: string[], patch: { branchCollapsed?: boolean; spoilerMasked?: boolean }) => void;
  toggleNodeMinimized: (nodeId: string) => void;
  setAllNodesMinimized: (minimized: boolean) => void;
  updateLaneDimensions: (nodeId: string, width: number, height: number) => void;
  deleteNode: (nodeId: string | string[]) => void;
  updateEdgeProps: (
    edgeId: string | string[],
    patch: {
      label?: string;
      animated?: boolean;
      dashed?: boolean;
      color?: AccentColor | null;
      customColor?: string | null;
      lineStyle?: EdgeLineStyle | null;
      arrowType?: EdgeArrowType | null;
      curveStyle?: EdgeCurveStyle | null;
      labelPosition?: EdgeLabelPosition | null;
      labelOffsetX?: number;
      labelOffsetY?: number;
      labelStyle?: EdgeLabelStyle | null;
    }
  ) => void;
  deleteEdge: (edgeId: string | string[]) => void;
  autoLayoutActiveBoard: (direction: 'TB' | 'LR') => void;
  elkLayoutActiveBoard: (direction: 'TB' | 'LR') => Promise<void>;
  resolveOverlapsActiveBoard: () => void;
  importMermaidToActiveBoard: (params: {
    nodes: AppFlowNode[];
    edges: AppFlowEdge[];
    mode: 'append' | 'replace';
    direction: 'TB' | 'LR';
  }) => void;
  importJsonCanvasToActiveBoard: (params: {
    nodes: AppFlowNode[];
    edges: AppFlowEdge[];
    mode: 'append' | 'replace';
  }) => void;
  importBatchDataToActiveBoard: (params: {
    nodes: AppFlowNode[];
    edges: AppFlowEdge[];
    newEntities?: FlowEntityProfile[];
    mode: 'append' | 'replace';
    layout: 'TB' | 'LR' | 'ELK_TB' | 'none';
  }) => void;
}

const initial = loadInitialState();

export const useFlowStore = create<FlowStoreState>((set, get) => {
  let lastKey: string | undefined;
  let lastTime = 0;

  const updateActiveProject = (updater: (proj: FlowProject) => FlowProject) => {
    set((state) => {
      const nextProjects = state.projects.map((p) =>
        p.id === state.activeProjectId
          ? { ...updater(p), updatedAt: new Date().toISOString() }
          : p
      );
      persistProjects(nextProjects, state.activeProjectId);
      return { projects: nextProjects };
    });
  };

  const updateActiveBoard = (updater: (board: FlowBoard) => FlowBoard) => {
    updateActiveProject((proj) => ({
      ...proj,
      boards: proj.boards.map((b) =>
        b.id === proj.activeBoardId
          ? { ...updater(b), updatedAt: new Date().toISOString() }
          : b
      ),
    }));
  };

  const clearSelection = {
    selectedNodeId: null,
    selectedEdgeId: null,
    selectedEntityId: null,
    editingEdgeId: null,
    titleEditNodeId: null,
  };
  const clearModes = {
    ...clearSelection,
    connectMode: false,
    connectSourceNodeId: null,
    selectionMode: false,
    laneLinkTargetLaneId: null,
    pendingFocusNodeId: null,
    pendingFocusEdgeId: null,
    pendingViewport: null,
    hoveredNodeId: null,
    hoveredEdgeId: null,
    diffCompareBoardId: null,
  };

  const removeBoard = (id: string) => {
    updateActiveProject((p) => {
      const boards = p.boards.filter((b) => b.id !== id);
      return { ...p, boards, activeBoardId: p.activeBoardId === id ? boards[0].id : p.activeBoardId };
    });
    set((state) => ({ ...clearModes, boardHistory: state.boardHistory.filter((b) => b.boardId !== id) }));
  };

  const snapshot = ({ id, nodes, edges }: FlowBoard): BoardSnapshot => ({
    boardId: id,
    nodes: JSON.parse(JSON.stringify(nodes)),
    edges: JSON.parse(JSON.stringify(edges)),
    entities: JSON.parse(JSON.stringify(get().getActiveProject().entities ?? [])),
  });

  const applyHistory = (redo: boolean) => {
    lastKey = undefined;
    const { past, future } = get();
    const board = get().getActiveBoard();
    const stack = redo ? future : [...past].reverse();
    const entry = stack.find((e) => 'deleted' in e || e.boardId === board.id);
    if (!entry) return;
    let inverse: HistoryEntry;
    if ('deleted' in entry) {
      inverse = entry;
      if (redo) {
        removeBoard(entry.boardId);
      } else {
        updateActiveProject((p) => {
          const boards = [...p.boards];
          boards.splice(entry.index, 0, {
            ...entry.deleted,
            nodes: entry.deleted.nodes.map((n) => ({ ...n, selected: false })),
            edges: entry.deleted.edges.map((e) => ({ ...e, selected: false })),
          });
          return { ...p, boards, activeBoardId: entry.boardId };
        });
        set(clearModes);
      }
    } else {
      inverse = snapshot(board);
      updateActiveProject((p) => ({
        ...p,
        ...(entry.entities !== undefined ? { entities: entry.entities } : {}),
        boards: p.boards.map((b) =>
          b.id === p.activeBoardId
            ? { ...b, nodes: entry.nodes, edges: entry.edges, updatedAt: new Date().toISOString() }
            : b
        ),
      }));
    }
    set({
      ...clearSelection,
      past: redo ? [...past.slice(-99), inverse] : past.filter((e) => e !== entry),
      future: redo ? future.filter((e) => e !== entry) : [inverse, ...future],
    });
  };

  return {
    saveFailed: false,
    dismissSaveError: () => set({ saveFailed: false }),
    ui: loadPrefs(),
    setUi: patch => {
      const ui = { ...get().ui, ...patch };
      set({ ui });
      try { localStorage.setItem(PREFS_KEY, JSON.stringify(ui)); } catch { /* 保存できなくても表示には反映 */ }
    },
    defaults: loadDefaults(),
    updateDefaults: (patch) => {
      const next = { ...get().defaults, ...patch };
      set({ defaults: next });
      try { localStorage.setItem(DEFAULTS_KEY, JSON.stringify(next)); } catch { /* 保存できなくても表示には反映 */ }
    },
    resetDefaults: () => {
      const next = { ...DEFAULT_APP_DEFAULTS };
      set({ defaults: next });
      try { localStorage.setItem(DEFAULTS_KEY, JSON.stringify(next)); } catch { /* ignore */ }
      get().notify('デフォルト設定を初期値に戻しました');
    },
    applyDefaultsToActiveBoard: (scope) => {
      const board = get().getActiveBoard();
      if ((scope === 'edges' && board.edges.length === 0) ||
          (scope === 'nodes' && !board.nodes.some((n) => n.data.kind !== 'lane'))) {
        return;
      }
      get().pushSnapshot();
      const { edgeAnimated } = get().defaults;
      updateActiveBoard((b) => ({
        ...b,
        nodes:
          scope === 'edges'
            ? b.nodes
            : b.nodes.map((n) => {
                if (n.data.kind === 'lane') return n;
                const nextData = { ...n.data };
                delete nextData.shape;
                delete nextData.borderStyle;
                return { ...n, data: nextData };
              }),
        edges:
          scope === 'nodes'
            ? b.edges
            : b.edges.map((e) => {
                const nextData = { ...(e.data ?? {}) };
                delete nextData.labelPosition;
                delete nextData.labelStyle;
                delete nextData.lineStyle;
                delete nextData.dashed;
                delete nextData.arrowType;
                delete nextData.curveStyle;
                delete nextData.labelOffsetX;
                delete nextData.labelOffsetY;
                const nextStyle = e.style ? { ...e.style } : undefined;
                if (nextStyle) delete nextStyle.strokeDasharray;
                return {
                  ...e,
                  animated: edgeAnimated,
                  data: nextData,
                  ...(nextStyle ? { style: nextStyle } : {}),
                };
              }),
      }));
      const msg =
        scope === 'edges'
          ? '現在のボードの全矢印をデフォルト設定に揃えました'
          : scope === 'nodes'
          ? '現在のボードの全カードをデフォルト設定に揃えました'
          : '現在のボードの矢印とカードをデフォルト設定に揃えました';
      get().notify(msg);
    },
    showHelp: false,
    toasts: [],
    notify: message => {
      const id = crypto.randomUUID();
      set(s => ({ toasts: [...s.toasts, { id, message }] }));
      setTimeout(() => get().dismissToast(id), 3500);
    },
    dismissToast: id => set(s => ({ toasts: s.toasts.filter(t => t.id !== id) })),
    clipboard: null,
    copyNodes: ids => {
      const clipboard = pickSubgraph(get().getActiveBoard(), ids);
      if (!clipboard.nodes.length) return;
      set({ clipboard });
      get().notify(clipboard.nodes.length + '件をコピーしました');
    },
    pasteClipboard: center => {
      const { clipboard } = get();
      if (!clipboard) return;
      const { nodes, edges } = cloneSubgraph(clipboard, center, get().getActiveBoard().nodes);
      for (const n of nodes) n.selected = true;
      for (const e of edges) e.selected = false;
      get().pushSnapshot();
      updateActiveBoard(b => ({
        ...b,
        nodes: syncLinkedLanes([
          ...nodes.filter(n => n.data.kind === 'lane'),
          ...b.nodes.map(n => n.selected ? { ...n, selected: false } : n),
          ...nodes.filter(n => n.data.kind !== 'lane'),
        ]),
        edges: [...b.edges.map(e => e.selected ? { ...e, selected: false } : e), ...edges],
      }));
      set({ ...clearSelection, selectedNodeId: nodes.length === 1 ? nodes[0].id : null });
      get().notify(nodes.length + '件を貼り付けました');
    },
    alignSelected: (ids, mode) => {
      const board = get().getActiveBoard();
      const nodes = alignNodes(board.nodes, ids, mode);
      if (nodes === board.nodes) return;
      get().pushSnapshot();
      updateActiveBoard(b => ({ ...b, nodes: syncLinkedLanes(nodes) }));
      get().notify('カードを整列しました');
    },
    wrapInLane: ids => {
      const board = get().getActiveBoard();
      const cards = board.nodes.filter(n => n.data.kind !== 'lane' && ids.includes(n.id));
      if (!cards.length) return;
      const lane: AppFlowNode = {
        id: 'node_' + crypto.randomUUID(), type: 'laneNode', zIndex: -10, selected: true,
        position: { x: 0, y: 0 },
        data: { kind: 'lane', title: '新規レーン（時間・ルート枠）', color: NODE_KIND_META.lane.defaultColor,
          location: '', timeLabel: '', seasonOrPhase: '', routeTag: '', summary: '', customValues: {},
          laneLinkedNodeIds: cards.map(n => n.id), laneAutoFit: true },
      };
      get().pushSnapshot();
      updateActiveBoard(b => ({ ...b,
        nodes: syncLinkedLanes([lane, ...b.nodes.map(n => n.selected ? { ...n, selected: false } : n)]),
        edges: b.edges.map(e => e.selected ? { ...e, selected: false } : e),
      }));
      set({ ...clearSelection, selectedNodeId: lane.id });
      get().notify('選択したカードを枠で囲みました');
    },
    traceMode: 'direct',
    hoveredNodeId: null,
    hoveredEdgeId: null,
    setHoveredNodeId: (id) => set({ hoveredNodeId: id }),
    setHoveredEdgeId: (id) => set({ hoveredEdgeId: id }),
    diffCompareBoardId: null,
    setDiffCompareBoardId: (boardId) => set({ diffCompareBoardId: boardId }),
    editingEdgeId: null,
    titleEditNodeId: null,
    projects: initial.projects,
    activeProjectId: initial.activeProjectId,
    uiTheme: initial.uiTheme,
    selectedNodeId: null,
    selectedEdgeId: null,
    selectedEntityId: null,
    setSelectedEntityId: (id) =>
      set((s) => ({
        selectedEntityId: id,
        ...(id ? { selectedNodeId: null, selectedEdgeId: null } : {}),
        ...(id && !s.ui.showRight ? { ui: { ...s.ui, showRight: true } } : {}),
      })),
    saveFocus: false,
    toggleSaveFocus: () => set((s) => ({ saveFocus: !s.saveFocus })),
    loadFocus: false,
    toggleLoadFocus: () => set((s) => ({ loadFocus: !s.loadFocus })),
    connectMode: false,
    connectSourceNodeId: null,
    selectionMode: false,
    laneLinkTargetLaneId: null,
    pendingFocusNodeId: null,
    pendingFocusEdgeId: null,
    requestFocusEdge: (boardId, edgeId) => {
      const proj = get().getActiveProject();
      if (!proj.boards.some((b) => b.id === boardId)) return;
      if (proj.activeBoardId !== boardId) {
        get().setActiveBoard(boardId, undefined, true);
      }
      set({
        selectedEdgeId: edgeId,
        selectedNodeId: null,
        selectedEntityId: null,
        pendingFocusEdgeId: edgeId,
      });
    },
    clearPendingFocusEdge: () => set({ pendingFocusEdgeId: null }),
    pendingViewport: null,
    leftSidebarTab: 'ルート一覧',
    setLeftSidebarTab: (tab) => set({ leftSidebarTab: tab }),
    boardHistory: [],
    past: [],
    future: [],
    searchQuery: '',
    filterRouteTag: '',
    filterLocation: '',
    filterKind: '',
    filterEdgeLineStyle: '',

    getActiveProject: () => {
      const state = get();
      return (
        state.projects.find((p) => p.id === state.activeProjectId) ??
        state.projects[0]
      );
    },

    getActiveBoard: () => {
      const proj = get().getActiveProject();
      return (
        proj.boards.find((b) => b.id === proj.activeBoardId) ?? proj.boards[0]
      );
    },

    getEntityById: (entityId) => {
      if (!entityId) return undefined;
      return (get().getActiveProject().entities ?? []).find((e) => e.id === entityId);
    },

    setUiTheme: (theme) => {
      try {
        localStorage.setItem(UI_THEME_KEY, theme);
      } catch {
        // ignore
      }
      set({ uiTheme: theme });
    },

    switchProject: (projectId) => {
      set((state) => {
        if (!state.projects.some((p) => p.id === projectId)) return state;
        persistProjects(state.projects, projectId);
        return {
          activeProjectId: projectId,
          ...clearModes,
          boardHistory: [],
          past: [],
          future: [],
          searchQuery: '',
          filterRouteTag: '',
          filterLocation: '',
          filterKind: '',
          filterEdgeLineStyle: '',
        };
      });
    },

    createProject: (name, preset) => {
      const newProj = createBlankProject(name, preset);
      set((state) => {
        const next = [...state.projects, newProj];
        persistProjects(next, newProj.id);
        return {
          projects: next,
          activeProjectId: newProj.id,
          ...clearModes,
          boardHistory: [],
          past: [],
          future: [],
          searchQuery: '',
          filterRouteTag: '',
          filterLocation: '',
          filterKind: '',
          filterEdgeLineStyle: '',
        };
      });
    },

    resetSampleProject: () => {
      const sample = createSampleGameProject();
      sample.id = `proj_sample_${Date.now()}`;
      set((state) => {
        const next = [...state.projects, sample];
        persistProjects(next, sample.id);
        return {
          projects: next,
          activeProjectId: sample.id,
          ...clearModes,
          boardHistory: [],
          past: [],
          future: [],
          searchQuery: '',
          filterRouteTag: '',
          filterLocation: '',
          filterKind: '',
          filterEdgeLineStyle: '',
        };
      });
    },

    deleteProject: (projectId) => {
      set((state) => {
        if (state.projects.length <= 1) return state;
        const next = state.projects.filter((p) => p.id !== projectId);
        const nextActive =
          state.activeProjectId === projectId ? next[0].id : state.activeProjectId;
        persistProjects(next, nextActive);
        return {
          projects: next,
          activeProjectId: nextActive,
          ...clearModes,
          boardHistory: [],
          past: [],
          future: [],
          searchQuery: '',
          filterRouteTag: '',
          filterLocation: '',
          filterKind: '',
          filterEdgeLineStyle: '',
        };
      });
    },

    updateProjectMeta: (patch) => {
      updateActiveProject((proj) => ({ ...proj, ...patch }));
    },

    importProjectJson: (project) => {
      const imported: FlowProject = {
        ...project,
        schemaVersion: 1,
        moduleType: 'flowchart',
        id: `proj_import_${Date.now()}`,
        updatedAt: new Date().toISOString(),
      };
      set((state) => {
        const next = [...state.projects, imported];
        persistProjects(next, imported.id);
        return {
          projects: next,
          activeProjectId: imported.id,
          ...clearModes,
          boardHistory: [],
          past: [],
          future: [],
          searchQuery: '',
          filterRouteTag: '',
          filterLocation: '',
          filterKind: '',
          filterEdgeLineStyle: '',
        };
      });
    },

    addCustomField: (field) => {
      const newField: CustomFieldDefinition = {
        ...field,
        id: `cf_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      };
      updateActiveProject((proj) => ({
        ...proj,
        customFields: [...proj.customFields, newField],
      }));
    },

    updateCustomField: (id, patch) => {
      updateActiveProject((proj) => ({
        ...proj,
        customFields: proj.customFields.map((f) =>
          f.id === id ? { ...f, ...patch } : f
        ),
      }));
    },

    removeCustomField: (id) => {
      updateActiveProject((proj) => ({
        ...proj,
        customFields: proj.customFields.filter((f) => f.id !== id),
      }));
    },

    applyPresetCustomFields: (preset) => {
      const meta = CUSTOM_FIELD_PRESETS[preset];
      updateActiveProject((proj) => {
        const existingNames = new Set(proj.customFields.map((f) => f.name));
        const additions = meta.fields
          .filter((f) => !existingNames.has(f.name))
          .map((f) => ({
            ...f,
            id: `cf_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          }));
        return {
          ...proj,
          preset,
          timeAxisLabel: meta.timeAxisLabel,
          phaseAxisLabel: meta.phaseAxisLabel,
          locationAxisLabel: meta.locationAxisLabel,
          customFields: [...proj.customFields, ...additions],
        };
      });
    },

    createEntity: (kind, overrides = {}) => {
      get().pushSnapshot();
      const meta = ENTITY_KIND_META[kind];
      const now = new Date().toISOString();
      const entity: FlowEntityProfile = {
        id: `ent_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        kind,
        name: overrides.name ?? `新規${meta.shortLabel}`,
        ruby: overrides.ruby ?? '',
        avatarDataUrl: overrides.avatarDataUrl,
        avatarEmoji: overrides.avatarEmoji ?? meta.defaultEmoji,
        role: overrides.role ?? '',
        affiliation: overrides.affiliation ?? '',
        tagline: overrides.tagline ?? '',
        bio: overrides.bio ?? '',
        tags: overrides.tags ?? [],
        color: overrides.color ?? meta.defaultColor,
        customValues: overrides.customValues ?? {},
        externalRefs: overrides.externalRefs ?? [],
        updatedAt: now,
      };
      updateActiveProject((proj) => ({
        ...proj,
        entities: [...(proj.entities ?? []), entity],
      }));
      return entity;
    },

    updateEntity: (entityId, patch) => {
      const keys = Object.keys(patch).sort().join(',');
      get().pushSnapshot(`entity:${entityId}:${keys}`);
      const now = new Date().toISOString();
      updateActiveProject((proj) => ({
        ...proj,
        entities: (proj.entities ?? []).map((e) =>
          e.id === entityId ? { ...e, ...patch, updatedAt: now } : e
        ),
      }));
    },

    deleteEntity: (entityId) => {
      get().pushSnapshot();
      updateActiveProject((proj) => ({
        ...proj,
        entities: (proj.entities ?? []).filter((e) => e.id !== entityId),
        boards: proj.boards.map((b) => ({
          ...b,
          nodes: b.nodes.map((n) =>
            n.data.entityIds?.includes(entityId)
              ? {
                  ...n,
                  data: {
                    ...n.data,
                    entityIds: n.data.entityIds.filter((id) => id !== entityId),
                  },
                }
              : n
          ),
        })),
      }));
      set((s) => (s.selectedEntityId === entityId ? { selectedEntityId: null } : {}));
    },

    toggleEntityOnNodes: (nodeIds, entityId, forceAttach) => {
      const ids = new Set(Array.isArray(nodeIds) ? nodeIds : [nodeIds]);
      if (ids.size === 0) return;
      get().pushSnapshot();
      updateActiveBoard((b) => {
        const updated = b.nodes.map((n) => {
          if (!ids.has(n.id) || n.data.kind === 'lane') return n;
          const prev = n.data.entityIds ?? [];
          const has = prev.includes(entityId);
          const shouldHave = forceAttach !== undefined ? forceAttach : !has;
          if (shouldHave === has) return n;
          const nextIds = shouldHave
            ? [...prev, entityId]
            : prev.filter((id) => id !== entityId);
          return {
            ...n,
            data: {
              ...n.data,
              entityIds: nextIds,
            },
          };
        });
        return { ...b, nodes: syncLinkedLanes(updated) };
      });
    },

    dropEntityOnCanvas: (entityId, position, targetNodeId) => {
      const ent = get().getEntityById(entityId);
      if (!ent) return;
      if (targetNodeId) {
        const board = get().getActiveBoard();
        const target = board.nodes.find((n) => n.id === targetNodeId && n.data.kind !== 'lane');
        if (target) {
          get().pushSnapshot();
          updateActiveBoard((b) => ({
            ...b,
            nodes: syncLinkedLanes(
              b.nodes.map((n) => {
                if (n.id !== targetNodeId) return n;
                const prev = n.data.entityIds ?? [];
                const nextIds = prev.includes(entityId) ? prev : [...prev, entityId];
                const nextLoc =
                  ent.kind === 'place' && !n.data.location.trim()
                    ? ent.name
                    : n.data.location;
                return {
                  ...n,
                  data: { ...n.data, entityIds: nextIds, location: nextLoc },
                };
              })
            ),
          }));
          get().notify(`「${ent.name}」をシーンに紐づけました`);
          return;
        }
      }
      const nodeKind: FlowNodeKind = ent.kind === 'note' ? 'note' : 'scene';
      const newNodeId = get().addNode(nodeKind, position, {
        title: ent.kind === 'place' ? `${ent.name}のイベント` : `${ent.name}のシーン`,
        summary: ent.tagline || ent.bio || '',
        location: ent.kind === 'place' ? ent.name : '',
        color: ent.color,
        entityIds: [ent.id],
      });
      set({ selectedNodeId: newNodeId, selectedEntityId: null });
      get().notify(`「${ent.name}」のカードを作成しました`);
    },

    setActiveBoard: (boardId, focusNodeId, recordHistory = true) => {
      const proj = get().getActiveProject();
      if (!proj.boards.some((b) => b.id === boardId)) return;
      const prevBoardId = proj.activeBoardId;

      updateActiveProject((p) => ({ ...p, activeBoardId: boardId }));
      set((state) => ({
        selectedNodeId: focusNodeId ?? null,
        selectedEdgeId: null,
        selectedEntityId: null,
        connectMode: false,
        connectSourceNodeId: null,
        laneLinkTargetLaneId: null,
        pendingViewport: null,
        pendingFocusNodeId: focusNodeId ?? null,
        pendingFocusEdgeId: null,
        hoveredNodeId: null,
        hoveredEdgeId: null,
        boardHistory:
          recordHistory && prevBoardId !== boardId
            ? [...state.boardHistory.slice(-15), { boardId: prevBoardId, viewport: viewportSource.get?.() }]
            : state.boardHistory,
        editingEdgeId: null,
        titleEditNodeId: null,
      }));
    },

    goBackBoard: () => {
      const { boardHistory } = get();
      if (boardHistory.length === 0) return;
      const previous = boardHistory[boardHistory.length - 1];
      set({ boardHistory: boardHistory.slice(0, -1) });
      get().setActiveBoard(previous.boardId, undefined, false);
      set({ pendingViewport: previous.viewport ?? null });
    },

    clearPendingFocus: () => set({ pendingFocusNodeId: null }),

    addBoard: ({ name, category, episodeOrScope = '', color = 'indigo' }) => {
      const id = `board_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`;
      const now = new Date().toISOString();
      const firstNodeId = `node_${Date.now()}`;
      const newBoard: FlowBoard = {
        id,
        name: name.trim() || '新規ルート / フロー',
        category: category.trim() || '個別ルート',
        episodeOrScope,
        defaultLocation: '',
        defaultTimeRange: '',
        color,
        description: '',
        updatedAt: now,
        nodes: [
          {
            id: firstNodeId,
            type: 'flowCard',
            position: { x: 140, y: 120 },
            data: {
              kind: 'start',
              title: `${name.trim() || '新規ルート'} 開始`,
              summary: '',
              location: '',
              timeLabel: 'Turn 1',
              seasonOrPhase: episodeOrScope,
              routeTag: name.trim(),
              color,
              customValues: {},
            },
          },
        ],
        edges: [],
      };
      updateActiveProject((proj) => ({
        ...proj,
        boards: [...proj.boards, newBoard],
        activeBoardId: id,
      }));
      set({
        selectedNodeId: firstNodeId,
        selectedEdgeId: null,
        connectSourceNodeId: null,
        laneLinkTargetLaneId: null,
        editingEdgeId: null,
        titleEditNodeId: null,
      });
      return id;
    },

    duplicateBoard: (boardId) => {
      const proj = get().getActiveProject();
      const target = proj.boards.find((b) => b.id === boardId);
      if (!target) return boardId;

      const newId = `board_${Date.now()}`;
      const idMap = new Map<string, string>();
      target.nodes.forEach((n, idx) => {
        idMap.set(n.id, `node_${Date.now()}_${idx}`);
      });

      const clonedNodes: AppFlowNode[] = target.nodes.map((n) => ({
        ...n,
        id: idMap.get(n.id)!,
        selected: false,
        data: {
          ...n.data,
          customValues: { ...n.data.customValues },
          ...(n.data.laneLinkedNodeIds
            ? {
                laneLinkedNodeIds: n.data.laneLinkedNodeIds
                  .map((oldId) => idMap.get(oldId))
                  .filter((mapped): mapped is string => Boolean(mapped)),
              }
            : {}),
        },
      }));

      const clonedEdges: AppFlowEdge[] = target.edges.map((e, idx) => ({
        ...e,
        id: `edge_${Date.now()}_${idx}`,
        source: idMap.get(e.source) ?? e.source,
        target: idMap.get(e.target) ?? e.target,
        selected: false,
      }));

      const copy: FlowBoard = {
        ...target,
        id: newId,
        name: `${target.name}（複製）`,
        nodes: clonedNodes,
        edges: clonedEdges,
        updatedAt: new Date().toISOString(),
      };

      updateActiveProject((p) => ({
        ...p,
        boards: [...p.boards, copy],
        activeBoardId: newId,
      }));
      set(clearModes);
      return newId;
    },

    updateBoardMeta: (boardId, patch) => {
      updateActiveProject((proj) => ({
        ...proj,
        boards: proj.boards.map((b) =>
          b.id === boardId
            ? { ...b, ...patch, updatedAt: new Date().toISOString() }
            : b
        ),
      }));
    },

    deleteBoard: (boardId) => {
      const proj = get().getActiveProject();
      if (proj.boards.length <= 1) return;
      const index = proj.boards.findIndex(b => b.id === boardId);
      if (index < 0) return;
      lastKey = undefined;
      removeBoard(boardId);
      set(state => ({
        past: [...state.past.slice(-99), { boardId, deleted: proj.boards[index], index }],
        future: [],
      }));
    },

    moveBoardOrder: (boardId, direction) => {
      updateActiveProject((proj) => {
        const idx = proj.boards.findIndex((b) => b.id === boardId);
        if (idx === -1) return proj;
        const swapIdx = direction === 'up' ? idx - 1 : idx + 1;
        if (swapIdx < 0 || swapIdx >= proj.boards.length) return proj;
        const nextBoards = [...proj.boards];
        [nextBoards[idx], nextBoards[swapIdx]] = [
          nextBoards[swapIdx],
          nextBoards[idx],
        ];
        return { ...proj, boards: nextBoards };
      });
    },

    syncSelection: () => {
      const board = get().getActiveBoard();
      const hidden = getHiddenNodeIds(board.nodes, board.edges);
      if (hidden.size) {
        const hiddenEdges = new Set(board.edges.filter(e => hidden.has(e.source) || hidden.has(e.target)).map(e => e.id));
        const { selectedNodeId, selectedEdgeId, connectSourceNodeId } = get();
        if (selectedNodeId !== null && hidden.has(selectedNodeId)) set({ selectedNodeId: null });
        if (selectedEdgeId !== null && hiddenEdges.has(selectedEdgeId)) set({ selectedEdgeId: null });
        if (connectSourceNodeId !== null && hidden.has(connectSourceNodeId)) set({ connectSourceNodeId: null });
        if (board.nodes.some(n => n.selected && hidden.has(n.id)) ||
            board.edges.some(e => e.selected && hiddenEdges.has(e.id))) {
          updateActiveBoard(b => ({
            ...b,
            nodes: b.nodes.map(n => n.selected && hidden.has(n.id) ? { ...n, selected: false } : n),
            edges: b.edges.map(e => e.selected && hiddenEdges.has(e.id) ? { ...e, selected: false } : e),
          }));
        }
      }
      const { selectedNodeId, selectedEdgeId } = get();
      const item = selectedNodeId !== null
        ? board.nodes.find((node) => node.id === selectedNodeId)
        : board.edges.find((edge) => edge.id === selectedEdgeId);
      if (!item || item.selected) return;
      updateActiveBoard((b) => ({
        ...b,
        nodes: b.nodes.map((n) => ({ ...n, selected: n.id === selectedNodeId })),
        edges: b.edges.map((e) => ({ ...e, selected: e.id === selectedEdgeId })),
      }));
    },

    setSelectedNodeId: (id) =>
      set({
        selectedNodeId: id,
        selectedEdgeId: id ? null : get().selectedEdgeId,
        ...(id ? { selectedEntityId: null } : {}),
      }),
    setSelectedEdgeId: (id) =>
      set({
        selectedEdgeId: id,
        selectedNodeId: id ? null : get().selectedNodeId,
        ...(id ? { selectedEntityId: null } : {}),
      }),

    setSelectionMode: (enabled) =>
      set({
        selectionMode: enabled,
        ...(enabled
          ? { connectMode: false, connectSourceNodeId: null, laneLinkTargetLaneId: null }
          : {}),
      }),

    selectAllVisible: () => {
      const board = get().getActiveBoard();
      const hidden = getHiddenNodeIds(board.nodes, board.edges);
      const visibleIds = new Set(
        board.nodes.filter((n) => !n.hidden && !hidden.has(n.id)).map((n) => n.id)
      );
      if (visibleIds.size === 0) return;
      updateActiveBoard((b) => ({
        ...b,
        nodes: b.nodes.map((n) => ({ ...n, selected: visibleIds.has(n.id) })),
        edges: b.edges.map((e) => ({ ...e, selected: false })),
      }));
      set({
        selectedNodeId: visibleIds.size === 1 ? [...visibleIds][0] : null,
        selectedEdgeId: null,
      });
    },

    clearAllSelection: () => {
      updateActiveBoard((b) => ({
        ...b,
        nodes: b.nodes.map((n) => (n.selected ? { ...n, selected: false } : n)),
        edges: b.edges.map((e) => (e.selected ? { ...e, selected: false } : e)),
      }));
      set({ selectedNodeId: null, selectedEdgeId: null });
    },

    setSelection: (nodeIds, edgeIds = []) => {
      const nodeSet = new Set(nodeIds);
      const edgeSet = new Set(edgeIds);
      updateActiveBoard((b) => ({
        ...b,
        nodes: b.nodes.map((n) => ({ ...n, selected: nodeSet.has(n.id) })),
        edges: b.edges.map((e) => ({ ...e, selected: edgeSet.has(e.id) })),
      }));
      set({
        selectedNodeId: nodeSet.size === 1 && edgeSet.size === 0 ? [...nodeSet][0] : null,
        selectedEdgeId: edgeSet.size === 1 && nodeSet.size === 0 ? [...edgeSet][0] : null,
      });
    },

    // @xyflow/system の connectionLookup は同じ (source, sourceHandle, target, targetHandle) の
    // 並列エッジを1本に上書きするため、範囲選択時は全可視エッジから接続エッジを再同期する
    syncBoxSelectionEdges: () => {
      const board = get().getActiveBoard();
      const hidden = getHiddenNodeIds(board.nodes, board.edges);
      const selectedNodeIds = new Set(
        board.nodes
          .filter((n) => n.selected && !n.hidden && !hidden.has(n.id))
          .map((n) => n.id)
      );
      const shouldSelect = (e: AppFlowEdge) =>
        !e.hidden &&
        e.selectable !== false &&
        !hidden.has(e.source) &&
        !hidden.has(e.target) &&
        (selectedNodeIds.has(e.source) || selectedNodeIds.has(e.target));

      const needsUpdate = board.edges.some((e) => Boolean(e.selected) !== shouldSelect(e));
      if (!needsUpdate) return;

      updateActiveBoard((b) => ({
        ...b,
        edges: b.edges.map((e) => {
          const next = shouldSelect(e);
          return Boolean(e.selected) === next ? e : { ...e, selected: next };
        }),
      }));
    },

    setConnectMode: (enabled) =>
      set({
        connectMode: enabled,
        connectSourceNodeId: enabled ? get().selectedNodeId : null,
        ...(enabled ? { laneLinkTargetLaneId: null, selectionMode: false } : {}),
      }),

    startConnectFromNode: (nodeId) =>
      set((state) => {
        // すでに同じノードが起点なら解除
        if (state.connectMode && state.connectSourceNodeId === nodeId) {
          return { connectMode: false, connectSourceNodeId: null };
        }
        return {
          connectMode: true,
          connectSourceNodeId: nodeId,
          selectionMode: false,
          laneLinkTargetLaneId: null,
          selectedNodeId: nodeId,
          selectedEdgeId: null,
        };
      }),

    handleConnectClickOnNode: (targetNodeId) => {
      const { connectSourceNodeId } = get();
      const board = get().getActiveBoard();
      const targetNode = board.nodes.find((n) => n.id === targetNodeId);
      if (!targetNode || targetNode.data.kind === 'lane') return;

      // 起点がまだ選ばれていない場合は起点に設定
      if (!connectSourceNodeId || !board.nodes.some(
        (n) => n.id === connectSourceNodeId && n.data.kind !== 'lane'
      )) {
        set({ connectSourceNodeId: targetNodeId, selectedNodeId: targetNodeId, selectedEdgeId: null });
        return;
      }

      // 同じノードをクリックした場合は起点を解除して別ノードを選び直せるようにする
      if (connectSourceNodeId === targetNodeId) {
        set({ connectSourceNodeId: null });
        return;
      }

      get().connectNodesDirect(connectSourceNodeId, targetNodeId);
    },

    connectNodesDirect: (sourceId, targetId, label = '', extraData) => {
      if (sourceId === targetId) return null;
      const board = get().getActiveBoard();
      if (
        ![sourceId, targetId].every((id) =>
          board.nodes.some((n) => n.id === id && n.data.kind !== 'lane')
        )
      )
        return null;

      get().pushSnapshot();
      const newEdgeId = `e_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
      const newEdge: AppFlowEdge = {
        id: newEdgeId,
        source: sourceId,
        target: targetId,
        type: 'interactive',
        label,
        ...(extraData ? { data: extraData } : {}),
        ...(get().defaults.edgeAnimated ? { animated: true } : {}),
      };
      updateActiveBoard((b) => ({
        ...b,
        edges: [...b.edges, newEdge],
      }));
      return newEdgeId;
    },

    disconnectBetweenNodes: (nodeA, nodeB) => {
      get().pushSnapshot();
      updateActiveBoard((b) => ({
        ...b,
        edges: b.edges.filter(
          (e) =>
            !(
              (e.source === nodeA && e.target === nodeB) ||
              (e.source === nodeB && e.target === nodeA)
            )
        ),
      }));
    },

    disconnectAllNodeEdges: (nodeId) => {
      const board = get().getActiveBoard();
      const hasEdges = board.edges.some(
        (e) => e.source === nodeId || e.target === nodeId
      );
      if (!hasEdges) return;
      get().pushSnapshot();
      updateActiveBoard((b) => ({
        ...b,
        edges: b.edges.filter(
          (e) => e.source !== nodeId && e.target !== nodeId
        ),
      }));
    },

    startLaneLinkMode: (laneId) =>
      set((state) => {
        if (!laneId || state.laneLinkTargetLaneId === laneId) {
          return { laneLinkTargetLaneId: null };
        }
        return {
          laneLinkTargetLaneId: laneId,
          connectMode: false,
          connectSourceNodeId: null,
          selectionMode: false,
          selectedNodeId: laneId,
          selectedEdgeId: null,
        };
      }),

    toggleNodeInLane: (laneId, nodeId) => {
      const board = get().getActiveBoard();
      const lane = board.nodes.find((n) => n.id === laneId && n.data.kind === 'lane');
      const target = board.nodes.find((n) => n.id === nodeId && n.data.kind !== 'lane');
      if (!lane || !target) return;

      get().pushSnapshot();
      updateActiveBoard((b) => {
        const updated = b.nodes.map((n) => {
          if (n.id !== laneId) return n;
          const prev = n.data.laneLinkedNodeIds ?? [];
          const exists = prev.includes(nodeId);
          const nextIds = exists
            ? prev.filter((id) => id !== nodeId)
            : [...prev, nodeId];
          return {
            ...n,
            data: {
              ...n.data,
              laneLinkedNodeIds: nextIds,
              laneAutoFit: n.data.laneAutoFit ?? true,
            },
          };
        });
        return {
          ...b,
          nodes: syncLinkedLanes(updated),
        };
      });
    },

    linkNodesToLane: (laneId, nodeIds, mode) => {
      const board = get().getActiveBoard();
      const lane = board.nodes.find((n) => n.id === laneId && n.data.kind === 'lane');
      if (!lane || nodeIds.length === 0) return;

      const validCardIds = new Set(
        board.nodes.filter((n) => n.data.kind !== 'lane').map((n) => n.id)
      );
      const targets = nodeIds.filter((id) => validCardIds.has(id));
      if (targets.length === 0) return;

      const prev = lane.data.laneLinkedNodeIds ?? [];
      const nextIds =
        mode === 'add'
          ? Array.from(new Set([...prev, ...targets]))
          : prev.filter((id) => !targets.includes(id));

      get().setLaneLinkedNodes(laneId, nextIds);
    },

    setLaneLinkedNodes: (laneId, nodeIds) => {
      const board = get().getActiveBoard();
      const lane = board.nodes.find((n) => n.id === laneId && n.data.kind === 'lane');
      if (!lane) return;

      const validCardIds = new Set(
        board.nodes.filter((n) => n.data.kind !== 'lane').map((n) => n.id)
      );
      const deduped = Array.from(new Set(nodeIds)).filter((id) =>
        validCardIds.has(id)
      );

      get().pushSnapshot();
      updateActiveBoard((b) => {
        const updated = b.nodes.map((n) =>
          n.id === laneId
            ? {
                ...n,
                data: {
                  ...n.data,
                  laneLinkedNodeIds: deduped,
                  laneAutoFit: n.data.laneAutoFit ?? true,
                },
              }
            : n
        );
        return {
          ...b,
          nodes: syncLinkedLanes(updated),
        };
      });
    },

    linkNodesInsideLane: (laneId) => {
      const board = get().getActiveBoard();
      const lane = board.nodes.find((n) => n.id === laneId && n.data.kind === 'lane');
      if (!lane) return;

      const insideIds = findNodeIdsInsideLane(lane, board.nodes);
      const merged = Array.from(
        new Set([...(lane.data.laneLinkedNodeIds ?? []), ...insideIds])
      );
      get().setLaneLinkedNodes(laneId, merged);
    },

    autoLinkLaneByAttributes: (laneId) => {
      const board = get().getActiveBoard();
      const lane = board.nodes.find((n) => n.id === laneId && n.data.kind === 'lane');
      if (!lane) return 0;

      const norm = (s?: string) => (s ?? '').normalize('NFKC').trim().toLowerCase();
      const laneRoute = norm(lane.data.routeTag);
      const laneTime = norm(lane.data.timeLabel);
      const lanePhase = norm(lane.data.seasonOrPhase);
      const laneLoc = norm(lane.data.location);
      const laneTitle = norm(lane.data.title);

      const matchedIds = board.nodes
        .filter((n) => {
          if (n.data.kind === 'lane' || n.data.spoilerMasked) return false;
          const nr = norm(n.data.routeTag);
          const nt = norm(n.data.timeLabel);
          const np = norm(n.data.seasonOrPhase);
          const nl = norm(n.data.location);
          if (laneRoute && nr && nr === laneRoute) return true;
          if (laneTime && nt && nt === laneTime) return true;
          if (lanePhase && np && np === lanePhase) return true;
          if (laneLoc && nl && nl === laneLoc) return true;
          if (
            laneTitle &&
            ((nr && laneTitle.includes(nr)) ||
              (nt && laneTitle.includes(nt)) ||
              (np && laneTitle.includes(np)))
          ) {
            return true;
          }
          return false;
        })
        .map((n) => n.id);

      const prev = new Set(lane.data.laneLinkedNodeIds ?? []);
      const added = matchedIds.filter((id) => !prev.has(id));
      if (added.length === 0) {
        get().notify('条件が一致する未リンクのカードは見つかりませんでした');
        return 0;
      }
      get().setLaneLinkedNodes(laneId, [...prev, ...added]);
      get().notify(`${added.length}件のカードを枠に一括リンクしました`);
      return added.length;
    },

    fitLaneToLinkedNodes: (laneId) => {
      const board = get().getActiveBoard();
      const lane = board.nodes.find((n) => n.id === laneId && n.data.kind === 'lane');
      if (!lane || !(lane.data.laneLinkedNodeIds?.length)) return;

      get().pushSnapshot();
      updateActiveBoard((b) => ({
        ...b,
        nodes: syncLinkedLanes(b.nodes, { forceLaneId: laneId }),
      }));
    },

    setLaneAutoFit: (laneId, enabled) => {
      updateActiveBoard((b) => {
        const updated = b.nodes.map((n) =>
          n.id === laneId
            ? { ...n, data: { ...n.data, laneAutoFit: enabled } }
            : n
        );
        return {
          ...b,
          nodes: enabled ? syncLinkedLanes(updated, { forceLaneId: laneId }) : updated,
        };
      });
    },

    toggleLaneCollapsed: (laneId) => {
      const board = get().getActiveBoard();
      const lane = board.nodes.find((n) => n.id === laneId && n.data.kind === 'lane');
      if (!lane) return;
      get().pushSnapshot();
      const nextCollapsed = !lane.data.laneCollapsed;
      updateActiveBoard((b) => {
        const updated = b.nodes.map((n) =>
          n.id === laneId
            ? { ...n, data: { ...n.data, laneCollapsed: nextCollapsed } }
            : n
        );
        return {
          ...b,
          nodes: nextCollapsed ? updated : syncLinkedLanes(updated),
        };
      });
    },

    setSearchQuery: (q) => set({ searchQuery: q }),
    setFilterRouteTag: (tag) => set({ filterRouteTag: tag }),
    setFilterLocation: (loc) => set({ filterLocation: loc }),
    setFilterKind: (kind) => set({ filterKind: kind }),
    setFilterEdgeLineStyle: (st) => set({ filterEdgeLineStyle: st }),

    pushSnapshot: (coalesceKey) => {
      const now = Date.now();
      const board = get().getActiveBoard();
      const last = get().past.at(-1);
      const merge = coalesceKey !== undefined && coalesceKey === lastKey &&
        now - lastTime < 1000 && last?.boardId === board.id && !('deleted' in last);
      lastKey = coalesceKey;
      lastTime = now;
      if (merge) return;

      set(state => ({
        past: [...state.past.slice(-99), snapshot(board)],
        future: state.future.filter(e => !('deleted' in e) && e.boardId !== board.id),
      }));
    },

    undo: () => applyHistory(false),
    redo: () => applyHistory(true),

    onNodesChange: (changes) => {
      const positionChanges = changes.getByType('position');
      const dimensionChanges = changes.getByType('dimensions');
      const removeChanges = changes.getByType('remove');

      const hasPosition = positionChanges.length > 0;
      const hasDimensions = dimensionChanges.length > 0;
      const hasRemove = removeChanges.length > 0;

      updateActiveBoard((board) => {
        const prevPosMap = hasPosition
          ? new Map(board.nodes.map((n) => [n.id, n.position]))
          : null;

        let nextNodes = changes.applyTo(board.nodes);

        // リンク済みの枠をドラッグ移動したとき、リンク対象ノードも一緒に移動する
        if (hasPosition && prevPosMap) {
          const movedIds = new Set(positionChanges.map((c) => c.id));

          const deltas = new Map<string, { dx: number; dy: number }>();
          for (const node of nextNodes) {
            if (node.data.kind !== 'lane') continue;
            if (!movedIds.has(node.id)) continue;
            if (node.data.laneAutoFit === false) continue;
            const linkedIds = node.data.laneLinkedNodeIds;
            if (!linkedIds || linkedIds.length === 0) continue;

            const prevPos = prevPosMap.get(node.id);
            if (!prevPos) continue;
            const dx = node.position.x - prevPos.x;
            const dy = node.position.y - prevPos.y;
            if (dx === 0 && dy === 0) continue;

            for (const childId of linkedIds) {
              // すでに今回のドラッグ対象に含まれているノードは二重移動しない
              if (movedIds.has(childId) || deltas.has(childId)) continue;
              deltas.set(childId, { dx, dy });
            }
          }

          if (deltas.size > 0) {
            nextNodes = nextNodes.map((n) => {
              const d = deltas.get(n.id);
              if (!d) return n;
              return {
                ...n,
                position: {
                  x: n.position.x + d.dx,
                  y: n.position.y + d.dy,
                },
              };
            });
          }
        }

        if (hasPosition || hasDimensions || hasRemove) {
          nextNodes = syncLinkedLanes(nextNodes);
        }

        return {
          ...board,
          nodes: nextNodes,
        };
      });

      if (hasRemove) {
        const removedIds = new Set(removeChanges.map((c) => c.id));
        const currentLaneLink = get().laneLinkTargetLaneId;
        if (currentLaneLink && removedIds.has(currentLaneLink)) {
          set({ laneLinkTargetLaneId: null });
        }
      }
    },

    onEdgesChange: (changes) => {
      updateActiveBoard((board) => ({
        ...board,
        edges: changes.applyTo(board.edges),
      }));
    },

    onConnect: (connection) => {
      if (!connection.source || !connection.target) return;
      if (connection.source === connection.target) return;
      get().pushSnapshot();
      updateActiveBoard((board) => ({
        ...board,
        edges: [...board.edges, {
          id: `e_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
          source: connection.source,
          target: connection.target,
          ...(connection.sourceHandle && { sourceHandle: connection.sourceHandle }),
          ...(connection.targetHandle && { targetHandle: connection.targetHandle }),
          type: 'interactive',
          label: '',
          ...(get().defaults.edgeAnimated ? { animated: true } : {}),
        }],
      }));
    },

    onReconnect: (oldEdge, newConnection) => {
      if (!newConnection.source || !newConnection.target || newConnection.source === newConnection.target) return;
      const stored = get().getActiveBoard().edges.find(e => e.id === oldEdge.id);
      if (!stored) return;
      get().pushSnapshot();
      updateActiveBoard((board) => ({
        ...board,
        edges: reconnectEdge(stored, newConnection, board.edges, { shouldReplaceId: false }),
      }));
    },

    reverseEdge: (id) => {
      if (!get().getActiveBoard().edges.some(e => e.id === id)) return;
      get().pushSnapshot();
      updateActiveBoard(b => ({
        ...b,
        edges: b.edges.map(e => e.id !== id ? e : {
          ...e, source: e.target, target: e.source,
          sourceHandle: e.targetHandle, targetHandle: e.sourceHandle,
        }),
      }));
    },

    insertNodeOnEdge: (id) => {
      const board = get().getActiveBoard();
      const edge = board.edges.find(e => e.id === id);
      if (!edge) return;
      const a = board.nodes.find(n => n.id === edge.source);
      const b = board.nodes.find(n => n.id === edge.target);
      if (!a || !b) return;
      const { location, seasonOrPhase, routeTag, color, minimized } = a.data;
      const mid = get().addNode('scene', {
        x: (a.position.x + b.position.x) / 2,
        y: (a.position.y + b.position.y) / 2,
      }, { location, seasonOrPhase, routeTag, color, minimized });
      updateActiveBoard(current => ({
        ...current,
        edges: current.edges.flatMap(e => e.id !== id ? [e] : [
          { ...e, target: mid, targetHandle: undefined, selected: false },
          { ...e, id: `edge_${mid}`, source: mid, sourceHandle: undefined, label: '', selected: false },
        ]),
      }));
    },

    addNode: (kind, position, overrides = {}) => {
      get().pushSnapshot();
      const board = get().getActiveBoard();
      const meta = NODE_KIND_META[kind];
      const id = `node_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;

      const defaultPos = position ?? {
        x: 160 + ((board.nodes.length * 45) % 320),
        y: 120 + ((board.nodes.length * 40) % 260),
      };

      const isLane = kind === 'lane';
      const laneW = overrides.laneWidth ?? 760;
      const laneH = overrides.laneHeight ?? 280;

      const newNode: AppFlowNode = {
        id,
        type: isLane ? 'laneNode' : 'flowCard',
        position: defaultPos,
        ...(isLane
          ? { zIndex: -10, style: { width: laneW, height: laneH } }
          : {}),
        data: {
          kind,
          title:
            overrides.title ??
            (isLane ? '新規レーン（時間・ルート枠）' : `新規${meta.label.split(' ')[0]}`),
          summary: overrides.summary ?? '',
          location: overrides.location ?? board.defaultLocation ?? '',
          timeLabel: overrides.timeLabel ?? '',
          seasonOrPhase: overrides.seasonOrPhase ?? board.episodeOrScope ?? '',
          routeTag: overrides.routeTag ?? (isLane ? '' : board.category),
          color: overrides.color ?? meta.defaultColor,
          minimized: overrides.minimized ?? (isLane ? false : get().defaults.nodeMinimized),
          linkedBoardId: overrides.linkedBoardId,
          linkedNodeId: overrides.linkedNodeId,
          laneWidth: isLane ? laneW : undefined,
          laneHeight: isLane ? laneH : undefined,
          laneSubtitle: overrides.laneSubtitle ?? '',
          entityIds: overrides.entityIds,
          externalRefs: overrides.externalRefs,
          customValues: overrides.customValues ?? {},
        },
      };

      updateActiveBoard((b) => ({
        ...b,
        nodes: isLane ? [newNode, ...b.nodes] : [...b.nodes, newNode],
      }));
      set({ selectedNodeId: id, selectedEdgeId: null });
      return id;
    },

    addConnectedChild: (parentNodeId, direction, kind = 'scene', edgeLabel = '') => {
      const board = get().getActiveBoard();
      const parent = board.nodes.find((n) => n.id === parentNodeId);
      if (!parent) return;

      const existingOutCount = board.edges.filter(
        (e) => e.source === parentNodeId
      ).length;

      const pos =
        direction === 'down'
          ? {
              x: parent.position.x + existingOutCount * 330,
              y: parent.position.y + 240,
            }
          : {
              x: parent.position.x + 360,
              y: parent.position.y + existingOutCount * 210,
            };

      const childId = get().addNode(kind, pos, {
        location: parent.data.location,
        seasonOrPhase: parent.data.seasonOrPhase,
        routeTag: parent.data.routeTag,
        minimized: parent.data.minimized,
        color: kind === 'scene' ? parent.data.color : NODE_KIND_META[kind].defaultColor,
      });

      const newEdge: AppFlowEdge = {
        id: `e_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
        source: parentNodeId,
        target: childId,
        type: 'interactive',
        label: edgeLabel,
        ...(get().defaults.edgeAnimated ? { animated: true } : {}),
      };

      updateActiveBoard((b) => ({
        ...b,
        edges: [...b.edges, newEdge],
      }));
    },

    createConnectedNodeAt: ({
      fromNodeId,
      kind,
      position,
      reverseDirection = false,
      edgeLabel = '',
    }) => {
      const board = get().getActiveBoard();
      const origin = board.nodes.find(
        (n) => n.id === fromNodeId && n.data.kind !== 'lane'
      );
      if (!origin) return null;

      get().pushSnapshot();
      const meta = NODE_KIND_META[kind];
      const newId = `node_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
      const isMinimized = origin.data.minimized ?? get().defaults.nodeMinimized;
      const offsetW = isMinimized ? 118 : 146;
      const offsetH = isMinimized ? 36 : 58;

      const newNode: AppFlowNode = {
        id: newId,
        type: 'flowCard',
        position: {
          x: Math.round((position.x - offsetW) / 15) * 15,
          y: Math.round((position.y - offsetH) / 15) * 15,
        },
        selected: true,
        data: {
          kind,
          title: `新規${meta.label.split(' ')[0]}`,
          summary: '',
          location: origin.data.location,
          timeLabel: origin.data.timeLabel,
          seasonOrPhase: origin.data.seasonOrPhase,
          routeTag: origin.data.routeTag,
          color: kind === 'scene' ? origin.data.color : meta.defaultColor,
          minimized: isMinimized,
          customValues: {},
        },
      };

      const newEdge: AppFlowEdge = {
        id: `e_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
        source: reverseDirection ? newId : fromNodeId,
        target: reverseDirection ? fromNodeId : newId,
        type: 'interactive',
        label: edgeLabel,
        ...(get().defaults.edgeAnimated ? { animated: true } : {}),
      };

      updateActiveBoard((b) => ({
        ...b,
        nodes: syncLinkedLanes([
          ...b.nodes.map((n) => (n.selected ? { ...n, selected: false } : n)),
          newNode,
        ]),
        edges: [
          ...b.edges.map((e) => (e.selected ? { ...e, selected: false } : e)),
          newEdge,
        ],
      }));

      set({
        selectedNodeId: newId,
        selectedEdgeId: null,
        selectedEntityId: null,
        titleEditNodeId: newId,
      });
      return newId;
    },

    addSiblingNode: (nodeId) => {
      const board = get().getActiveBoard();
      const target = board.nodes.find((n) => n.id === nodeId);
      if (!target || target.data.kind === 'lane') return;

      const incoming = board.edges.find((e) => e.target === nodeId);
      const parent = incoming
        ? board.nodes.find((n) => n.id === incoming.source && n.data.kind !== 'lane')
        : undefined;

      // 兄弟ノードの配置位置を決定（右隣に並べ、既存ノードと被らないようずらす）
      let x = target.position.x + 340;
      const y = target.position.y;
      const occupied = (cx: number, cy: number) =>
        board.nodes.some(
          (n) =>
            n.data.kind !== 'lane' &&
            Math.abs(n.position.x - cx) < 240 &&
            Math.abs(n.position.y - cy) < 120
        );
      while (occupied(x, y)) {
        x += 340;
      }

      const siblingId = get().addNode('scene', { x, y }, {
        location: target.data.location,
        timeLabel: target.data.timeLabel,
        seasonOrPhase: target.data.seasonOrPhase,
        routeTag: target.data.routeTag,
        minimized: target.data.minimized,
        color: target.data.color,
      });

      if (parent) {
        const newEdge: AppFlowEdge = {
          id: `e_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
          source: parent.id,
          target: siblingId,
          type: 'interactive',
          label: '',
          ...(get().defaults.edgeAnimated ? { animated: true } : {}),
        };
        updateActiveBoard((b) => ({
          ...b,
          edges: [...b.edges, newEdge],
        }));
      }
    },

    addBranchPair: (parentNodeId, direction) => get().addBranches(parentNodeId, direction, 2),

    addBranches: (parentNodeId, direction, count) => {
      const parent = get().getActiveBoard().nodes.find((n) => n.id === parentNodeId);
      if (!parent) return;

      get().pushSnapshot();
      const size = Math.max(2, Math.min(12, Math.round(count) || 2));
      const colors: AccentColor[] = ['sky', 'emerald', 'amber', 'violet', 'rose', 'teal', 'indigo', 'slate'];
      const down = direction === 'down';
      const { x, y } = parent.position;
      const spacing = down ? 340 : 210;
      const start = Math.max(40, (down ? x : y) - spacing * (size - 1) / 2);
      const stamp = `${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
      const nodes: AppFlowNode[] = [];
      const edges: AppFlowEdge[] = [];
      for (let i = 0; i < size; i++) {
        const letter = String.fromCharCode(65 + i);
        const id = `node_${stamp}_${letter}`;
        const offset = start + i * spacing;
        nodes.push({
          id,
          type: 'flowCard',
          position: down ? { x: offset, y: y + 250 } : { x: x + 370, y: offset },
          data: {
            kind: 'scene',
            title: `分岐${letter}の展開`,
            summary: '',
            location: parent.data.location,
            timeLabel: parent.data.timeLabel,
            seasonOrPhase: parent.data.seasonOrPhase,
            routeTag: parent.data.routeTag,
            minimized: parent.data.minimized,
            color: colors[i % colors.length],
            customValues: {},
          },
        });
        edges.push({
          id: `e_${stamp}_${letter}`,
          source: parentNodeId,
          target: id,
          type: 'interactive',
          label: `選択肢${letter}`,
          animated: true,
        });
      }

      updateActiveBoard((b) => ({
        ...b,
        nodes: [...b.nodes, ...nodes],
        edges: [...b.edges, ...edges],
      }));
      set({ selectedNodeId: nodes[0].id, selectedEdgeId: null });
    },

    addSwimlaneBatch: ({ titles, orientation, color, subtitlePrefix = '' }) => {
      const cleanTitles = titles.map((t) => t.trim()).filter(Boolean);
      if (cleanTitles.length === 0) return;

      get().pushSnapshot();
      const palette: AccentColor[] = [
        color,
        'sky',
        'emerald',
        'amber',
        'violet',
        'rose',
        'teal',
        'indigo',
      ];

      const newLanes: AppFlowNode[] = cleanTitles.map((title, idx) => {
        const isHorizontalRows = orientation === 'horizontal';
        const w = isHorizontalRows ? 960 : 340;
        const h = isHorizontalRows ? 260 : 720;
        const pos = isHorizontalRows
          ? { x: 40, y: 40 + idx * (h + 24) }
          : { x: 40 + idx * (w + 24), y: 40 };

        const laneColor = palette[idx % palette.length];
        return {
          id: `lane_${Date.now()}_${idx}`,
          type: 'laneNode',
          position: pos,
          zIndex: -10,
          style: { width: w, height: h },
          data: {
            kind: 'lane',
            title,
            laneSubtitle: subtitlePrefix ? `${subtitlePrefix} #${idx + 1}` : '',
            summary: '',
            location: '',
            timeLabel: title,
            seasonOrPhase: '',
            routeTag: '',
            color: laneColor,
            laneWidth: w,
            laneHeight: h,
            customValues: {},
          },
        };
      });

      updateActiveBoard((b) => ({
        ...b,
        nodes: [...newLanes, ...b.nodes],
      }));
    },

    duplicateNode: (nodeId) => {
      const board = get().getActiveBoard();
      const bulk = Array.isArray(nodeId);
      const ids = new Set(bulk ? nodeId : [nodeId]);
      const originals = board.nodes.filter(n => ids.has(n.id));
      if (!originals.length) return;

      get().pushSnapshot();
      const stamp = Date.now();
      const copies = originals.map((orig, i) => ({
        ...orig,
        id: `node_${stamp}_copy_${i}`,
        selected: bulk,
        position: { x: orig.position.x + 40, y: orig.position.y + 40 },
        data: {
          ...orig.data,
          title: `${orig.data.title}（コピー）`,
          customValues: { ...orig.data.customValues },
          ...(orig.data.kind === 'lane' ? { laneLinkedNodeIds: [] } : {}),
        },
      }));

      updateActiveBoard((b) => ({
        ...b,
        nodes: [
          ...copies.filter(n => n.data.kind === 'lane'),
          ...b.nodes.map(n => n.selected ? { ...n, selected: false } : n),
          ...copies.filter(n => n.data.kind !== 'lane'),
        ],
        edges: b.edges.map(e => e.selected ? { ...e, selected: false } : e),
      }));
      set({ selectedNodeId: bulk ? null : copies[0].id, selectedEdgeId: null });
    },

    updateNodeData: (nodeId, patch) => {
      const ids = new Set(Array.isArray(nodeId) ? nodeId : [nodeId]);
      const key = JSON.stringify([[...ids], Object.keys(patch), Object.keys(patch.customValues ?? {})]);
      get().pushSnapshot(`node:${key}`);
      updateActiveBoard((b) => {
        const updated = b.nodes.map((n) => {
          if (!ids.has(n.id)) return n;
          const data = { ...n.data, ...patch };
          if (patch.customValues) data.customValues = { ...n.data.customValues, ...patch.customValues };
          return { ...n, data };
        });
        const shouldSync =
          'title' in patch ||
          'location' in patch ||
          'timeLabel' in patch ||
          'seasonOrPhase' in patch ||
          'laneSubtitle' in patch ||
          'laneLinkedNodeIds' in patch ||
          'laneAutoFit' in patch ||
          'entityIds' in patch ||
          'minimized' in patch;
        return {
          ...b,
          nodes: shouldSync ? syncLinkedLanes(updated) : updated,
        };
      });
    },

    updateNodeCustomColors: (nodeId, patch) => {
      const ids = new Set(Array.isArray(nodeId) ? nodeId : [nodeId]);
      const key = JSON.stringify([[...ids], patch === null ? 'reset' : Object.keys(patch)]);
      get().pushSnapshot(`nodeColor:${key}`);
      updateActiveBoard((b) => ({
        ...b,
        nodes: b.nodes.map((n) => {
          if (!ids.has(n.id)) return n;
          if (patch === null) {
            return { ...n, data: { ...n.data, customColors: undefined } };
          }
          const merged: NodeCustomColors = { ...(n.data.customColors ?? {}), ...patch };
          const cleaned: NodeCustomColors = {};
          if (merged.fill) cleaned.fill = merged.fill;
          if (merged.headerBg) cleaned.headerBg = merged.headerBg;
          if (merged.stroke) cleaned.stroke = merged.stroke;
          if (merged.textColor) cleaned.textColor = merged.textColor;
          return {
            ...n,
            data: {
              ...n.data,
              customColors: Object.keys(cleaned).length > 0 ? cleaned : undefined,
            },
          };
        }),
      }));
    },

    setSpoiler: (nodeIds, patch) => {
      get().applySpoilerChange(nodes => setFlags(nodes, nodeIds, patch));
    },

    applySpoilerChange: change => {
      const board = get().getActiveBoard();
      const nodes = change(board.nodes, board.edges);
      if (nodes.every((n, i) => n === board.nodes[i])) return;
      get().pushSnapshot();
      updateActiveBoard(b => ({ ...b, nodes }));
    },

    toggleNodeMinimized: (nodeId) => {
      updateActiveBoard((b) => {
        const updated = b.nodes.map((n) =>
          n.id === nodeId && n.data.kind !== 'lane'
            ? { ...n, data: { ...n.data, minimized: !n.data.minimized } }
            : n
        );
        return {
          ...b,
          nodes: syncLinkedLanes(updated),
        };
      });
    },

    setAllNodesMinimized: (minimized) => {
      updateActiveBoard((b) => {
        const updated = b.nodes.map((n) =>
          n.data.kind !== 'lane'
            ? { ...n, data: { ...n.data, minimized } }
            : n
        );
        return {
          ...b,
          nodes: syncLinkedLanes(updated),
        };
      });
    },

    updateLaneDimensions: (nodeId, width, height) => {
      updateActiveBoard((b) => ({
        ...b,
        nodes: b.nodes.map((n) =>
          n.id === nodeId
            ? {
                ...n,
                style: { ...n.style, width, height },
                data: { ...n.data, laneWidth: width, laneHeight: height },
              }
            : n
        ),
      }));
    },

    deleteNode: (nodeId) => {
      const ids = new Set(Array.isArray(nodeId) ? nodeId : [nodeId]);
      get().pushSnapshot();
      updateActiveBoard((b) => ({
        ...b,
        nodes: syncLinkedLanes(b.nodes.filter((n) => !ids.has(n.id))),
        edges: b.edges.filter(
          (e) => !ids.has(e.source) && !ids.has(e.target)
        ),
      }));
      set((state) => ({
        selectedNodeId: state.selectedNodeId && ids.has(state.selectedNodeId) ? null : state.selectedNodeId,
        connectSourceNodeId:
          state.connectSourceNodeId && ids.has(state.connectSourceNodeId) ? null : state.connectSourceNodeId,
        laneLinkTargetLaneId:
          state.laneLinkTargetLaneId && ids.has(state.laneLinkTargetLaneId) ? null : state.laneLinkTargetLaneId,
      }));
    },

    updateEdgeProps: (edgeId, patch) => {
      const ids = new Set(Array.isArray(edgeId) ? edgeId : [edgeId]);
      if (ids.size === 0) return;
      get().pushSnapshot(`edge:${[...ids].join(',')}:${Object.keys(patch).join(',')}`);
      updateActiveBoard((b) => ({
        ...b,
        edges: b.edges.map((e) => {
          if (!ids.has(e.id)) return e;
          const nextData = { ...(e.data ?? {}) };
          if (patch.color !== undefined) {
            nextData.color = patch.color === null ? undefined : patch.color;
            if (patch.color !== null && patch.customColor === undefined) {
              nextData.customColor = undefined;
            }
          }
          if (patch.customColor !== undefined) {
            nextData.customColor = patch.customColor === null ? undefined : patch.customColor;
          }
          if (patch.lineStyle !== undefined) {
            if (patch.lineStyle === null) {
              nextData.lineStyle = undefined;
              nextData.dashed = undefined;
            } else {
              nextData.lineStyle = patch.lineStyle;
              nextData.dashed = patch.lineStyle === 'dashed';
            }
          } else if (patch.dashed !== undefined) {
            nextData.dashed = patch.dashed;
            nextData.lineStyle = patch.dashed ? 'dashed' : 'solid';
          }
          if (patch.arrowType !== undefined) {
            nextData.arrowType = patch.arrowType === null ? undefined : patch.arrowType;
          }
          if (patch.curveStyle !== undefined) {
            nextData.curveStyle = patch.curveStyle === null ? undefined : patch.curveStyle;
          }
          if (patch.labelPosition !== undefined) {
            nextData.labelPosition = patch.labelPosition === null ? undefined : patch.labelPosition;
          }
          if (patch.labelOffsetX !== undefined) nextData.labelOffsetX = patch.labelOffsetX;
          if (patch.labelOffsetY !== undefined) nextData.labelOffsetY = patch.labelOffsetY;
          if (patch.labelStyle !== undefined) {
            nextData.labelStyle = patch.labelStyle === null ? undefined : patch.labelStyle;
          }

          const effectiveLineStyle =
            nextData.lineStyle ??
            (nextData.dashed ? 'dashed' : get().defaults.edgeLineStyle);
          return {
            ...e,
            label: patch.label !== undefined ? patch.label : e.label,
            animated: patch.animated !== undefined ? patch.animated : e.animated,
            data: nextData,
            style: {
              ...e.style,
              strokeDasharray: effectiveLineStyle === 'dashed' ? '6 4' : undefined,
            },
          };
        }),
      }));
    },

    deleteEdge: (edgeId) => {
      const ids = new Set(Array.isArray(edgeId) ? edgeId : [edgeId]);
      if (ids.size === 0) return;
      get().pushSnapshot();
      updateActiveBoard((b) => ({
        ...b,
        edges: b.edges.filter((e) => !ids.has(e.id)),
      }));
      const currentEdge = get().selectedEdgeId;
      if (currentEdge && ids.has(currentEdge)) {
        set({ selectedEdgeId: null });
      }
    },

    autoLayoutActiveBoard: direction => {
      const b = get().getActiveBoard();
      const edges = b.edges.map(({ sourceHandle, targetHandle, ...edge }) => edge);
      const nodes = syncLinkedLanes(computeAutoLayout(b.nodes, edges, direction));
      if (JSON.stringify([nodes, edges]) === JSON.stringify([b.nodes, b.edges])) return;
      get().pushSnapshot();
      updateActiveBoard(board => ({ ...board, nodes, edges }));
      get().notify('自動整列しました');
    },

    elkLayoutActiveBoard: async (direction) => {
      const b = get().getActiveBoard();
      const boardId = b.id;
      const edges = b.edges.map(({ sourceHandle, targetHandle, ...edge }) => edge);
      try {
        const laidOut = await computeElkLayout(b.nodes, edges, direction);
        const nodes = syncLinkedLanes(laidOut);
        if (get().getActiveBoard().id !== boardId) return;
        if (JSON.stringify([nodes, edges]) === JSON.stringify([b.nodes, b.edges])) return;
        get().pushSnapshot();
        updateActiveBoard((board) => ({ ...board, nodes, edges }));
        get().notify('ELK（交差最小）で自動整列しました');
      } catch (err) {
        console.error('ELK layout failed:', err);
        get().notify('ELK整列に失敗しました');
      }
    },

    resolveOverlapsActiveBoard: () => {
      const b = get().getActiveBoard();
      const nodes = syncLinkedLanes(resolveNodeOverlaps(b.nodes, b.edges));
      if (JSON.stringify(nodes) === JSON.stringify(b.nodes)) return;
      get().pushSnapshot();
      updateActiveBoard(board => ({ ...board, nodes }));
      get().notify('被りを解消しました');
    },

    importMermaidToActiveBoard: ({ nodes, edges, mode, direction }) => {
      if (nodes.length === 0) return;
      get().pushSnapshot();
      updateActiveBoard((b) => {
        const laidOut = syncLinkedLanes(computeAutoLayout(nodes, edges, direction));
        if (mode === 'replace') {
          return { ...b, nodes: laidOut, edges };
        }
        // append の場合は既存ノードの右側にオフセット配置
        const maxX = b.nodes.reduce((acc, n) => Math.max(acc, n.position.x + 340), 0);
        const offsetX = b.nodes.length > 0 ? maxX + 80 : 0;
        const shifted = laidOut.map((n) => ({
          ...n,
          position: { x: n.position.x + offsetX, y: n.position.y },
        }));
        return {
          ...b,
          nodes: [
            ...shifted.filter((n) => n.data.kind === 'lane'),
            ...b.nodes,
            ...shifted.filter((n) => n.data.kind !== 'lane'),
          ],
          edges: [...b.edges, ...edges],
        };
      });
      get().notify('Mermaidを読み込みました');
      set({ selectedNodeId: null, selectedEdgeId: null });
    },

    importJsonCanvasToActiveBoard: ({ nodes, edges, mode }) => {
      if (nodes.length === 0) return;
      get().pushSnapshot();
      updateActiveBoard((b) => {
        const synced = syncLinkedLanes(nodes);
        if (mode === 'replace') {
          return { ...b, nodes: synced, edges };
        }
        const minNewX = Math.min(...synced.map((n) => n.position.x));
        const maxX = b.nodes.reduce((acc, n) => Math.max(acc, n.position.x + 340), 0);
        const offsetX = b.nodes.length > 0 ? maxX + 80 - minNewX : 0;
        const shifted = synced.map((n) => ({
          ...n,
          position: { x: n.position.x + offsetX, y: n.position.y },
        }));
        return {
          ...b,
          nodes: [
            ...shifted.filter((n) => n.data.kind === 'lane'),
            ...b.nodes,
            ...shifted.filter((n) => n.data.kind !== 'lane'),
          ],
          edges: [...b.edges, ...edges],
        };
      });
      get().notify('JSON Canvasを読み込みました');
      set({ selectedNodeId: null, selectedEdgeId: null });
    },

    importBatchDataToActiveBoard: ({ nodes, edges, newEntities, mode, layout }) => {
      if (nodes.length === 0) return;
      get().pushSnapshot();

      if (newEntities && newEntities.length > 0) {
        updateActiveProject((proj) => {
          const existingIds = new Set((proj.entities ?? []).map((e) => e.id));
          const toAdd = newEntities.filter((e) => !existingIds.has(e.id));
          return toAdd.length > 0
            ? { ...proj, entities: [...(proj.entities ?? []), ...toAdd] }
            : proj;
        });
      }

      const laidOut =
        layout === 'TB' || layout === 'LR'
          ? syncLinkedLanes(computeAutoLayout(nodes, edges, layout))
          : syncLinkedLanes(nodes);

      updateActiveBoard((b) => {
        if (mode === 'replace') {
          return { ...b, nodes: laidOut, edges };
        }
        const minNewX = Math.min(...laidOut.map((n) => n.position.x));
        const maxX = b.nodes.reduce((acc, n) => Math.max(acc, n.position.x + 340), 0);
        const offsetX = b.nodes.length > 0 ? maxX + 80 - minNewX : 0;
        const shifted = laidOut.map((n) => ({
          ...n,
          position: { x: n.position.x + offsetX, y: n.position.y },
        }));
        return {
          ...b,
          nodes: [
            ...shifted.filter((n) => n.data.kind === 'lane'),
            ...b.nodes,
            ...shifted.filter((n) => n.data.kind !== 'lane'),
          ],
          edges: [...b.edges, ...edges],
        };
      });

      set({ selectedNodeId: null, selectedEdgeId: null });
      if (layout === 'ELK_TB') {
        void get().elkLayoutActiveBoard('TB');
      }
      get().notify(`ノード ${nodes.filter((n) => n.data.kind !== 'lane').length}件を取り込みました`);
    },
  };
});
