import React from 'react';
import { X, RotateCcw, Sliders, ArrowRight, Square } from 'lucide-react';
import { useFlowStore } from '../../store/useFlowStore';
import { EDGE_CURVE_STYLE_META, NODE_SHAPE_META, UI_THEMES, hexToRgba } from '../../utils/colors';
import type {
  EdgeArrowType,
  EdgeCurveStyle,
  EdgeLabelPosition,
  EdgeLabelStyle,
  EdgeLineStyle,
  NodeBorderStyle,
  NodeShape,
} from '../../types/flowchart';

interface DefaultsSettingsModalProps {
  onClose: () => void;
}

const EDGE_LABEL_POSITIONS: [EdgeLabelPosition, string, string][] = [
  ['center', '中央 (Mermaid)', '接続線のちょうど中央に表示'],
  ['source', '始点寄り', '出発カード寄りに表示'],
  ['target', '終点寄り', '到着カード寄りに表示'],
  ['auto', '自動回避', '合流時は始点、通常時は終点寄りに配置'],
];

const EDGE_LABEL_STYLES: [EdgeLabelStyle, string, string][] = [
  ['mermaid', 'Mermaid風（線上）', '背景に馴染むすっきりした表示'],
  ['card', 'カード枠', '枠線・影付きのくっきりしたラベル'],
];

const EDGE_LINE_STYLES: [EdgeLineStyle, string][] = [
  ['solid', '実線 -->'],
  ['dashed', '破線 -.->'],
  ['thick', '太線 ==>'],
];

const EDGE_ARROW_TYPES: [EdgeArrowType, string][] = [
  ['arrow', '片矢印 -->'],
  ['both', '両矢印 <-->'],
  ['none', '線のみ ---'],
];

const NODE_BORDER_STYLES: [NodeBorderStyle, string][] = [
  ['solid', '実線'],
  ['dashed', '破線'],
  ['thick', '太線'],
];

