import React, { useMemo, useRef, useState } from 'react';
import { useReactFlow } from '@xyflow/react';
import {
  Play,
  Clapperboard,
  GitBranch,
  ShieldCheck,
  ExternalLink,
  Flag,
  StickyNote,
  Layers,
  BoxSelect,
  Link2,
  ChevronDown,
  Plus,
  X,
} from 'lucide-react';
import { useDismiss } from '../common/useDismiss';
import { useFlowStore } from '../../store/useFlowStore';
import { UI_THEMES } from '../../utils/colors';
import { findFreePosition } from '../../utils/nodeDimensions';
import type { AccentColor, FlowNodeKind } from '../../types/flowchart';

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

export const CanvasCreationBar: React.FC = () => {
  const uiTheme = useFlowStore((s) => s.uiTheme);
  const isLight = UI_THEMES[uiTheme].isLight;
  const collapsed = useFlowStore((s) => s.ui.creationDockCollapsed);
  const setUi = useFlowStore((s) => s.setUi);
  const { screenToFlowPosition } = useReactFlow();

  const project = useFlowStore(
    (s) => s.projects.find((p) => p.id === s.activeProjectId) ?? s.projects[0]
  );
  const board = useMemo(
    () =>
      project.boards.find((b) => b.id === project.activeBoardId) ??
      project.boards[0],
    [project]
  );

  const addNode = useFlowStore((s) => s.addNode);
  const addSwimlaneBatch = useFlowStore((s) => s.addSwimlaneBatch);
  const selectionMode = useFlowStore((s) => s.selectionMode);
  const setSelectionMode = useFlowStore((s) => s.setSelectionMode);
  const connectMode = useFlowStore((s) => s.connectMode);
  const setConnectMode = useFlowStore((s) => s.setConnectMode);

  const [showLaneMenu, setShowLaneMenu] = useState(false);
  const [laneText, setLaneText] = useState('Turn 1, Turn 2, Turn 3');
  const [laneOrientation, setLaneOrientation] = useState<'horizontal' | 'vertical'>('horizontal');
  const laneRef = useRef<HTMLDivElement>(null);
  useDismiss(laneRef, () => setShowLaneMenu(false));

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

  const shellClass = isLight
    ? uiTheme === 'paper'
      ? 'border-[#d6d0c0] bg-[#faf7ef]/96 text-stone-800 shadow-stone-900/15'
      : 'border-slate-300 bg-white/96 text-slate-800 shadow-slate-900/15'
    : 'border-slate-700/85 bg-slate-900/96 text-slate-100 shadow-black/50';

  const btnClass = isLight
    ? 'text-slate-700 hover:bg-slate-100 hover:text-slate-950'
    : 'text-slate-200 hover:bg-slate-800 hover:text-white';

  if (collapsed) {
    return (
      <div
        data-minimap-obstacle="true"
        style={{ bottom: 14 }}
        className="nopan nodrag pointer-events-auto absolute left-1/2 z-20 -translate-x-1/2 select-none"
      >
        <button
          type="button"
          onClick={() => setUi({ creationDockCollapsed: false })}
          title="ノード追加・選択・接続ツールバーを展開"
          className={`inline-flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-xs font-semibold shadow-xl transition hover:scale-103 ${shellClass}`}
        >
          <Plus className="h-3.5 w-3.5 text-indigo-500" />
          <span>作成・接続パレット</span>
          {(selectionMode || connectMode) && (
            <span
              className={`h-2 w-2 rounded-full ${
                connectMode ? 'bg-emerald-500' : 'bg-indigo-500'
              }`}
            />
          )}
        </button>
      </div>
    );
  }

  return (
    <div
      data-minimap-obstacle="true"
      style={{ bottom: 14 }}
      className={`nopan nodrag pointer-events-auto absolute left-1/2 z-20 flex max-w-[calc(100%-24px)] -translate-x-1/2 flex-wrap items-center justify-center gap-1 rounded-2xl border px-2 py-1.5 shadow-2xl select-none backdrop-blur-xs ${shellClass}`}
    >
      {/* ノード7種クイック追加 */}
      <div className="flex items-center gap-0.5">
        {QUICK_NODE_BUTTONS.map((btn) => {
          const Icon = btn.icon;
          return (
            <button
              key={btn.kind}
              type="button"
              onClick={() => addCentered(btn.kind)}
              title={`${btn.label}ノードを画面中央に追加`}
              className={`inline-flex items-center gap-1 rounded-xl px-2 py-1.5 text-xs font-medium transition ${btnClass}`}
            >
              <Icon
                className={`h-3.5 w-3.5 shrink-0 ${
                  isLight ? btn.accentLight : btn.accentDark
                }`}
              />
              <span className="hidden sm:inline">{btn.label}</span>
            </button>
          );
        })}

        {/* 枠 / レーン生成メニュー（上方向ポップオーバー） */}
        <div className="relative" ref={showLaneMenu ? laneRef : null}>
          <button
            type="button"
            onClick={() => setShowLaneMenu((v) => !v)}
            title="時間軸・ルート枠（スイムレーン）を追加"
            className={`inline-flex items-center gap-1 rounded-xl border px-2 py-1.5 text-xs font-medium transition ${
              isLight
                ? 'border-sky-300 bg-sky-50 text-sky-800 hover:bg-sky-100'
                : 'border-sky-500/35 bg-sky-950/50 text-sky-200 hover:bg-sky-900/60'
            }`}
          >
            <Layers className="h-3.5 w-3.5 text-sky-500" />
            <span className="hidden sm:inline">枠/レーン</span>
          </button>

          {showLaneMenu && (
            <div className="theme-surface absolute bottom-full left-1/2 z-50 mb-2.5 w-80 -translate-x-1/2 rounded-xl border border-slate-700 bg-slate-900 p-3.5 text-slate-100 shadow-2xl space-y-3">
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

      <div
        className={`mx-1 h-5 w-px ${
          isLight ? 'bg-slate-300' : 'bg-slate-700'
        }`}
      />

      {/* 範囲選択 & クリック接続モード */}
      <div className="flex items-center gap-1">
        <button
          type="button"
          aria-pressed={selectionMode}
          onClick={() => setSelectionMode(!selectionMode)}
          title="ドラッグで範囲選択（ショートカット: S / Shift+ドラッグ）"
          className={`inline-flex items-center gap-1 rounded-xl border px-2.5 py-1.5 text-xs font-semibold transition ${
            selectionMode
              ? 'border-indigo-500 bg-indigo-600 text-white shadow-md shadow-indigo-600/30'
              : isLight
              ? 'border-indigo-200 bg-indigo-50/80 text-indigo-800 hover:bg-indigo-100'
              : 'border-indigo-500/40 bg-indigo-950/40 text-indigo-300 hover:bg-indigo-900/50'
          }`}
        >
          <BoxSelect className="h-3.5 w-3.5" />
          <span>{selectionMode ? '範囲選択中' : '範囲選択'}</span>
        </button>

        <button
          type="button"
          aria-pressed={connectMode}
          onClick={() => setConnectMode(!connectMode)}
          title="クリックだけで既存ノード同士を接続・切り離しできるモード"
          className={`inline-flex items-center gap-1 rounded-xl border px-2.5 py-1.5 text-xs font-semibold transition ${
            connectMode
              ? 'border-emerald-500 bg-emerald-600 text-white shadow-md shadow-emerald-600/30'
              : isLight
              ? 'border-emerald-200 bg-emerald-50/80 text-emerald-800 hover:bg-emerald-100'
              : 'border-emerald-500/40 bg-emerald-950/40 text-emerald-300 hover:bg-emerald-900/50'
          }`}
        >
          <Link2 className="h-3.5 w-3.5" />
          <span>{connectMode ? '接続モード中' : '接続 / 切離'}</span>
        </button>
      </div>

      <button
        type="button"
        onClick={() => setUi({ creationDockCollapsed: true })}
        title="作成パレットをコンパクトに折りたたむ"
        className={`ml-0.5 rounded-lg p-1 opacity-70 hover:opacity-100 transition ${btnClass}`}
      >
        <ChevronDown className="h-3.5 w-3.5" />
      </button>
    </div>
  );
};
