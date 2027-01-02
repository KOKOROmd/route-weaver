import { useDismiss } from '../common/useDismiss';
import { applySpoilers, getHiddenNodeIds, spoilExceptStart } from '../../utils/spoiler';
import { findFreePosition } from '../../utils/nodeDimensions';
import {
  collectBoardSearchMatches,
  collectCrossBoardSearchMatches,
  type FlowSearchHit,
} from '../../utils/search';
import React, { useEffect, useRef, useMemo, useState } from 'react';
import { useReactFlow } from '@xyflow/react';
import {
  Save,
  FolderOpen,
  PanelLeft,
  PanelRight,
  Play,
  PlayCircle,
  Clapperboard,
  GitBranch,
  ShieldCheck,
  ExternalLink,
  Flag,
  StickyNote,
  Layers,
  Undo2,
  Redo2,
  ArrowDownWideNarrow,
  ArrowRightFromLine,
  LayoutGrid,
  Link2,
  BoxSelect,
  Minimize2,
  Maximize,
  Maximize2,
  Sun,
  Moon,
  BookOpen,
  Search,
  SlidersHorizontal,
  Settings,
  Download,
  Upload,
  ArrowLeft,
  Eye,
  Filter,
  GitCompare,
  PenTool,
  ChevronUp,
  ChevronDown,
  X,
} from 'lucide-react';
import { useFlowStore } from '../../store/useFlowStore';
import type {
  AccentColor,
  EdgeLineStyle,
  FlowNodeKind,
  UiThemeMode,
} from '../../types/flowchart';
import { NODE_KIND_META, UI_THEMES } from '../../utils/colors';

interface TopToolbarProps {
  onToggleLeft: () => void;
  onToggleRight: () => void;
  onOpenCustomFields: () => void;
  onOpenDefaultsSettings: () => void;
  onOpenExport: () => void;
  onOpenQuickImport: () => void;
  onOpenPlaytest: () => void;
}

const QUICK_NODE_BUTTONS: {
  kind: Exclude<FlowNodeKind, 'lane'>;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  accentDark: string;
  accentLight: string;
}[] = [
  { kind: 'start', label: '開始', icon: Play, accentDark: 'text-emerald-300', accentLight: 'text-emerald-600' },
  { kind: 'scene', label: 'シーン', icon: Clapperboard, accentDark: 'text-indigo-300', accentLight: 'text-indigo-600' },
  { kind: 'branch', label: '分岐', icon: GitBranch, accentDark: 'text-amber-300', accentLight: 'text-amber-600' },
  { kind: 'condition', label: '判定', icon: ShieldCheck, accentDark: 'text-teal-300', accentLight: 'text-teal-600' },
  { kind: 'portal', label: '遷移', icon: ExternalLink, accentDark: 'text-violet-300', accentLight: 'text-violet-600' },
  { kind: 'ending', label: '結末', icon: Flag, accentDark: 'text-rose-300', accentLight: 'text-rose-600' },
  { kind: 'note', label: 'メモ', icon: StickyNote, accentDark: 'text-slate-300', accentLight: 'text-slate-600' },
];

const SWIMLANE_PRESETS = [
  { label: 'Turn 1〜4', items: 'Turn 1, Turn 2, Turn 3, Turn 4', color: 'indigo' as AccentColor },
  { label: '春・夏・秋・冬', items: '春, 夏, 秋, 冬', color: 'emerald' as AccentColor },
  { label: '第1話〜第4話', items: '第1話：導入, 第2話：展開, 第3話：転換, 第4話：結末', color: 'sky' as AccentColor },
  { label: '共通 / 聖女 / 勇者', items: '共通ルート, 聖女ルート, 勇者ルート', color: 'violet' as AccentColor },
  { label: '朝・昼・夕・夜', items: '朝フェーズ, 昼フェーズ, 夕方フェーズ, 夜フェーズ', color: 'amber' as AccentColor },
];

const THEME_OPTIONS: {
  mode: UiThemeMode;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}[] = [
  { mode: 'light', label: '通常', icon: Sun },
  { mode: 'paper', label: '紙', icon: BookOpen },
  { mode: 'dark', label: 'ダーク', icon: Moon },
];

