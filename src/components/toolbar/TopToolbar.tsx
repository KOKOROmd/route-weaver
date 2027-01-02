import { useDismiss } from '../common/useDismiss';
import { getHiddenNodeIds, spoilExceptStart } from '../../utils/spoiler';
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
  PlayCircle,
  Undo2,
  Redo2,
  ArrowDownWideNarrow,
  ArrowRightFromLine,
  LayoutGrid,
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
  AlertTriangle,
  Plus,
  X,
} from 'lucide-react';
import { useFlowStore } from '../../store/useFlowStore';
import type {
  EdgeLineStyle,
  FlowNodeKind,
  UiThemeMode,
} from '../../types/flowchart';
import { ACCENT_COLORS, NODE_KIND_META, UI_THEMES } from '../../utils/colors';

interface TopToolbarProps {
  onToggleLeft: () => void;
  onToggleRight: () => void;
  onOpenCustomFields: () => void;
  onOpenDefaultsSettings: () => void;
  onOpenExport: () => void;
  onOpenQuickImport: () => void;
  onOpenPlaytest: () => void;
}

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
  align = 'right',
  buttonClassName,
  children,
  closeOnButtonClick = true,
}: {
  label: React.ReactNode;
  hasBadge?: boolean;
  align?: 'left' | 'right';
  buttonClassName?: string;
  children: React.ReactNode;
  closeOnButtonClick?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useDismiss(ref, () => setOpen(false));
  return (
    <div className="relative shrink-0" ref={open ? ref : null}>
      <button
        type="button"
        className={
          buttonClassName ??
          'inline-flex items-center gap-1 rounded-lg border px-2 py-1.5 text-xs font-medium transition'
        }
        aria-expanded={open}
        onClick={() => setOpen(!open)}
      >
        {label}
        {hasBadge && <span className="h-1.5 w-1.5 rounded-full bg-violet-500" />}
        <span className="opacity-70">▾</span>
      </button>
      {open && (
        <div
          className={`theme-surface absolute ${
            align === 'left' ? 'left-0' : 'right-0'
          } top-full z-50 mt-1 flex max-h-[75vh] w-max max-w-[92vw] flex-col gap-1.5 overflow-auto rounded-xl border border-slate-700 bg-slate-900 p-3 text-xs text-slate-100 shadow-2xl`}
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
  const showInspectMarkers = useFlowStore((s) => s.ui.showInspectMarkers);
  const setUi = useFlowStore((s) => s.setUi);
  const saveFocus = useFlowStore((s) => s.saveFocus);
  const toggleSaveFocus = useFlowStore((s) => s.toggleSaveFocus);
  const loadFocus = useFlowStore((s) => s.loadFocus);
  const toggleLoadFocus = useFlowStore((s) => s.toggleLoadFocus);
  const uiTheme = useFlowStore((s) => s.uiTheme);
  const setUiTheme = useFlowStore((s) => s.setUiTheme);
  const isLight = UI_THEMES[uiTheme].isLight;
  const { fitView } = useReactFlow();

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
  const traceMode = useFlowStore((s) => s.traceMode);
  const addBoard = useFlowStore((s) => s.addBoard);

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

  const [quickBoardName, setQuickBoardName] = useState('');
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

  const groupedBoards = useMemo(() => {
    const groups: { category: string; items: typeof project.boards }[] = [];
    const map = new Map<string, typeof project.boards>();
    for (const b of project.boards) {
      const cat = b.category || '未分類';
      if (!map.has(cat)) {
        const arr: typeof project.boards = [];
        map.set(cat, arr);
        groups.push({ category: cat, items: arr });
      }
      map.get(cat)!.push(b);
    }
    return groups;
  }, [project.boards]);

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

  const cycleTargets =
    searchQuery.trim() !== '' ? crossBoardHits : boardMatches;

  const activeFilterCount =
    (filterKind ? 1 : 0) +
    (filterRouteTag ? 1 : 0) +
    (filterLocation ? 1 : 0) +
    (saveFocus ? 1 : 0) +
    (loadFocus ? 1 : 0);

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
    showInspectMarkers ||
    Boolean(diffCompareBoardId && diffCompareBoardId !== board.id);

  const groupBoxClass = isLight
    ? 'border-slate-200 bg-slate-100/90'
    : 'border-slate-800 bg-slate-950/80';

  const toolBtnClass = isLight
    ? 'text-slate-700 hover:bg-white hover:text-slate-950 hover:shadow-xs'
    : 'text-slate-200 hover:bg-slate-800 hover:text-white';

  const boardColorHex = ACCENT_COLORS[board.color]?.hex ?? '#6366f1';

  return (
    <header
      className={`flex flex-wrap items-center justify-between gap-2 border-b px-3 py-1.5 z-20 transition-colors ${
        isLight
          ? 'border-slate-200 bg-white/95 text-slate-800'
          : 'border-slate-800 bg-slate-900/95 text-slate-100'
      }`}
    >
      {/* 左側：パネル開閉＋戻る＋現在ボードスイッチャー＋Undo/Redo・整列・最小化・全体表示 */}
      <div className="flex flex-wrap items-center gap-1.5 min-w-0">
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
            className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-xs font-semibold transition ${
              isLight
                ? 'border-violet-300 bg-violet-50 text-violet-800 hover:bg-violet-100'
                : 'border-violet-500/40 bg-violet-950/50 text-violet-200 hover:bg-violet-900/60'
            }`}
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            戻る
          </button>
        )}

        {/* 現在ボード名 ＆ クイックスイッチャー */}
        <Dropdown
          align="left"
          buttonClassName={`inline-flex max-w-[220px] items-center gap-1.5 rounded-xl border px-2.5 py-1.5 text-xs font-bold transition ${
            isLight
              ? 'border-slate-200 bg-slate-50 text-slate-900 hover:border-indigo-300 hover:bg-white'
              : 'border-slate-700/90 bg-slate-950/90 text-slate-100 hover:border-indigo-500/60 hover:bg-slate-800'
          }`}
          label={
            <>
              <span
                style={{ backgroundColor: boardColorHex }}
                className="h-2.5 w-2.5 shrink-0 rounded-full"
              />
              <span className="truncate">{board.name}</span>
            </>
          }
        >
          <div className="w-64 space-y-2.5">
            <div className="flex items-center justify-between text-[11px] text-slate-400">
              <span className="font-semibold">ルート / 話数を切り替え</span>
              <span>全 {project.boards.length} 件</span>
            </div>

            <div className="max-h-60 space-y-2 overflow-y-auto pr-0.5">
              {groupedBoards.map((group) => (
                <div key={group.category} className="space-y-0.5">
                  <div className="px-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                    {group.category}
                  </div>
                  {group.items.map((b) => {
                    const active = b.id === board.id;
                    const hex = ACCENT_COLORS[b.color]?.hex ?? '#6366f1';
                    const cnt = b.nodes.filter((n) => n.data.kind !== 'lane').length;
                    return (
                      <button
                        key={b.id}
                        type="button"
                        data-close-dropdown="true"
                        onClick={() => setActiveBoard(b.id)}
                        className={`flex w-full items-center justify-between gap-2 rounded-lg px-2 py-1.5 text-left text-xs transition ${
                          active
                            ? 'bg-indigo-600 font-bold text-white'
                            : 'text-slate-200 hover:bg-slate-800'
                        }`}
                      >
                        <span className="flex min-w-0 items-center gap-2">
                          <span
                            style={{ backgroundColor: hex }}
                            className="h-2 w-2 shrink-0 rounded-full"
                          />
                          <span className="truncate">{b.name}</span>
                        </span>
                        <span className="shrink-0 text-[10px] opacity-75">
                          {cnt}
                        </span>
                      </button>
                    );
                  })}
                </div>
              ))}
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!quickBoardName.trim()) return;
                addBoard({
                  name: quickBoardName.trim(),
                  category: board.category || '個別ルート',
                  color: 'sky',
                });
                setQuickBoardName('');
              }}
              className="flex gap-1 border-t border-slate-800 pt-2"
            >
              <input
                type="text"
                value={quickBoardName}
                onChange={(e) => setQuickBoardName(e.target.value)}
                placeholder="新規ルート名を入力..."
                className="min-w-0 flex-1 rounded-lg border border-slate-700 bg-slate-950 px-2 py-1 text-xs text-slate-100 outline-none focus:border-indigo-500"
              />
              <button
                type="submit"
                disabled={!quickBoardName.trim()}
                className="inline-flex shrink-0 items-center gap-0.5 rounded-lg bg-indigo-600 px-2 py-1 text-[11px] font-semibold text-white hover:bg-indigo-500 disabled:opacity-40"
              >
                <Plus className="h-3 w-3" />
                追加
              </button>
            </form>
          </div>
        </Dropdown>

        {/* Undo/Redo・自動整列・一括最小化・全体表示 */}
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

          <Dropdown align="left" label="整列">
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
                <span className="hidden xl:inline">全展開</span>
              </>
            ) : (
              <>
                <Minimize2 className="h-3.5 w-3.5 text-sky-500" />
                <span className="hidden xl:inline">全最小化</span>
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
            <span className="hidden xl:inline">全体表示</span>
          </button>
        </div>
      </div>

      {/* 右側：検索＋集約絞り込み＋フォーカス＋ネタバレ＋表示/分析＋プレイ＋入出力 */}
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
              className={`w-36 bg-transparent text-xs outline-none transition focus:w-48 placeholder:text-slate-400 ${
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

        {/* 集約「絞り込み」ドロップダウン（種別・タグ・場所・セーブ/ロード） */}
        <Dropdown
          closeOnButtonClick={false}
          buttonClassName={`inline-flex items-center gap-1 rounded-lg border px-2 py-1.5 text-xs font-medium transition ${
            activeFilterCount > 0
              ? isLight
                ? 'border-indigo-300 bg-indigo-50 text-indigo-800'
                : 'border-indigo-500/50 bg-indigo-500/20 text-indigo-200'
              : isLight
              ? 'border-slate-300 bg-white text-slate-700 hover:bg-slate-100'
              : 'border-slate-700 bg-slate-800/90 text-slate-200 hover:bg-slate-700'
          }`}
          label={
            <>
              <Filter className="h-3.5 w-3.5 text-indigo-400" />
              <span>絞り込み</span>
              {activeFilterCount > 0 && (
                <span className="rounded-full bg-indigo-600 px-1.5 py-0.2 text-[10px] font-bold text-white">
                  {activeFilterCount}
                </span>
              )}
            </>
          }
        >
          <div className="w-60 space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="font-bold">カードの絞り込み・強調</span>
              {activeFilterCount > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    setFilterKind('');
                    setFilterRouteTag('');
                    setFilterLocation('');
                    if (saveFocus) toggleSaveFocus();
                    if (loadFocus) toggleLoadFocus();
                  }}
                  className="text-[11px] font-semibold text-indigo-400 hover:underline"
                >
                  すべて解除
                </button>
              )}
            </div>

            <div className="space-y-1">
              <label className="text-[10.5px] font-semibold text-slate-400">
                ノード種別
              </label>
              <select
                value={filterKind}
                onChange={(e) => setFilterKind(e.target.value as FlowNodeKind | '')}
                className="w-full rounded-lg border border-slate-700 bg-slate-950 px-2 py-1.5 text-xs text-slate-200 outline-none"
              >
                <option value="">すべての種別</option>
                {(
                  ['start', 'scene', 'branch', 'condition', 'portal', 'ending', 'note'] as const
                ).map((k) => (
                  <option key={k} value={k}>
                    {NODE_KIND_META[k].label}
                  </option>
                ))}
              </select>
            </div>

            {(boardFilters.routes.length > 0 || filterRouteTag) && (
              <div className="space-y-1">
                <label className="text-[10.5px] font-semibold text-slate-400">
                  ルート区分タグ
                </label>
                <select
                  value={filterRouteTag}
                  onChange={(e) => setFilterRouteTag(e.target.value)}
                  className="w-full rounded-lg border border-slate-700 bg-slate-950 px-2 py-1.5 text-xs text-slate-200 outline-none"
                >
                  <option value="">すべてのタグ</option>
                  {filterRouteTag && !boardFilters.routes.includes(filterRouteTag) && (
                    <option value={filterRouteTag}>
                      {hasSpoilers ? '???' : filterRouteTag}
                    </option>
                  )}
                  {boardFilters.routes.map((r) => (
                    <option key={r} value={r}>
                      {r}
                    </option>
                  ))}
                </select>
              </div>
            )}

            {(boardFilters.locations.length > 0 || filterLocation) && (
              <div className="space-y-1">
                <label className="text-[10.5px] font-semibold text-slate-400">
                  {project.locationAxisLabel}
                </label>
                <select
                  value={filterLocation}
                  onChange={(e) => setFilterLocation(e.target.value)}
                  className="w-full rounded-lg border border-slate-700 bg-slate-950 px-2 py-1.5 text-xs text-slate-200 outline-none"
                >
                  <option value="">すべての場所</option>
                  {filterLocation && !boardFilters.locations.includes(filterLocation) && (
                    <option value={filterLocation}>
                      {hasSpoilers ? '???' : filterLocation}
                    </option>
                  )}
                  {boardFilters.locations.map((loc) => (
                    <option key={loc} value={loc}>
                      {loc}
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div className="grid grid-cols-2 gap-1.5 border-t border-slate-800 pt-2">
              <button
                type="button"
                aria-pressed={saveFocus}
                onClick={toggleSaveFocus}
                className={`inline-flex items-center justify-center gap-1 rounded-lg border py-1.5 text-[11px] font-semibold transition ${
                  saveFocus
                    ? 'border-rose-500 bg-rose-600 text-white'
                    : 'border-slate-700 bg-slate-950 text-slate-300 hover:bg-slate-800'
                }`}
              >
                <Save className="h-3 w-3" />
                <span>SAVEのみ</span>
              </button>
              <button
                type="button"
                aria-pressed={loadFocus}
                onClick={toggleLoadFocus}
                className={`inline-flex items-center justify-center gap-1 rounded-lg border py-1.5 text-[11px] font-semibold transition ${
                  loadFocus
                    ? 'border-sky-500 bg-sky-600 text-white'
                    : 'border-slate-700 bg-slate-950 text-slate-300 hover:bg-slate-800'
                }`}
              >
                <FolderOpen className="h-3 w-3" />
                <span>LOADのみ</span>
              </button>
            </div>
          </div>
        </Dropdown>

        {/* アクティブな絞り込みチップ（適用中のみコンパクト表示・ワンクリック解除） */}
        {filterKind && (
          <button
            type="button"
            onClick={() => setFilterKind('')}
            title="種別フィルタを解除"
            className="inline-flex items-center gap-1 rounded-full bg-indigo-500/20 px-2 py-0.5 text-[10.5px] font-semibold text-indigo-400 hover:bg-indigo-500/30"
          >
            <span>{NODE_KIND_META[filterKind].label.split(' ')[0]}</span>
            <X className="h-2.5 w-2.5" />
          </button>
        )}
        {filterRouteTag && (
          <button
            type="button"
            onClick={() => setFilterRouteTag('')}
            title="ルートタグフィルタを解除"
            className="inline-flex max-w-[110px] items-center gap-1 rounded-full bg-violet-500/20 px-2 py-0.5 text-[10.5px] font-semibold text-violet-400 hover:bg-violet-500/30"
          >
            <span className="truncate">{hasSpoilers ? '???' : filterRouteTag}</span>
            <X className="h-2.5 w-2.5 shrink-0" />
          </button>
        )}
        {filterLocation && (
          <button
            type="button"
            onClick={() => setFilterLocation('')}
            title="場所フィルタを解除"
            className="inline-flex max-w-[110px] items-center gap-1 rounded-full bg-emerald-500/20 px-2 py-0.5 text-[10.5px] font-semibold text-emerald-400 hover:bg-emerald-500/30"
          >
            <span className="truncate">{hasSpoilers ? '???' : filterLocation}</span>
            <X className="h-2.5 w-2.5 shrink-0" />
          </button>
        )}
        {saveFocus && (
          <button
            type="button"
            onClick={toggleSaveFocus}
            title="SAVE強調を解除"
            className="inline-flex items-center gap-1 rounded-full bg-rose-600 px-2 py-0.5 text-[10.5px] font-bold text-white"
          >
            <span>SAVE</span>
            <X className="h-2.5 w-2.5" />
          </button>
        )}
        {loadFocus && (
          <button
            type="button"
            onClick={toggleLoadFocus}
            title="LOAD強調を解除"
            className="inline-flex items-center gap-1 rounded-full bg-sky-600 px-2 py-0.5 text-[10.5px] font-bold text-white"
          >
            <span>LOAD</span>
            <X className="h-2.5 w-2.5" />
          </button>
        )}

        {/* ホバー＆選択フォーカス切替ボタン */}
        <button
          type="button"
          onClick={() => setUi({ focusHighlight: !focusHighlight })}
          title="ノードや接続線をホバー／選択したとき、流入元（紫）と分岐先（水色）を色分け強調します"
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

        {/* 表示・分析メニュー */}
        <Dropdown
          closeOnButtonClick
          hasBadge={hasActiveAnalysis}
          label={
            <span className="inline-flex items-center gap-1">
              <SlidersHorizontal className="h-3.5 w-3.5 text-violet-400" />
              <span>表示・分析</span>
            </span>
          }
        >
          <div className="w-72 space-y-3">
            <div className="flex items-center justify-between">
              <span className="font-bold">画面テーマ・表示設定</span>
              {hasActiveAnalysis && (
                <button
                  type="button"
                  onClick={() => {
                    setFilterEdgeLineStyle('');
                    useFlowStore.setState({ traceMode: 'direct' });
                    setDiffCompareBoardId(null);
                    setUi({ sketchStyle: false, showInspectMarkers: false });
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

            {/* トレース到達範囲 + 2色ガイド */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <label className="text-[11px] font-semibold text-slate-400">
                  経路フォーカスの到達範囲
                </label>
                <div className="flex items-center gap-2 text-[10px] font-semibold">
                  <span className="inline-flex items-center gap-1 text-violet-300">
                    <span className="h-2 w-2 rounded-full bg-violet-400" />
                    ←流入元
                  </span>
                  <span className="inline-flex items-center gap-1 text-sky-300">
                    <span className="h-2 w-2 rounded-full bg-sky-400" />
                    →分岐先
                  </span>
                </div>
              </div>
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

            {/* 点検マーカー・手描き風スタイル・LOD */}
            <div className="space-y-2 border-t border-slate-800 pt-2.5">
              <label className="flex items-center justify-between cursor-pointer">
                <span className="inline-flex items-center gap-1.5 font-semibold">
                  <AlertTriangle className="h-3.5 w-3.5 text-amber-400" />
                  点検マーカー（行き止まり等）常時表示
                </span>
                <input
                  type="checkbox"
                  checked={showInspectMarkers}
                  onChange={(e) => setUi({ showInspectMarkers: e.target.checked })}
                />
              </label>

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

            {/* 設定・項目設定・ショートカットボタン */}
            <div className="grid grid-cols-3 gap-1 border-t border-slate-800 pt-2.5">
              <button
                type="button"
                data-close-dropdown="true"
                onClick={onOpenCustomFields}
                className="inline-flex items-center justify-center gap-1 rounded-lg border border-slate-700 bg-slate-800 px-1.5 py-1.5 text-[10.5px] font-medium text-slate-100 hover:bg-slate-700"
              >
                項目設定
              </button>
              <button
                type="button"
                data-close-dropdown="true"
                onClick={onOpenDefaultsSettings}
                className="inline-flex items-center justify-center gap-1 rounded-lg border border-slate-700 bg-slate-800 px-1.5 py-1.5 text-[10.5px] font-medium text-slate-100 hover:bg-slate-700"
              >
                <Settings className="h-3 w-3 text-indigo-400" />
                既定値
              </button>
              <button
                type="button"
                data-close-dropdown="true"
                onClick={() => useFlowStore.setState({ showHelp: true })}
                className="inline-flex items-center justify-center gap-1 rounded-lg border border-slate-700 bg-slate-800 px-1.5 py-1.5 text-[10.5px] font-medium text-slate-100 hover:bg-slate-700"
              >
                キー一覧
              </button>
            </div>
          </div>
        </Dropdown>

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
          <span className="hidden md:inline">取込</span>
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
