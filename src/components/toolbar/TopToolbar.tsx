import { useDismiss } from '../common/useDismiss';
import { applySpoilers, getHiddenNodeIds, spoilExceptStart } from '../../utils/spoiler';
import { findFreePosition } from '../../utils/nodeDimensions';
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
  ArrowLeft,
  X,
} from 'lucide-react';
import { useFlowStore } from '../../store/useFlowStore';
import type { AccentColor, FlowNodeKind, UiThemeMode } from '../../types/flowchart';
import { UI_THEMES } from '../../utils/colors';

interface TopToolbarProps {
  onToggleLeft: () => void;
  onToggleRight: () => void;
  onOpenCustomFields: () => void;
  onOpenDefaultsSettings: () => void;
  onOpenExport: () => void;
  onOpenPlaytest: () => void;
}

const QUICK_NODE_BUTTONS: {
  kind: FlowNodeKind;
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

function Dropdown({ label, children }: { label: string; children: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useDismiss(ref, () => setOpen(false));
  return (
    <div className="relative" ref={open ? ref : null}>
      <button className="rounded-lg border px-2 py-1.5 text-xs" aria-expanded={open}
        onClick={() => setOpen(!open)}>{label} ▾</button>
      {open && <div className="theme-surface absolute right-0 top-full z-50 mt-1 flex max-h-[65vh] w-max max-w-[90vw] flex-col gap-1 overflow-auto rounded-lg border border-slate-700 bg-slate-900 p-2 text-xs text-slate-100 shadow-lg"
        onClick={e => { if ((e.target as Element).closest('button')) setOpen(false); }}>
        {children}
      </div>}
    </div>
  );
}

export const TopToolbar: React.FC<TopToolbarProps> = ({
  onToggleLeft,
  onToggleRight,
  onOpenCustomFields,
  onOpenDefaultsSettings,
  onOpenExport,
  onOpenPlaytest,
}) => {
  const lod = useFlowStore(s => s.ui.lod);
  const setUi = useFlowStore(s => s.setUi);
  const saveFocus = useFlowStore(s => s.saveFocus);
  const toggleSaveFocus = useFlowStore(s => s.toggleSaveFocus);
  const loadFocus = useFlowStore(s => s.loadFocus);
  const toggleLoadFocus = useFlowStore(s => s.toggleLoadFocus);
  const uiTheme = useFlowStore((s) => s.uiTheme);
  const setUiTheme = useFlowStore((s) => s.setUiTheme);
  const isLight = UI_THEMES[uiTheme].isLight;
  const { fitView, screenToFlowPosition } = useReactFlow();

  const project = useFlowStore((s) =>
    s.projects.find((p) => p.id === s.activeProjectId) ?? s.projects[0]
  );
  const board = useMemo(
    () =>
      project.boards.find((b) => b.id === project.activeBoardId) ??
      project.boards[0],
    [project]
  );

  const boardHistory = useFlowStore((s) => s.boardHistory);
  const goBackBoard = useFlowStore((s) => s.goBackBoard);
  const addNode = useFlowStore((s) => s.addNode);
  const addCentered = (kind: FlowNodeKind) => {
    const rect = document.querySelector('.react-flow')?.getBoundingClientRect();
    if (!rect) return;
    const center = screenToFlowPosition({
      x: rect.left + rect.width / 2, y: rect.top + rect.height / 2,
    }, { snapToGrid: false });
    const size = kind === 'lane' ? { width: 760, height: 280 } : { width: 300, height: 150 };
    addNode(kind, findFreePosition(center, size, board.nodes));
  };
  const traceMode = useFlowStore(s => s.traceMode);
  const addSwimlaneBatch = useFlowStore((s) => s.addSwimlaneBatch);

  const connectMode = useFlowStore((s) => s.connectMode);
  const setConnectMode = useFlowStore((s) => s.setConnectMode);
  const selectionMode = useFlowStore((s) => s.selectionMode);
  const setSelectionMode = useFlowStore((s) => s.setSelectionMode);

  const undo = useFlowStore((s) => s.undo);
  const redo = useFlowStore((s) => s.redo);
  const canUndo = useFlowStore(s => s.past.some(e => 'deleted' in e || e.boardId === board.id));
  const canRedo = useFlowStore(s => s.future.some(e => 'deleted' in e || e.boardId === board.id));
  const autoLayoutActiveBoard = useFlowStore((s) => s.autoLayoutActiveBoard);
  const elkLayoutActiveBoard = useFlowStore((s) => s.elkLayoutActiveBoard);
  const resolveOverlapsActiveBoard = useFlowStore((s) => s.resolveOverlapsActiveBoard);
  const setAllNodesMinimized = useFlowStore((s) => s.setAllNodesMinimized);

  const searchQuery = useFlowStore((s) => s.searchQuery);
  const setSearchQuery = useFlowStore((s) => s.setSearchQuery);
  const filterRouteTag = useFlowStore((s) => s.filterRouteTag);
  const setFilterRouteTag = useFlowStore((s) => s.setFilterRouteTag);
  const filterLocation = useFlowStore((s) => s.filterLocation);
  const setFilterLocation = useFlowStore((s) => s.setFilterLocation);
  const setActiveBoard = useFlowStore((s) => s.setActiveBoard);

  const [showLaneMenu, setShowLaneMenu] = useState(false);
  const [laneText, setLaneText] = useState('Turn 1, Turn 2, Turn 3');
  const [laneOrientation, setLaneOrientation] = useState<'horizontal' | 'vertical'>('horizontal');
  const searchRef = useRef<HTMLInputElement>(null);
  const activeHit = useRef<HTMLButtonElement>(null);
  const [hitIndex, setHitIndex] = useState(0);
  const [showSearchDropdown, setShowSearchDropdown] = useState(false);

  const cardNodes = useMemo(
    () => board.nodes.filter((n) => n.data.kind !== 'lane'),
    [board.nodes]
  );
  const setSpoiler = useFlowStore(s => s.setSpoiler);
  const applySpoilerChange = useFlowStore(s => s.applySpoilerChange);
  const hasStart = cardNodes.some(n => n.data.kind === 'start');
  const hidden = useMemo(() => getHiddenNodeIds(board.nodes, board.edges), [board.nodes, board.edges]);
  const maskedCount = cardNodes.filter(n => n.data.spoilerMasked).length;
  const hasSpoilers = maskedCount > 0 || cardNodes.some(n => n.data.branchCollapsed);
  const allMinimized =
    cardNodes.length > 0 && cardNodes.every((n) => Boolean(n.data.minimized));

  // 現在のボード内のルートタグ・場所フィルタ候補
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

  useEffect(() => {
    const focusSearch = (e: KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey) || e.key.toLowerCase() !== 'k' || e.isComposing ||
          e.repeat || document.querySelector('.fixed.inset-0')) return;
      e.preventDefault();
      searchRef.current?.focus();
      searchRef.current?.select();
    };
    window.addEventListener('keydown', focusSearch);
    return () => window.removeEventListener('keydown', focusSearch);
  }, []);
  useEffect(() => setHitIndex(0), [searchQuery]);
  useEffect(() => {
    if (showSearchDropdown) activeHit.current?.scrollIntoView({ block: 'nearest' });
  }, [hitIndex, showSearchDropdown]);

  // 全ボード横断検索ヒット一覧
  const crossBoardHits = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return [];
    const hits: {
      boardId: string;
      boardName: string;
      nodeId: string;
      nodeTitle: string;
      location: string;
      timeLabel: string;
    }[] = [];

    for (const b of project.boards) {
      for (const n of applySpoilers(b).nodes) {
        if (n.data.kind === 'lane' || n.data.spoilerMasked) continue;
        const customStr = Object.values(n.data.customValues ?? {})
          .map(String)
          .join(' ');
        const text = [
          n.data.title,
          n.data.summary,
          n.data.location,
          n.data.timeLabel,
          n.data.saveNumber,
          n.data.saveTiming,
          n.data.loadNumber,
          n.data.loadTiming,
          n.data.seasonOrPhase,
          n.data.routeTag,
          customStr,
        ]
          .join(' ')
          .toLowerCase();

        if (text.includes(q)) {
          hits.push({
            boardId: b.id,
            boardName: b.name,
            nodeId: n.id,
            nodeTitle: n.data.title,
            location: n.data.location,
            timeLabel: n.data.timeLabel,
          });
        }
      }
    }
    return hits;
  }, [project.boards, searchQuery]);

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
      {/* 左側：戻るボタン＋ノード追加＋接続モード＋整列＆被り解消＋最小化 */}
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

        {/* かんたんクリック接続・切り離しモードボタン */}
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

        {/* 範囲選択（ドラッグボックス選択）モードボタン */}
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

        {/* 時間軸整列・被り解消・一括最小化・Undo/Redo */}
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
            onClick={() => autoLayoutActiveBoard('TB')}
            title="時間軸が同じノードを同じ行（横一列）に揃え、重ならないよう縦に自動整列します"
            className={`inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-medium transition text-slate-100 hover:bg-slate-800`}
          >
            <ArrowDownWideNarrow className="h-3.5 w-3.5 text-indigo-500" />
            <span>縦整列(時間軸)</span>
          </button>

          <button
            type="button"
            onClick={() => autoLayoutActiveBoard('LR')}
            title="時間軸が同じノードを同じ列（縦一列）に揃え、重ならないよう横に自動整列します"
            className={`inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-medium transition text-slate-100 hover:bg-slate-800`}
          >
            <ArrowRightFromLine className="h-3.5 w-3.5 text-indigo-500" />
            <span>横整列(時間軸)</span>
          </button>

          <button
            type="button"
            onClick={() => void elkLayoutActiveBoard('TB')}
            title="ELKアルゴリズムでレーン階層を維持したままエッジ交差を最小化して縦整列します"
            className={`inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-medium transition text-sky-200 hover:bg-slate-800`}
          >
            <ArrowDownWideNarrow className="h-3.5 w-3.5 text-sky-400" />
            <span>縦整列(ELK・交差最小)</span>
          </button>

          <button
            type="button"
            onClick={() => void elkLayoutActiveBoard('LR')}
            title="ELKアルゴリズムでレーン階層を維持したままエッジ交差を最小化して横整列します"
            className={`inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-medium transition text-sky-200 hover:bg-slate-800`}
          >
            <ArrowRightFromLine className="h-3.5 w-3.5 text-sky-400" />
            <span>横整列(ELK・交差最小)</span>
          </button>

          <button
            type="button"
            onClick={resolveOverlapsActiveBoard}
            title="現在の自由配置を維持したまま、重なっているノードだけをすべて離します"
            className={`inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-semibold transition text-amber-300 hover:bg-slate-800`}
          >
            <LayoutGrid className="h-3.5 w-3.5 text-amber-500" />
            <span>被り解消</span>
          </button>

          </Dropdown>
          <div
            className={`mx-0.5 h-4 w-px ${
              isLight ? 'bg-slate-300' : 'bg-slate-800'
            }`}
          />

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

      {/* 右側：背景テーマ切替・横断検索・フィルタ・項目設定・書き出し */}
      <div className="flex flex-wrap items-center gap-1.5">
        {/* 横断検索ボックス */}
        <div className="relative">
          <div
            className={`flex items-center rounded-lg border px-2.5 py-1 ${
              isLight
                ? 'border-slate-300 bg-slate-50'
                : 'border-slate-700 bg-slate-950'
            }`}
          >
            <Search className="h-3.5 w-3.5 text-slate-400 mr-1.5" />
            <input
              type="text"
              ref={searchRef}
              value={searchQuery}
              onKeyDown={e => {
                if (e.nativeEvent.isComposing) return;
                if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
                  e.preventDefault();
                  setHitIndex(i => Math.max(0, Math.min(crossBoardHits.length - 1, i + (e.key === 'ArrowDown' ? 1 : -1))));
                } else if (e.key === 'Enter' || e.key === 'Escape') {
                  e.preventDefault();
                  const hit = crossBoardHits[hitIndex];
                  if (e.key === 'Enter' && hit) setActiveBoard(hit.boardId, hit.nodeId);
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
              placeholder="横断検索 (場所・時間・文字)"
              className={`w-40 bg-transparent text-xs outline-none placeholder:text-slate-400 ${
                isLight ? 'text-slate-900' : 'text-white'
              }`}
            />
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
                全ルート検索結果 ({crossBoardHits.length}件)
              </div>
              {crossBoardHits.length === 0 ? (
                <div className="px-2 py-3 text-center text-xs text-slate-500">
                  一致するノードが見つかりません
                </div>
              ) : (
                crossBoardHits.map((hit, i) => (
                  <button
                    ref={i === hitIndex ? activeHit : undefined}
                    style={i === hitIndex ? { backgroundColor: 'rgba(56,189,248,0.25)' } : undefined}
                    key={`${hit.boardId}_${hit.nodeId}`}
                    type="button"
                    onMouseDown={() => setActiveBoard(hit.boardId, hit.nodeId)}
                    className="flex w-full flex-col rounded-lg px-2.5 py-1.5 text-left hover:bg-slate-800 transition"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="truncate text-xs font-semibold text-slate-50">
                        {hit.nodeTitle}
                      </span>
                      <span className="shrink-0 rounded bg-indigo-950 px-1.5 py-0.5 text-[10px] text-indigo-300">
                        {hit.boardName}
                      </span>
                    </div>
                    {(hit.location || hit.timeLabel) && (
                      <div className="text-[10.5px] text-slate-400 truncate">
                        {[hit.location, hit.timeLabel].filter(Boolean).join(' / ')}
                      </div>
                    )}
                  </button>
                ))
              )}
            </div>
          )}
        </div>

        {/* ルートタグ＆場所絞り込み */}
        {(boardFilters.routes.length > 1 || filterRouteTag) && (
          <select
            value={filterRouteTag}
            onChange={(e) => setFilterRouteTag(e.target.value)}
            className={`rounded-lg border px-2 py-1 text-xs outline-none focus:border-indigo-500 ${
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
            className={`rounded-lg border px-2 py-1 text-xs outline-none focus:border-emerald-500 ${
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

        {cardNodes.length > 0 && <Dropdown label={hasSpoilers ? 'ネタバレ ●' : 'ネタバレ'}>
          <div className="flex flex-wrap items-center gap-1 whitespace-nowrap text-xs">
            開始以外：
            {[
              { label: '非表示', fold: true, mask: false, title: '開始より先を隠します（開始につながらないカードは伏せ字）' },
              { label: '伏せ字', fold: false, mask: true },
              { label: '両方', fold: true, mask: true },
            ].map(({ label, fold, mask, title }) => (
              <button key={label} type="button" disabled={fold && !hasStart}
                title={fold && !hasStart ? '開始ノードがありません' : title}
                onClick={() => applySpoilerChange((nodes, edges) => spoilExceptStart(nodes, edges, { fold, mask }))}
                className={`rounded-lg border px-2 py-1 disabled:opacity-50 ${isLight ? 'border-indigo-300 text-indigo-800' : 'border-indigo-500 text-indigo-200'}`}>
                {label}
              </button>
            ))}
          </div>
        {hasSpoilers && (
          <button type="button"
            onClick={() => setSpoiler(cardNodes.map(n => n.id), { branchCollapsed: false, spoilerMasked: false })}
            className={`rounded-lg border px-2 py-1 text-xs ${isLight ? 'border-indigo-300 text-indigo-800' : 'border-indigo-500 text-indigo-200'}`}>
            すべて解除（非表示 {hidden.size}件・伏せ字 {maskedCount}件）
          </button>
        )}
        </Dropdown>}
        <Dropdown label="表示">
        {/* 背景テーマ切替（通常ライト / ペーパー / ダーク） */}
        <div
          className={`flex items-center rounded-xl border p-0.5 border-slate-700 bg-slate-950`}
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
                className={`inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-semibold transition ${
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

          <button
            type="button"
            onClick={() => setAllNodesMinimized(!allMinimized)}
            title={
              allMinimized
                ? 'すべてのノードを通常表示に展開'
                : 'すべてのノードを最小表示に折りたたむ'
            }
            className={`inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-medium transition text-slate-100 hover:bg-slate-800`}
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

          <button className="rounded border px-2 py-1" aria-pressed={lod} onClick={() => setUi({ lod: !lod })}>
            縮小時の簡易表示（{lod ? 'ON' : 'OFF'}）
          </button>
        <button
          type="button"
          aria-pressed={traceMode === 'all'}
          onClick={() => useFlowStore.setState({ traceMode: traceMode === 'all' ? 'direct' : 'all' })}
          className={`rounded-lg border px-2 py-1.5 text-xs ${traceMode === 'all' ? 'bg-sky-700 text-white' : ''}`}
        >
          全体トレース
        </button>
        <button
          type="button"
          onClick={onOpenDefaultsSettings}
          className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition border-slate-700 bg-slate-800 text-slate-100 hover:bg-slate-700`}
        >
          <Settings className="h-3.5 w-3.5 text-indigo-400" />
          デフォルト設定
        </button>
        <button
          type="button"
          onClick={onOpenCustomFields}
          className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition border-slate-700 bg-slate-800 text-slate-100 hover:bg-slate-700`}
        >
          <SlidersHorizontal className="h-3.5 w-3.5 text-indigo-500" />
          項目設定
        </button>

          <button className="rounded border px-2 py-1" onClick={() => useFlowStore.setState({ showHelp: true })}>
            ショートカット一覧
          </button>
        </Dropdown>
        <button
          type="button"
          aria-pressed={saveFocus}
          onClick={toggleSaveFocus}
          className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition ${
            saveFocus ? 'border-rose-600 bg-rose-600 text-white' : isLight
              ? 'border-slate-300 bg-slate-100 text-slate-800 hover:bg-slate-200'
              : 'border-slate-700 bg-slate-800/90 text-slate-200 hover:bg-slate-700'
          }`}
        >
          <Save className="h-3.5 w-3.5" />
          セーブ強調
        </button>
        <button
          type="button"
          aria-pressed={loadFocus}
          onClick={toggleLoadFocus}
          className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition ${
            loadFocus ? 'border-sky-600 bg-sky-600 text-white' : isLight
              ? 'border-slate-300 bg-slate-100 text-slate-800 hover:bg-slate-200'
              : 'border-slate-700 bg-slate-800/90 text-slate-200 hover:bg-slate-700'
          }`}
        >
          <FolderOpen className="h-3.5 w-3.5" />
          ロード強調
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
          テストプレイ
        </button>

        <button
          type="button"
          onClick={onOpenDefaultsSettings}
          title="矢印ラベル・カードなどのデフォルト設定を変更"
          className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition ${
            isLight
              ? 'border-slate-300 bg-slate-100 text-slate-800 hover:bg-slate-200'
              : 'border-slate-700 bg-slate-800/90 text-slate-200 hover:bg-slate-700'
          }`}
        >
          <Settings className="h-3.5 w-3.5 text-indigo-500" />
          デフォルト
        </button>
        <button
          type="button"
          onClick={onOpenExport}
          className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white shadow-sm hover:bg-emerald-500 transition"
        >
          <Download className="h-3.5 w-3.5" />
          書き出し / 取込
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