function Dropdown({
  label,
  hasBadge,
  children,
  closeOnButtonClick = true,
}: {
  label: React.ReactNode;
  hasBadge?: boolean;
  children: React.ReactNode;
  closeOnButtonClick?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useDismiss(ref, () => setOpen(false));
  return (
    <div className="relative" ref={open ? ref : null}>
      <button
        type="button"
        className="inline-flex items-center gap-1 rounded-lg border px-2 py-1.5 text-xs font-medium transition"
        aria-expanded={open}
        onClick={() => setOpen(!open)}
      >
        {label}
        {hasBadge && <span className="h-1.5 w-1.5 rounded-full bg-violet-500" />}
        <span className="opacity-70">▾</span>
      </button>
      {open && (
        <div
          className="theme-surface absolute right-0 top-full z-50 mt-1 flex max-h-[72vh] w-max max-w-[92vw] flex-col gap-1.5 overflow-auto rounded-xl border border-slate-700 bg-slate-900 p-3 text-xs text-slate-100 shadow-2xl"
          onClick={(e) => {
            if (
              closeOnButtonClick &&
              (e.target as Element).closest('button[data-close-dropdown="true"]')
            ) {
              setOpen(false);
            }
          }}
        >
          {children}
        </div>
      )}
    </div>
  );
}

export const TopToolbar: React.FC<TopToolbarProps> = ({
  onToggleLeft,
  onToggleRight,
  onOpenCustomFields,
  onOpenDefaultsSettings,
  onOpenExport,
  onOpenQuickImport,
  onOpenPlaytest,
}) => {
  const lod = useFlowStore((s) => s.ui.lod);
  const sketchStyle = useFlowStore((s) => s.ui.sketchStyle);
  const focusHighlight = useFlowStore((s) => s.ui.focusHighlight);
  const setUi = useFlowStore((s) => s.setUi);
  const saveFocus = useFlowStore((s) => s.saveFocus);
  const toggleSaveFocus = useFlowStore((s) => s.toggleSaveFocus);
  const loadFocus = useFlowStore((s) => s.loadFocus);
  const toggleLoadFocus = useFlowStore((s) => s.toggleLoadFocus);
  const uiTheme = useFlowStore((s) => s.uiTheme);
  const setUiTheme = useFlowStore((s) => s.setUiTheme);
  const isLight = UI_THEMES[uiTheme].isLight;
  const { fitView, screenToFlowPosition } = useReactFlow();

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

  const boardHistory = useFlowStore((s) => s.boardHistory);
  const goBackBoard = useFlowStore((s) => s.goBackBoard);
  const addNode = useFlowStore((s) => s.addNode);
  const addCentered = (kind: FlowNodeKind) => {
    const rect = document.querySelector('.react-flow')?.getBoundingClientRect();
    if (!rect) return;
    const center = screenToFlowPosition(
      {
        x: rect.left + rect.width / 2,
        y: rect.top + rect.height / 2,
      },
      { snapToGrid: false }
    );
    const size =
      kind === 'lane' ? { width: 760, height: 280 } : { width: 300, height: 150 };
    addNode(kind, findFreePosition(center, size, board.nodes));
  };
  const traceMode = useFlowStore((s) => s.traceMode);
  const addSwimlaneBatch = useFlowStore((s) => s.addSwimlaneBatch);

  const connectMode = useFlowStore((s) => s.connectMode);
  const setConnectMode = useFlowStore((s) => s.setConnectMode);
  const selectionMode = useFlowStore((s) => s.selectionMode);
  const setSelectionMode = useFlowStore((s) => s.setSelectionMode);

  const undo = useFlowStore((s) => s.undo);
  const redo = useFlowStore((s) => s.redo);
  const canUndo = useFlowStore((s) =>
    s.past.some((e) => 'deleted' in e || e.boardId === board.id)
  );
  const canRedo = useFlowStore((s) =>
    s.future.some((e) => 'deleted' in e || e.boardId === board.id)
  );
  const autoLayoutActiveBoard = useFlowStore((s) => s.autoLayoutActiveBoard);
  const elkLayoutActiveBoard = useFlowStore((s) => s.elkLayoutActiveBoard);
  const resolveOverlapsActiveBoard = useFlowStore(
    (s) => s.resolveOverlapsActiveBoard
  );
  const setAllNodesMinimized = useFlowStore((s) => s.setAllNodesMinimized);

  const searchQuery = useFlowStore((s) => s.searchQuery);
  const setSearchQuery = useFlowStore((s) => s.setSearchQuery);
  const filterRouteTag = useFlowStore((s) => s.filterRouteTag);
  const setFilterRouteTag = useFlowStore((s) => s.setFilterRouteTag);
  const filterLocation = useFlowStore((s) => s.filterLocation);
  const setFilterLocation = useFlowStore((s) => s.setFilterLocation);
  const filterKind = useFlowStore((s) => s.filterKind);
  const setFilterKind = useFlowStore((s) => s.setFilterKind);
  const filterEdgeLineStyle = useFlowStore((s) => s.filterEdgeLineStyle);
  const setFilterEdgeLineStyle = useFlowStore((s) => s.setFilterEdgeLineStyle);
  const diffCompareBoardId = useFlowStore((s) => s.diffCompareBoardId);
  const setDiffCompareBoardId = useFlowStore((s) => s.setDiffCompareBoardId);
  const setActiveBoard = useFlowStore((s) => s.setActiveBoard);
  const requestFocusEdge = useFlowStore((s) => s.requestFocusEdge);

  const [showLaneMenu, setShowLaneMenu] = useState(false);
  const [laneText, setLaneText] = useState('Turn 1, Turn 2, Turn 3');
  const [laneOrientation, setLaneOrientation] = useState<'horizontal' | 'vertical'>(
    'horizontal'
  );
  const searchRef = useRef<HTMLInputElement>(null);
  const isComposingRef = useRef(false);
  const activeHit = useRef<HTMLButtonElement>(null);
  const [hitIndex, setHitIndex] = useState(0);
  const [showSearchDropdown, setShowSearchDropdown] = useState(false);

  const cardNodes = useMemo(
    () => board.nodes.filter((n) => n.data.kind !== 'lane'),
    [board.nodes]
  );
  const setSpoiler = useFlowStore((s) => s.setSpoiler);
  const applySpoilerChange = useFlowStore((s) => s.applySpoilerChange);
  const hasStart = cardNodes.some((n) => n.data.kind === 'start');
  const hidden = useMemo(
    () => getHiddenNodeIds(board.nodes, board.edges),
    [board.nodes, board.edges]
  );
  const maskedCount = cardNodes.filter((n) => n.data.spoilerMasked).length;
  const hasSpoilers =
    maskedCount > 0 || cardNodes.some((n) => n.data.branchCollapsed);
  const allMinimized =
    cardNodes.length > 0 && cardNodes.every((n) => Boolean(n.data.minimized));

  const boardFilters = useMemo(() => {
    const routes = new Set<string>();
    const locs = new Set<string>();
    for (const n of cardNodes) {
      if (hidden.has(n.id) || n.data.spoilerMasked) continue;
      if (n.data.routeTag) routes.add(n.data.routeTag);
      if (n.data.location) locs.add(n.data.location);
    }
    return {
      routes: Array.from(routes),
      locations: Array.from(locs),
    };
  }, [cardNodes, hidden]);

  // Ctrl+F / Ctrl+K で検索欄にフォーカス
  useEffect(() => {
    const focusSearch = (e: KeyboardEvent) => {
      const k = e.key.toLowerCase();
      if (
        !(e.ctrlKey || e.metaKey) ||
        (k !== 'k' && k !== 'f') ||
        e.isComposing ||
        e.repeat ||
        document.querySelector('[data-modal-open="true"]') ||
        document.querySelector('.fixed.inset-0')
      ) {
        return;
      }
      e.preventDefault();
      searchRef.current?.focus();
      searchRef.current?.select();
    };
    window.addEventListener('keydown', focusSearch);
    return () => window.removeEventListener('keydown', focusSearch);
  }, []);

  // 現在ボード内一致（フィルタも含む）＆ 全ボード横断検索一致（ノード＋エッジラベル）
  const boardMatches = useMemo(
    () =>
      collectBoardSearchMatches(
        board,
        entityMap,
        searchQuery,
        filterRouteTag,
        filterLocation,
        filterKind
      ),
    [board, entityMap, searchQuery, filterRouteTag, filterLocation, filterKind]
  );

  const crossBoardHits = useMemo(
    () => collectCrossBoardSearchMatches(project, searchQuery),
    [project, searchQuery]
  );

  // 巡回ナビの対象リスト（クエリ検索中は全ボード横断ヒット、フィルタのみのときは現在ボード内ヒット）
  const cycleTargets =
    searchQuery.trim() !== '' ? crossBoardHits : boardMatches;

  const hasActiveSearchOrFilter =
    searchQuery.trim() !== '' ||
    filterRouteTag.trim() !== '' ||
    filterLocation.trim() !== '' ||
    filterKind !== '';

  useEffect(() => {
    setHitIndex(0);
  }, [searchQuery, filterRouteTag, filterLocation, filterKind, board.id]);

  useEffect(() => {
    if (showSearchDropdown) {
      activeHit.current?.scrollIntoView({ block: 'nearest' });
    }
  }, [hitIndex, showSearchDropdown]);

  const jumpToHit = (hit: FlowSearchHit) => {
    if (hit.type === 'node') {
      setActiveBoard(hit.boardId, hit.id);
    } else {
      requestFocusEdge(hit.boardId, hit.id);
    }
  };

  const focusHitAt = (index: number) => {
    if (cycleTargets.length === 0) return;
    const normalized =
      ((index % cycleTargets.length) + cycleTargets.length) %
      cycleTargets.length;
    setHitIndex(normalized);
    jumpToHit(cycleTargets[normalized]);
  };

  const hasActiveAnalysis =
    filterEdgeLineStyle !== '' ||
    traceMode !== 'direct' ||
    sketchStyle ||
    Boolean(diffCompareBoardId && diffCompareBoardId !== board.id);

  const groupBoxClass = isLight
    ? 'border-slate-200 bg-slate-100/90'
    : 'border-slate-800 bg-slate-950/80';

  const toolBtnClass = isLight
    ? 'text-slate-700 hover:bg-white hover:text-slate-950 hover:shadow-xs'
    : 'text-slate-200 hover:bg-slate-800 hover:text-white';

  return (
    <header
      className={`flex flex-wrap items-center justify-between gap-2 border-b px-3 py-2 z-20 transition-colors ${
        isLight
          ? 'border-slate-200 bg-white/95 text-slate-800'
          : 'border-slate-800 bg-slate-900/95 text-slate-100'
      }`}
    >
      {/* 左側：戻るボタン＋ノード追加＋接続/範囲選択＋Undo/Redo・整列・最小化・全体表示 */}
      <div className="flex flex-wrap items-center gap-1.5">
        <button
          type="button"
          onClick={onToggleLeft}
          title="左パネルを開閉"
          className={`rounded-lg p-1.5 transition ${toolBtnClass}`}
        >
          <PanelLeft className="h-4 w-4" />
        </button>
        {boardHistory.length > 0 && (
          <button
            type="button"
            onClick={goBackBoard}
            title="ジャンプ前のボードへ戻る"
            className={`mr-0.5 inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition ${
              isLight
                ? 'border-violet-300 bg-violet-50 text-violet-800 hover:bg-violet-100'
                : 'border-violet-500/40 bg-violet-950/50 text-violet-200 hover:bg-violet-900/60'
            }`}
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            戻る
          </button>
        )}

        {/* ノード追加パレット */}
        <div className={`flex items-center gap-0.5 rounded-xl border p-1 ${groupBoxClass}`}>
          {QUICK_NODE_BUTTONS.map((btn) => {
            const Icon = btn.icon;
            return (
              <button
                key={btn.kind}
                type="button"
                onClick={() => addCentered(btn.kind)}
                className={`inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-medium transition ${toolBtnClass}`}
              >
                <Icon
                  className={`h-3.5 w-3.5 ${
                    isLight ? btn.accentLight : btn.accentDark
                  }`}
                />
                <span>{btn.label}</span>
              </button>
            );
          })}

          {/* レーン・時間軸枠メニュー */}
          <div className="relative">
            <button
              type="button"
              onClick={() => setShowLaneMenu((v) => !v)}
              className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-xs font-medium transition ${
                isLight
                  ? 'border-sky-300 bg-sky-50 text-sky-800 hover:bg-sky-100'
                  : 'border-sky-500/30 bg-sky-950/40 text-sky-200 hover:bg-sky-900/50'
              }`}
            >
              <Layers className="h-3.5 w-3.5 text-sky-500" />
              <span>枠/レーン</span>
            </button>

            {showLaneMenu && (
              <div className="theme-surface absolute left-0 top-full mt-2 w-80 rounded-xl border border-slate-700 bg-slate-900 p-3.5 text-slate-100 shadow-2xl z-50 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-slate-50">
                    時間軸・ルート枠（レーン）を追加
                  </span>
                  <button
                    type="button"
                    onClick={() => setShowLaneMenu(false)}
                    className="text-slate-400 hover:text-slate-50"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    addCentered('lane');
                    setShowLaneMenu(false);
                  }}
                  className="w-full rounded-lg border border-slate-700 bg-slate-800 px-3 py-1.5 text-xs font-medium text-slate-100 hover:bg-slate-700 transition"
                >
                  ＋ 単体のグループ枠を1つ配置
                </button>

                <div className="border-t border-slate-800 pt-2.5 space-y-2">
                  <div className="text-[11px] font-semibold text-sky-300">
                    複数レーンを一括整列生成
                  </div>
                  <div className="flex flex-wrap gap-1">
                    {SWIMLANE_PRESETS.map((p) => (
                      <button
                        key={p.label}
                        type="button"
                        onClick={() => setLaneText(p.items)}
                        className="rounded bg-slate-800 px-2 py-0.5 text-[10.5px] text-slate-300 hover:bg-sky-700 hover:text-white transition"
                      >
                        {p.label}
                      </button>
                    ))}
                  </div>

                  <input
                    type="text"
                    value={laneText}
                    onChange={(e) => setLaneText(e.target.value)}
                    placeholder="カンマ区切り (例: Turn 1, Turn 2, Turn 3)"
                    className="w-full rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-xs text-slate-50 outline-none focus:border-sky-500"
                  />

                  <div className="flex items-center gap-2 text-xs">
                    <button
                      type="button"
                      onClick={() => setLaneOrientation('horizontal')}
                      className={`flex-1 rounded-lg border py-1 text-[11px] font-medium ${
                        laneOrientation === 'horizontal'
                          ? 'border-sky-500 bg-sky-950/60 text-sky-200'
                          : 'border-slate-800 bg-slate-950 text-slate-400'
                      }`}
                    >
                      横段（上から下へ進行）
                    </button>
                    <button
                      type="button"
                      onClick={() => setLaneOrientation('vertical')}
                      className={`flex-1 rounded-lg border py-1 text-[11px] font-medium ${
                        laneOrientation === 'vertical'
                          ? 'border-sky-500 bg-sky-950/60 text-sky-200'
                          : 'border-slate-800 bg-slate-950 text-slate-400'
                      }`}
                    >
                      縦列（ルート・章並列）
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      addSwimlaneBatch({
                        titles: laneText.split(/[、,]/),
                        orientation: laneOrientation,
                        color: 'sky',
                      });
                      setShowLaneMenu(false);
                    }}
                    className="w-full rounded-lg bg-sky-600 py-1.5 text-xs font-semibold text-white hover:bg-sky-500 transition"
                  >
                    一括配置する
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* 範囲選択モードボタン */}
        <button
          type="button"
          aria-pressed={selectionMode}
          onClick={() => setSelectionMode(!selectionMode)}
          title="ドラッグで範囲選択し、選択した要素の設定を一律変更できます（ショートカット: S / 通常時は Shift+ドラッグ）"
          className={`inline-flex items-center gap-1 rounded-xl border px-2.5 py-1.5 text-xs font-semibold transition ${
            selectionMode
              ? 'border-indigo-500 bg-indigo-600 text-white shadow-md shadow-indigo-600/30'
              : isLight
              ? 'border-indigo-300 bg-indigo-50 text-indigo-800 hover:bg-indigo-100'
              : 'border-indigo-500/40 bg-indigo-950/40 text-indigo-300 hover:bg-indigo-900/50'
          }`}
        >
          <BoxSelect className="h-3.5 w-3.5" />
          <span>{selectionMode ? '範囲選択中' : '範囲選択'}</span>
        </button>

        {/* クリック接続・切り離しモードボタン */}
        <button
          type="button"
          onClick={() => setConnectMode(!connectMode)}
          title="クリックだけで既存ノード同士を接続・切り離しできるモード"
          className={`inline-flex items-center gap-1 rounded-xl border px-2.5 py-1.5 text-xs font-semibold transition ${
            connectMode
              ? 'border-emerald-500 bg-emerald-600 text-white shadow-md shadow-emerald-600/30'
              : isLight
              ? 'border-emerald-300 bg-emerald-50 text-emerald-800 hover:bg-emerald-100'
              : 'border-emerald-500/40 bg-emerald-950/40 text-emerald-300 hover:bg-emerald-900/50'
          }`}
        >
          <Link2 className="h-3.5 w-3.5" />
          <span>{connectMode ? '接続モード中' : '接続 / 切離'}</span>
        </button>

        {/* Undo/Redo・自動整列・被り解消・一括最小化・全体表示 */}
        <div className={`flex items-center gap-0.5 rounded-xl border p-1 ${groupBoxClass}`}>
          <button
            type="button"
            disabled={!canUndo}
            onClick={undo}
            title="元に戻す (Ctrl+Z)"
            className={`rounded-lg p-1.5 disabled:opacity-30 transition ${toolBtnClass}`}
          >
            <Undo2 className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            disabled={!canRedo}
            onClick={redo}
            title="やり直す (Ctrl+Y)"
            className={`rounded-lg p-1.5 disabled:opacity-30 transition ${toolBtnClass}`}
          >
            <Redo2 className="h-3.5 w-3.5" />
          </button>

          <div
            className={`mx-0.5 h-4 w-px ${
              isLight ? 'bg-slate-300' : 'bg-slate-800'
            }`}
          />

          <Dropdown label="整列">
            <button
              type="button"
              data-close-dropdown="true"
              onClick={() => autoLayoutActiveBoard('TB')}
              title="時間軸が同じノードを同じ行（横一列）に揃え、重ならないよう縦に自動整列します"
              className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-[11.5px] font-medium transition text-slate-100 hover:bg-slate-800"
            >
              <ArrowDownWideNarrow className="h-3.5 w-3.5 text-indigo-400" />
              <span>縦整列 (時間軸)</span>
            </button>

            <button
              type="button"
              data-close-dropdown="true"
              onClick={() => autoLayoutActiveBoard('LR')}
              title="時間軸が同じノードを同じ列（縦一列）に揃え、重ならないよう横に自動整列します"
              className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-[11.5px] font-medium transition text-slate-100 hover:bg-slate-800"
            >
              <ArrowRightFromLine className="h-3.5 w-3.5 text-indigo-400" />
              <span>横整列 (時間軸)</span>
            </button>

            <button
              type="button"
              data-close-dropdown="true"
              onClick={() => void elkLayoutActiveBoard('TB')}
              title="ELKアルゴリズムでレーン階層を維持したままエッジ交差を最小化して縦整列します"
              className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-[11.5px] font-medium transition text-sky-200 hover:bg-slate-800"
            >
              <ArrowDownWideNarrow className="h-3.5 w-3.5 text-sky-400" />
              <span>縦整列 (ELK・交差最小)</span>
            </button>

            <button
              type="button"
              data-close-dropdown="true"
              onClick={() => void elkLayoutActiveBoard('LR')}
              title="ELKアルゴリズムでレーン階層を維持したままエッジ交差を最小化して横整列します"
              className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-[11.5px] font-medium transition text-sky-200 hover:bg-slate-800"
            >
              <ArrowRightFromLine className="h-3.5 w-3.5 text-sky-400" />
              <span>横整列 (ELK・交差最小)</span>
            </button>

            <div className="my-0.5 border-t border-slate-800" />

            <button
              type="button"
              data-close-dropdown="true"
              onClick={resolveOverlapsActiveBoard}
              title="現在の自由配置を維持したまま、重なっているノードだけをすべて離します"
              className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-[11.5px] font-semibold transition text-amber-300 hover:bg-slate-800"
            >
              <LayoutGrid className="h-3.5 w-3.5 text-amber-500" />
              <span>被りを解消</span>
            </button>
          </Dropdown>

          <div
            className={`mx-0.5 h-4 w-px ${
              isLight ? 'bg-slate-300' : 'bg-slate-800'
            }`}
          />

          <button
            type="button"
            onClick={() => setAllNodesMinimized(!allMinimized)}
            title={
              allMinimized
                ? 'すべてのノードを通常表示に展開'
                : 'すべてのノードを最小表示に折りたたむ'
            }
            className={`inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-medium transition ${toolBtnClass}`}
          >
            {allMinimized ? (
              <>
                <Maximize2 className="h-3.5 w-3.5 text-sky-500" />
                <span>全展開</span>
              </>
            ) : (
              <>
                <Minimize2 className="h-3.5 w-3.5 text-sky-500" />
                <span>全最小化</span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={() => fitView({ padding: 0.12, duration: 320, minZoom: 0.05 })}
            title="ボード全体が一画面に収まるように表示を調整します"
            className={`inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-medium transition ${toolBtnClass}`}
          >
            <Maximize className="h-3.5 w-3.5 text-emerald-500" />
            <span>全体表示</span>
          </button>
        </div>
      </div>

      {/* 右側：検索（件数巡回＆エッジ検索対応）・フィルタ・フォーカス・表示/分析・取込・書き出し */}
      <div className="flex flex-wrap items-center gap-1.5">
        {/* 横断検索＆巡回ナビ */}
        <div className="relative">
          <div
            className={`flex items-center gap-1 rounded-lg border px-2 py-1 transition ${
              isLight
                ? 'border-slate-300 bg-slate-50 focus-within:border-indigo-400'
                : 'border-slate-700 bg-slate-950 focus-within:border-indigo-400'
            }`}
          >
            <Search className="h-3.5 w-3.5 shrink-0 text-slate-400" />
            <input
              type="text"
              ref={searchRef}
              value={searchQuery}
              onCompositionStart={() => {
                isComposingRef.current = true;
              }}
              onCompositionEnd={() => {
                isComposingRef.current = false;
              }}
              onKeyDown={(e) => {
                if (isComposingRef.current || e.nativeEvent.isComposing) return;
                if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
                  e.preventDefault();
                  setHitIndex((i) =>
                    Math.max(
                      0,
                      Math.min(
                        cycleTargets.length - 1,
                        i + (e.key === 'ArrowDown' ? 1 : -1)
                      )
                    )
                  );
                } else if (e.key === 'Enter') {
                  e.preventDefault();
                  if (cycleTargets.length > 0) {
                    focusHitAt(e.shiftKey ? hitIndex - 1 : hitIndex + 1);
                  }
                } else if (e.key === 'Escape') {
                  e.preventDefault();
                  setShowSearchDropdown(false);
                  e.currentTarget.blur();
                }
              }}
              onFocus={() => setShowSearchDropdown(true)}
              onBlur={() => setShowSearchDropdown(false)}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                setShowSearchDropdown(true);
              }}
              placeholder="検索 (Ctrl+F / 線も対応)..."
              title="シーン・場所・時間・登場名簿・選択肢ラベルを検索（Enterで次へ / Shift+Enterで前へ）"
              className={`w-32 bg-transparent text-xs outline-none transition focus:w-40 placeholder:text-slate-400 ${
                isLight ? 'text-slate-900' : 'text-white'
              }`}
            />

            {hasActiveSearchOrFilter && (
              <div className="flex items-center gap-0.5 shrink-0">
                <span
                  className={`px-1 text-[10.5px] font-semibold tabular-nums ${
                    cycleTargets.length > 0
                      ? isLight
                        ? 'text-indigo-700'
                        : 'text-indigo-300'
                      : isLight
                      ? 'text-rose-600'
                      : 'text-rose-400'
                  }`}
                >
                  {cycleTargets.length > 0
                    ? `${Math.min(hitIndex + 1, cycleTargets.length)} / ${cycleTargets.length}`
                    : '0件'}
                </span>
                {cycleTargets.length > 0 && (
                  <>
                    <button
                      type="button"
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => focusHitAt(hitIndex - 1)}
                      title="前の一致へ (Shift+Enter)"
                      className={`rounded p-0.5 transition ${
                        isLight
                          ? 'text-slate-500 hover:bg-slate-200 hover:text-slate-900'
                          : 'text-slate-400 hover:bg-slate-800 hover:text-white'
                      }`}
                    >
                      <ChevronUp className="h-3 w-3" />
                    </button>
                    <button
                      type="button"
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => focusHitAt(hitIndex + 1)}
                      title="次の一致へ (Enter)"
                      className={`rounded p-0.5 transition ${
                        isLight
                          ? 'text-slate-500 hover:bg-slate-200 hover:text-slate-900'
                          : 'text-slate-400 hover:bg-slate-800 hover:text-white'
                      }`}
                    >
                      <ChevronDown className="h-3 w-3" />
                    </button>
                  </>
                )}
              </div>
            )}

            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="text-slate-400 hover:text-slate-600"
              >
                <X className="h-3 w-3" />
              </button>
            )}
          </div>

          {showSearchDropdown && searchQuery.trim() !== '' && (
            <div className="theme-surface absolute right-0 top-full mt-1.5 w-80 rounded-xl border border-slate-700 bg-slate-900 p-2 text-slate-100 shadow-2xl z-50 max-h-72 overflow-y-auto">
              <div className="px-2 py-1 text-[10.5px] font-semibold text-slate-400">
                全ルート検索結果（ノード・選択肢線: {crossBoardHits.length}件）
              </div>
              {crossBoardHits.length === 0 ? (
                <div className="px-2 py-3 text-center text-xs text-slate-500">
                  一致するノード・接続線が見つかりません
                </div>
              ) : (
                crossBoardHits.map((hit, i) => (
                  <button
                    ref={i === hitIndex ? activeHit : undefined}
                    style={
                      i === hitIndex
                        ? { backgroundColor: 'rgba(56,189,248,0.25)' }
                        : undefined
                    }
                    key={`${hit.boardId}_${hit.type}_${hit.id}`}
                    type="button"
                    onMouseDown={() => jumpToHit(hit)}
                    className="flex w-full flex-col rounded-lg px-2.5 py-1.5 text-left hover:bg-slate-800 transition"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="truncate text-xs font-semibold text-slate-50">
                        {hit.title}
                      </span>
                      <span className="shrink-0 rounded bg-indigo-950 px-1.5 py-0.5 text-[10px] text-indigo-300">
                        {hit.boardName}
                      </span>
                    </div>
                    {hit.subtitle && (
                      <div className="text-[10.5px] text-slate-400 truncate">
                        {hit.subtitle}
                      </div>
                    )}
                  </button>
                ))
              )}
            </div>
          )}
        </div>

        {/* 種別絞り込みセレクト */}
        <select
          value={filterKind}
          onChange={(e) => setFilterKind(e.target.value as FlowNodeKind | '')}
          title="ノード種別で絞り込み"
          className={`max-w-[88px] rounded-lg border px-2 py-1 text-xs outline-none ${
            isLight
              ? 'border-slate-300 bg-white text-slate-800'
              : 'border-slate-700 bg-slate-950 text-slate-200'
          }`}
        >
          <option value="">全種別</option>
          {(
            ['start', 'scene', 'branch', 'condition', 'portal', 'ending', 'note'] as const
          ).map((k) => (
            <option key={k} value={k}>
              {NODE_KIND_META[k].label.split(' ')[0]}
            </option>
          ))}
        </select>

        {/* ルートタグ＆場所絞り込み */}
        {(boardFilters.routes.length > 1 || filterRouteTag) && (
          <select
            value={filterRouteTag}
            onChange={(e) => setFilterRouteTag(e.target.value)}
            className={`max-w-[100px] rounded-lg border px-2 py-1 text-xs outline-none focus:border-indigo-500 ${
              isLight
                ? 'border-slate-300 bg-white text-slate-800'
                : 'border-slate-700 bg-slate-950 text-slate-200'
            }`}
          >
            <option value="">全タグ</option>
            {filterRouteTag && !boardFilters.routes.includes(filterRouteTag) && (
              <option value={filterRouteTag}>{hasSpoilers ? '???' : filterRouteTag}</option>
            )}
            {boardFilters.routes.map((r) => (
              <option key={r} value={r}>
                {r}
              </option>
            ))}
          </select>
        )}

        {(boardFilters.locations.length > 1 || filterLocation) && (
          <select
            value={filterLocation}
            onChange={(e) => setFilterLocation(e.target.value)}
            className={`max-w-[105px] rounded-lg border px-2 py-1 text-xs outline-none focus:border-emerald-500 ${
              isLight
                ? 'border-slate-300 bg-white text-slate-800'
                : 'border-slate-700 bg-slate-950 text-slate-200'
            }`}
          >
            <option value="">全場所</option>
            {filterLocation && !boardFilters.locations.includes(filterLocation) && (
              <option value={filterLocation}>{hasSpoilers ? '???' : filterLocation}</option>
            )}
            {boardFilters.locations.map((loc) => (
              <option key={loc} value={loc}>
                {loc}
              </option>
            ))}
          </select>
        )}

        {/* ホバー＆選択フォーカス切替ボタン */}
        <button
          type="button"
          onClick={() => setUi({ focusHighlight: !focusHighlight })}
          title="ノードや接続線をホバー／選択したとき、つながる経路だけを強調表示する"
          className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1.5 text-xs font-medium transition ${
            focusHighlight
              ? isLight
                ? 'border-indigo-300 bg-indigo-50 text-indigo-700'
                : 'border-indigo-500/50 bg-indigo-500/20 text-indigo-200'
              : isLight
              ? 'border-slate-300 bg-slate-100 text-slate-700 hover:bg-slate-200'
              : 'border-slate-700 bg-slate-800/90 text-slate-300 hover:bg-slate-700'
          }`}
        >
          <Eye className="h-3.5 w-3.5" />
          <span className="hidden 2xl:inline">
            フォーカス
            {focusHighlight && traceMode === 'hop2'
              ? '(2次)'
              : focusHighlight && traceMode === 'all'
              ? '(全体)'
              : ''}
          </span>
        </button>

        {/* ネタバレ保護メニュー */}
        {cardNodes.length > 0 && (
          <Dropdown label={hasSpoilers ? 'ネタバレ ●' : 'ネタバレ'}>
            <div className="flex flex-wrap items-center gap-1 whitespace-nowrap text-xs">
              開始以外：
              {[
                {
                  label: '非表示',
                  fold: true,
                  mask: false,
                  title: '開始より先を隠します（開始につながらないカードは伏せ字）',
                },
                { label: '伏せ字', fold: false, mask: true },
                { label: '両方', fold: true, mask: true },
              ].map(({ label, fold, mask, title }) => (
                <button
                  key={label}
                  type="button"
                  data-close-dropdown="true"
                  disabled={fold && !hasStart}
                  title={fold && !hasStart ? '開始ノードがありません' : title}
                  onClick={() =>
                    applySpoilerChange((nodes, edges) =>
                      spoilExceptStart(nodes, edges, { fold, mask })
                    )
                  }
                  className="rounded-lg border border-indigo-500 px-2 py-1 text-indigo-200 disabled:opacity-50"
                >
                  {label}
                </button>
              ))}
            </div>
            {hasSpoilers && (
              <button
                type="button"
                data-close-dropdown="true"
                onClick={() =>
                  setSpoiler(
                    cardNodes.map((n) => n.id),
                    { branchCollapsed: false, spoilerMasked: false }
                  )
                }
                className="rounded-lg border border-indigo-500 px-2 py-1 text-xs text-indigo-200"
              >
                すべて解除（非表示 {hidden.size}件・伏せ字 {maskedCount}件）
              </button>
            )}
          </Dropdown>
        )}

        {/* 表示・分析メニュー（テーマ・トレース深度・線種フィルタ・差分比較・手描き風・各種設定） */}
        <Dropdown
          closeOnButtonClick
          hasBadge={hasActiveAnalysis}
          label={
            <span className="inline-flex items-center gap-1">
              <Filter className="h-3.5 w-3.5 text-violet-400" />
              <span>表示・分析</span>
            </span>
          }
        >
          <div className="w-68 space-y-3">
            <div className="flex items-center justify-between">
              <span className="font-bold">画面テーマ・表示設定</span>
              {hasActiveAnalysis && (
                <button
                  type="button"
                  onClick={() => {
                    setFilterEdgeLineStyle('');
                    useFlowStore.setState({ traceMode: 'direct' });
                    setDiffCompareBoardId(null);
                    setUi({ sketchStyle: false });
                  }}
                  className="text-[11px] text-indigo-400 hover:underline"
                >
                  分析リセット
                </button>
              )}
            </div>

            {/* 背景テーマ切替 */}
            <div
              className="grid grid-cols-3 rounded-xl border border-slate-700 bg-slate-950 p-0.5"
              title="背景・画面テーマを切り替え"
            >
              {THEME_OPTIONS.map((opt) => {
                const Icon = opt.icon;
                const active = uiTheme === opt.mode;
                return (
                  <button
                    key={opt.mode}
                    type="button"
                    onClick={() => setUiTheme(opt.mode)}
                    className={`inline-flex items-center justify-center gap-1 rounded-lg px-2 py-1 text-[11px] font-semibold transition ${
                      active
                        ? 'bg-indigo-600 text-white shadow-xs'
                        : 'text-slate-300 hover:text-slate-100'
                    }`}
                  >
                    <Icon className="h-3 w-3" />
                    <span>{opt.label}</span>
                  </button>
                );
              })}
            </div>

            {/* トレース到達範囲 */}
            <div className="space-y-1">
              <label className="text-[11px] font-semibold text-slate-400">
                経路フォーカスの到達範囲
              </label>
              <div className="grid grid-cols-3 gap-1">
                {(
                  [
                    ['direct', '1次 (直接)'],
                    ['hop2', '2次 (2歩先)'],
                    ['all', '全体トレース'],
                  ] as const
                ).map(([mode, lbl]) => (
                  <button
                    key={mode}
                    type="button"
                    onClick={() => useFlowStore.setState({ traceMode: mode })}
                    className={`rounded-lg border py-1 text-[10.5px] font-semibold transition ${
                      traceMode === mode
                        ? 'border-indigo-500 bg-indigo-600 text-white'
                        : 'border-slate-700 bg-slate-950 text-slate-300 hover:bg-slate-800'
                    }`}
                  >
                    {lbl}
                  </button>
                ))}
              </div>
            </div>

            {/* 接続線スタイル絞り込み */}
            <div className="space-y-1">
              <label className="text-[11px] font-semibold text-slate-400">
                接続線の種類で絞り込み
              </label>
              <select
                value={filterEdgeLineStyle}
                onChange={(e) =>
                  setFilterEdgeLineStyle(e.target.value as EdgeLineStyle | '')
                }
                className="w-full rounded-lg border border-slate-700 bg-slate-950 px-2 py-1.5 text-xs text-slate-200 outline-none"
              >
                <option value="">すべての接続線を表示</option>
                <option value="solid">実線（通常遷移）のみ</option>
                <option value="dashed">破線（条件・補足）のみ</option>
                <option value="thick">太線（重要ルート）のみ</option>
              </select>
            </div>

            {/* ボード間差分比較 */}
            {project.boards.length >= 2 && (
              <div className="space-y-1 border-t border-slate-800 pt-2.5">
                <label className="flex items-center gap-1 text-[11px] font-semibold text-slate-400">
                  <GitCompare className="h-3.5 w-3.5 text-emerald-400" />
                  別ボードとの変化（差分）比較
                </label>
                <select
                  value={diffCompareBoardId ?? ''}
                  onChange={(e) => setDiffCompareBoardId(e.target.value || null)}
                  className="w-full rounded-lg border border-slate-700 bg-slate-950 px-2 py-1.5 text-xs text-slate-200 outline-none"
                >
                  <option value="">差分比較なし</option>
                  {project.boards
                    .filter((b) => b.id !== board.id)
                    .map((b) => (
                      <option key={b.id} value={b.id}>
                        比較元: {b.name}
                      </option>
                    ))}
                </select>
              </div>
            )}

            {/* 手描き風スタイル & LOD */}
            <div className="space-y-2 border-t border-slate-800 pt-2.5">
              <label className="flex items-center justify-between cursor-pointer">
                <span className="inline-flex items-center gap-1.5 font-semibold">
                  <PenTool className="h-3.5 w-3.5 text-amber-400" />
                  手描き風（Sketch）スタイル
                </span>
                <input
                  type="checkbox"
                  checked={sketchStyle}
                  onChange={(e) => setUi({ sketchStyle: e.target.checked })}
                />
              </label>

              <label className="flex items-center justify-between cursor-pointer">
                <span className="font-medium text-slate-300">
                  縮小時の簡易表示（LOD）
                </span>
                <input
                  type="checkbox"
                  checked={lod}
                  onChange={(e) => setUi({ lod: e.target.checked })}
                />
              </label>
            </div>

            {/* 設定・ショートカットボタン */}
            <div className="grid grid-cols-2 gap-1.5 border-t border-slate-800 pt-2.5">
              <button
                type="button"
                data-close-dropdown="true"
                onClick={onOpenDefaultsSettings}
                className="inline-flex items-center justify-center gap-1 rounded-lg border border-slate-700 bg-slate-800 px-2 py-1.5 text-[11px] font-medium text-slate-100 hover:bg-slate-700"
              >
                <Settings className="h-3.5 w-3.5 text-indigo-400" />
                デフォルト設定
              </button>
              <button
                type="button"
                data-close-dropdown="true"
                onClick={() => useFlowStore.setState({ showHelp: true })}
                className="inline-flex items-center justify-center gap-1 rounded-lg border border-slate-700 bg-slate-800 px-2 py-1.5 text-[11px] font-medium text-slate-100 hover:bg-slate-700"
              >
                ショートカット
              </button>
            </div>
          </div>
        </Dropdown>

        {/* セーブ / ロード強調 */}
        <button
          type="button"
          aria-pressed={saveFocus}
          onClick={toggleSaveFocus}
          title="セーブポイント設定済みのカードのみを強調表示"
          className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1.5 text-xs font-medium transition ${
            saveFocus
              ? 'border-rose-600 bg-rose-600 text-white'
              : isLight
              ? 'border-slate-300 bg-slate-100 text-slate-800 hover:bg-slate-200'
              : 'border-slate-700 bg-slate-800/90 text-slate-200 hover:bg-slate-700'
          }`}
        >
          <Save className="h-3.5 w-3.5" />
          <span className="hidden xl:inline">セーブ</span>
        </button>
        <button
          type="button"
          aria-pressed={loadFocus}
          onClick={toggleLoadFocus}
          title="ロードポイント設定済みのカードのみを強調表示"
          className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1.5 text-xs font-medium transition ${
            loadFocus
              ? 'border-sky-600 bg-sky-600 text-white'
              : isLight
              ? 'border-slate-300 bg-slate-100 text-slate-800 hover:bg-slate-200'
              : 'border-slate-700 bg-slate-800/90 text-slate-200 hover:bg-slate-700'
          }`}
        >
          <FolderOpen className="h-3.5 w-3.5" />
          <span className="hidden xl:inline">ロード</span>
        </button>

        <button
          type="button"
          onClick={onOpenPlaytest}
          title="選択肢をクリックして分岐・別ルート遷移・フラグ回収を簡易テストプレイします"
          className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition ${
            isLight
              ? 'border-emerald-300 bg-emerald-50 text-emerald-800 hover:bg-emerald-100'
              : 'border-emerald-500/40 bg-emerald-950/40 text-emerald-300 hover:bg-emerald-900/50'
          }`}
        >
          <PlayCircle className="h-3.5 w-3.5" />
          <span className="hidden lg:inline">テストプレイ</span>
        </button>

        <button
          type="button"
          onClick={onOpenQuickImport}
          title="D2風テキスト一括生成・Mermaid・CSV・Obsidian Canvas・埋め込み画像から読み込み"
          className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition ${
            isLight
              ? 'border-indigo-300 bg-indigo-50 text-indigo-800 hover:bg-indigo-100'
              : 'border-indigo-500/40 bg-indigo-500/15 text-indigo-200 hover:bg-indigo-500/25'
          }`}
        >
          <Upload className="h-3.5 w-3.5 text-indigo-500" />
          <span>取込・一括</span>
        </button>

        <button
          type="button"
          onClick={onOpenCustomFields}
          title="プロジェクト軸名称・カスタム設定項目を編集"
          className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition ${
            isLight
              ? 'border-slate-300 bg-slate-100 text-slate-800 hover:bg-slate-200'
              : 'border-slate-700 bg-slate-800/90 text-slate-200 hover:bg-slate-700'
          }`}
        >
          <SlidersHorizontal className="h-3.5 w-3.5 text-indigo-500" />
          <span>項目設定</span>
        </button>

        <button
          type="button"
          onClick={onOpenExport}
          title="画像(PNG/SVG)・Markdown・DOT・D2・Canvas・CSV・統合互換JSON書き出し"
          className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white shadow-sm hover:bg-emerald-500 transition"
        >
          <Download className="h-3.5 w-3.5" />
          <span>書き出し</span>
        </button>

        <button
          type="button"
          onClick={onToggleRight}
          title="右パネルを開閉"
          className={`rounded-lg p-1.5 transition ${toolBtnClass}`}
        >
          <PanelRight className="h-4 w-4" />
        </button>
      </div>
    </header>
  );
};