export const DefaultsSettingsModal: React.FC<DefaultsSettingsModalProps> = ({
  onClose,
}) => {
  const defaults = useFlowStore((s) => s.defaults);
  const updateDefaults = useFlowStore((s) => s.updateDefaults);
  const resetDefaults = useFlowStore((s) => s.resetDefaults);
  const applyDefaultsToActiveBoard = useFlowStore(
    (s) => s.applyDefaultsToActiveBoard
  );
  const uiTheme = useFlowStore((s) => s.uiTheme);
  const palette = UI_THEMES[uiTheme];

  const isMermaidLabel = defaults.edgeLabelStyle === 'mermaid';
  const strokeWidth = defaults.edgeLineStyle === 'thick' ? 3.6 : 2.2;
  const strokeDasharray =
    defaults.edgeLineStyle === 'dashed' ? '6 4' : undefined;

  const previewLabelLeft =
    defaults.edgeLabelPosition === 'source'
      ? '24%'
      : defaults.edgeLabelPosition === 'target'
      ? '76%'
      : defaults.edgeLabelPosition === 'auto'
      ? '72%'
      : '50%';

  return (
    <div
      data-modal-open="true"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="theme-surface flex max-h-[88vh] w-full max-w-2xl flex-col rounded-2xl border border-slate-700 bg-slate-900 text-slate-100 shadow-2xl">
        {/* ヘッダー */}
        <div className="flex items-center justify-between border-b border-slate-800 px-5 py-3.5">
          <div className="flex items-center gap-2">
            <Sliders className="h-4 w-4 text-indigo-400" />
            <div>
              <h2 className="text-base font-bold text-slate-50">
                デフォルト設定
              </h2>
              <p className="text-xs text-slate-400">
                矢印ラベルの表示方法やカードの標準スタイルを設定します（個別変更していない要素には即座に反映されます）
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-slate-50"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* 本文 */}
        <div className="flex-1 overflow-y-auto p-5 space-y-5 text-xs">
          {/* 1. 矢印（接続線）のデフォルト */}
          <section className="rounded-xl border border-slate-800 bg-slate-950/70 p-4 space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-1.5 font-bold text-slate-200">
                <ArrowRight className="h-4 w-4 text-indigo-400" />
                <span>矢印（接続線）のデフォルト</span>
              </div>
              <button
                type="button"
                onClick={() => applyDefaultsToActiveBoard('edges')}
                className="rounded-lg border border-indigo-500/40 bg-indigo-950/50 px-2.5 py-1 text-[11px] font-semibold text-indigo-300 hover:bg-indigo-900/60 transition"
              >
                現在のボードの全矢印に適用
              </button>
            </div>

            {/* リアルタイムプレビュー */}
            <div
              className="relative flex h-20 items-center justify-between overflow-hidden rounded-lg border border-slate-800 px-5"
              style={{ backgroundColor: palette.canvasBgHex }}
            >
              <div
                className={`z-10 rounded-lg border px-2.5 py-1 text-[11px] font-semibold ${
                  palette.isLight
                    ? 'border-slate-300 bg-white text-slate-800'
                    : 'border-slate-700 bg-slate-900 text-slate-100'
                }`}
              >
                分岐元
              </div>

              <div className="relative flex-1 h-full flex items-center">
                <svg
                  className="w-full h-8 overflow-visible"
                  viewBox="0 0 240 32"
                  preserveAspectRatio="none"
                >
                  <defs>
                    <marker
                      id="rw-preview-arrow"
                      viewBox="0 0 10 10"
                      refX="8"
                      refY="5"
                      markerWidth="6"
                      markerHeight="6"
                      orient="auto-start-reverse"
                    >
                      <path
                        d="M 0 1 L 10 5 L 0 9 z"
                        fill={palette.defaultEdgeHex}
                      />
                    </marker>
                  </defs>
                  <line
                    x1="8"
                    y1="16"
                    x2="232"
                    y2="16"
                    stroke={palette.defaultEdgeHex}
                    strokeWidth={strokeWidth}
                    strokeDasharray={strokeDasharray}
                    markerStart={
                      defaults.edgeArrowType === 'both'
                        ? 'url(#rw-preview-arrow)'
                        : undefined
                    }
                    markerEnd={
                      defaults.edgeArrowType === 'none'
                        ? undefined
                        : 'url(#rw-preview-arrow)'
                    }
                  />
                </svg>

                <span
                  style={{
                    left: previewLabelLeft,
                    transform: 'translate(-50%, -50%)',
                    ...(isMermaidLabel
                      ? {
                          backgroundColor: hexToRgba(palette.canvasBgHex, 0.92),
                          borderColor: 'transparent',
                          color: palette.edgeLabelTextHex,
                        }
                      : {
                          backgroundColor: palette.edgeLabelBgHex,
                          borderColor: palette.edgeLabelBorderHex,
                          color: palette.edgeLabelTextHex,
                        }),
                  }}
                  className={`absolute top-1/2 whitespace-nowrap border px-2 py-0.5 text-[11px] font-semibold transition-all ${
                    isMermaidLabel ? 'rounded' : 'rounded-md shadow-sm'
                  }`}
                >
                  選択肢A
                </span>
              </div>

              <div
                className={`z-10 rounded-lg border px-2.5 py-1 text-[11px] font-semibold ${
                  palette.isLight
                    ? 'border-slate-300 bg-white text-slate-800'
                    : 'border-slate-700 bg-slate-900 text-slate-100'
                }`}
              >
                分岐先
              </div>
            </div>

            {/* ラベル表示位置 */}
            <div>
              <div className="mb-1.5 text-[11px] font-semibold text-slate-300">
                矢印ラベルの表示位置
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                {EDGE_LABEL_POSITIONS.map(([pos, label, desc]) => {
                  const active = defaults.edgeLabelPosition === pos;
                  return (
                    <button
                      key={pos}
                      type="button"
                      onClick={() => updateDefaults({ edgeLabelPosition: pos })}
                      className={`flex flex-col items-start rounded-lg border px-3 py-2 text-left transition ${
                        active
                          ? 'border-indigo-500 bg-indigo-600/90 text-white'
                          : 'border-slate-700 bg-slate-900 text-slate-200 hover:bg-slate-800'
                      }`}
                    >
                      <span className="text-xs font-semibold">{label}</span>
                      <span
                        className={`text-[10.5px] ${
                          active ? 'text-indigo-100' : 'text-slate-400'
                        }`}
                      >
                        {desc}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* ラベルの見た目 */}
            <div>
              <div className="mb-1.5 text-[11px] font-semibold text-slate-300">
                矢印ラベルの見た目
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                {EDGE_LABEL_STYLES.map(([st, label, desc]) => {
                  const active = defaults.edgeLabelStyle === st;
                  return (
                    <button
                      key={st}
                      type="button"
                      onClick={() => updateDefaults({ edgeLabelStyle: st })}
                      className={`flex flex-col items-start rounded-lg border px-3 py-2 text-left transition ${
                        active
                          ? 'border-indigo-500 bg-indigo-600/90 text-white'
                          : 'border-slate-700 bg-slate-900 text-slate-200 hover:bg-slate-800'
                      }`}
                    >
                      <span className="text-xs font-semibold">{label}</span>
                      <span
                        className={`text-[10.5px] ${
                          active ? 'text-indigo-100' : 'text-slate-400'
                        }`}
                      >
                        {desc}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* 線の種類 & 矢印の向き */}
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <div className="mb-1.5 text-[11px] font-semibold text-slate-300">
                  線の種類
                </div>
                <div className="grid grid-cols-3 gap-1">
                  {EDGE_LINE_STYLES.map(([st, label]) => (
                    <button
                      key={st}
                      type="button"
                      onClick={() => updateDefaults({ edgeLineStyle: st })}
                      className={`rounded-md border py-1.5 text-[11px] font-semibold transition ${
                        defaults.edgeLineStyle === st
                          ? 'border-indigo-500 bg-indigo-600 text-white'
                          : 'border-slate-700 bg-slate-900 text-slate-300 hover:bg-slate-800'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <div className="mb-1.5 text-[11px] font-semibold text-slate-300">
                  矢印の向き
                </div>
                <div className="grid grid-cols-3 gap-1">
                  {EDGE_ARROW_TYPES.map(([ar, label]) => (
                    <button
                      key={ar}
                      type="button"
                      onClick={() => updateDefaults({ edgeArrowType: ar })}
                      className={`rounded-md border py-1.5 text-[11px] font-semibold transition ${
                        defaults.edgeArrowType === ar
                          ? 'border-indigo-500 bg-indigo-600 text-white'
                          : 'border-slate-700 bg-slate-900 text-slate-300 hover:bg-slate-800'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* 線の軌道（角丸折線 / ベジェ曲線 / 直線） */}
            <div>
              <div className="mb-1.5 text-[11px] font-semibold text-slate-300">
                線の軌道（カーブ形状）
              </div>
              <div className="grid grid-cols-3 gap-1.5">
                {(Object.keys(EDGE_CURVE_STYLE_META) as EdgeCurveStyle[]).map((cs) => (
                  <button
                    key={cs}
                    type="button"
                    title={EDGE_CURVE_STYLE_META[cs].description}
                    onClick={() => updateDefaults({ edgeCurveStyle: cs })}
                    className={`rounded-md border py-1.5 text-[11px] font-semibold transition ${
                      defaults.edgeCurveStyle === cs
                        ? 'border-indigo-500 bg-indigo-600 text-white'
                        : 'border-slate-700 bg-slate-900 text-slate-300 hover:bg-slate-800'
                    }`}
                  >
                    {EDGE_CURVE_STYLE_META[cs].label}
                  </button>
                ))}
              </div>
            </div>

            {/* 流れアニメーション */}
            <label className="flex items-center gap-2 pt-0.5 cursor-pointer text-slate-200">
              <input
                type="checkbox"
                checked={defaults.edgeAnimated}
                onChange={(e) =>
                  updateDefaults({ edgeAnimated: e.target.checked })
                }
                className="rounded border-slate-600 bg-slate-900"
              />
              <span>新しく接続した矢印をデフォルトで流れアニメーション表示にする</span>
            </label>
          </section>

          {/* 2. カード（ノード）のデフォルト */}
          <section className="rounded-xl border border-slate-800 bg-slate-950/70 p-4 space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-1.5 font-bold text-slate-200">
                <Square className="h-4 w-4 text-emerald-400" />
                <span>カード（ノード）のデフォルト</span>
              </div>
              <button
                type="button"
                onClick={() => applyDefaultsToActiveBoard('nodes')}
                className="rounded-lg border border-emerald-500/40 bg-emerald-950/50 px-2.5 py-1 text-[11px] font-semibold text-emerald-300 hover:bg-emerald-900/60 transition"
              >
                現在のボードの全カードに適用
              </button>
            </div>

            <div>
              <div className="mb-1.5 text-[11px] font-semibold text-slate-300">
                カードの形状
              </div>
              <div className="grid grid-cols-3 gap-1.5 sm:grid-cols-5">
                {(Object.keys(NODE_SHAPE_META) as NodeShape[]).map((sh) => (
                  <button
                    key={sh}
                    type="button"
                    onClick={() => updateDefaults({ nodeShape: sh })}
                    className={`rounded-md border py-1.5 text-[11px] font-semibold transition ${
                      defaults.nodeShape === sh
                        ? 'border-indigo-500 bg-indigo-600 text-white'
                        : 'border-slate-700 bg-slate-900 text-slate-300 hover:bg-slate-800'
                    }`}
                  >
                    {NODE_SHAPE_META[sh].label}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <div className="mb-1.5 text-[11px] font-semibold text-slate-300">
                カードの枠線スタイル
              </div>
              <div className="grid grid-cols-3 gap-1.5">
                {NODE_BORDER_STYLES.map(([st, label]) => (
                  <button
                    key={st}
                    type="button"
                    onClick={() => updateDefaults({ nodeBorderStyle: st })}
                    className={`rounded-md border py-1.5 text-[11px] font-semibold transition ${
                      defaults.nodeBorderStyle === st
                        ? 'border-indigo-500 bg-indigo-600 text-white'
                        : 'border-slate-700 bg-slate-900 text-slate-300 hover:bg-slate-800'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            <label className="flex items-center gap-2 pt-0.5 cursor-pointer text-slate-200">
              <input
                type="checkbox"
                checked={defaults.nodeMinimized}
                onChange={(e) =>
                  updateDefaults({ nodeMinimized: e.target.checked })
                }
                className="rounded border-slate-600 bg-slate-900"
              />
              <span>新しく追加するカードを最初から最小表示（折りたたみ）にする</span>
            </label>
          </section>
        </div>

        {/* フッター */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-800 px-5 py-3">
          <button
            type="button"
            onClick={resetDefaults}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs font-medium text-slate-300 hover:bg-slate-800 hover:text-white transition"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            初期設定に戻す
          </button>

          <button
            type="button"
            onClick={onClose}
            className="rounded-lg bg-indigo-600 px-4 py-1.5 text-xs font-semibold text-white hover:bg-indigo-500 transition"
          >
            完了
          </button>
        </div>
      </div>
    </div>
  );
};
