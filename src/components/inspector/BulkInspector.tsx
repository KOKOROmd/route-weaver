import { useState } from 'react';
import {
  Copy,
  Trash2,
  X,
  Layers,
  ExternalLink,
  SlidersHorizontal,
  Unlink,
  GitBranch,
  Link2,
  Users,
} from 'lucide-react';
import type {
  AccentColor,
  AppFlowEdge,
  AppFlowNode,
  EdgeArrowType,
  EdgeCurveStyle,
  EdgeLabelPosition,
  EdgeLabelStyle,
  EdgeLineStyle,
  FlowNodeKind,
  FlowProject,
  NodeBorderStyle,
  NodeShape,
} from '../../types/flowchart';
import { useFlowStore } from '../../store/useFlowStore';
import {
  ACCENT_COLORS,
  EDGE_CURVE_STYLE_META,
  MERMAID_COLOR_PRESETS,
  NODE_KIND_META,
  NODE_SHAPE_META,
  hasCustomColors,
  normalizeHex,
} from '../../utils/colors';

type Props = {
  nodes: AppFlowNode[];
  edges: AppFlowEdge[];
  containedEdges: AppFlowEdge[];
  allLanes: AppFlowNode[];
  project: FlowProject;
  activeBoardId: string;
  isLight: boolean;
  panelClass: string;
  inputClass: string;
  subBoxClass: string;
  labelTextClass: string;
  headerBorderClass: string;
  onOpenCustomFields: () => void;
  onOpenDefaultsSettings: () => void;
};

const MIXED_LABEL = '（複数の値）';

const EDGE_QUICK_LABELS = [
  '選択肢A',
  '選択肢B',
  '成功',
  '失敗',
  '条件達成',
  '条件未達',
  '次のターンへ',
];

function common<T>(values: T[]): T | undefined {
  if (values.length === 0) return undefined;
  return values.every((value) => value === values[0]) ? values[0] : undefined;
}

export function BulkInspector({
  nodes,
  edges,
  containedEdges,
  allLanes,
  project,
  activeBoardId,
  isLight,
  panelClass,
  inputClass,
  subBoxClass,
  labelTextClass,
  headerBorderClass,
  onOpenCustomFields,
  onOpenDefaultsSettings,
}: Props) {
  const align = useFlowStore((s) => s.alignSelected);
  const wrap = useFlowStore((s) => s.wrapInLane);
  const setSpoiler = useFlowStore((s) => s.setSpoiler);
  const update = useFlowStore((s) => s.updateNodeData);
  const updateNodeCustomColors = useFlowStore((s) => s.updateNodeCustomColors);
  const linkNodesToLane = useFlowStore((s) => s.linkNodesToLane);
  const toggleEntityOnNodes = useFlowStore((s) => s.toggleEntityOnNodes);
  const updateEdgeProps = useFlowStore((s) => s.updateEdgeProps);
  const deleteEdge = useFlowStore((s) => s.deleteEdge);
  const clearAllSelection = useFlowStore((s) => s.clearAllSelection);
  const setSelection = useFlowStore((s) => s.setSelection);
  const defaults = useFlowStore((s) => s.defaults);
  const duplicate = useFlowStore((s) => s.duplicateNode);
  const remove = useFlowStore((s) => s.deleteNode);

  const targetEdges = edges.length > 0 ? edges : containedEdges;
  const isContainedEdgeFallback = edges.length === 0 && containedEdges.length > 0;
  const targetEdgeIds = targetEdges.map((e) => e.id);

  const [tab, setTab] = useState<'nodes' | 'edges'>('nodes');
  const activeTab: 'nodes' | 'edges' =
    nodes.length === 0 ? 'edges' : targetEdges.length === 0 ? 'nodes' : tab;

  const cards = nodes.filter((n) => n.data.kind !== 'lane');
  const lanesCount = nodes.length - cards.length;
  const masked = cards.some((n) => n.data.spoilerMasked);
  const ids = nodes.map((n) => n.id);
  const cardIds = cards.map((n) => n.id);

  const color = common(
    nodes.map((n) => (hasCustomColors(n.data.customColors) ? undefined : n.data.color))
  );
  const kind = common(cards.map((n) => n.data.kind));
  const minimized = common(cards.map((n) => Boolean(n.data.minimized)));
  const borderStyle = common(
    nodes.map(
      (n) => n.data.borderStyle ?? (n.data.kind === 'lane' ? 'dashed' : defaults.nodeBorderStyle)
    )
  );
  const nodeShape = common(cards.map((n) => n.data.shape ?? defaults.nodeShape));
  const hasNodeStyleOverride = nodes.some(
    (n) => n.data.borderStyle !== undefined || n.data.shape !== undefined
  );
  const linkedBoardId = common(cards.map((n) => n.data.linkedBoardId ?? ''));
  const otherBoards = project.boards.filter((b) => b.id !== activeBoardId);

  // エッジ共通値
  const edgeLabel = common(targetEdges.map((e) => String(e.label ?? '')));
  const edgeLabelPos = common(
    targetEdges.map((e) => e.data?.labelPosition ?? defaults.edgeLabelPosition)
  );
  const edgeLabelStyle = common(
    targetEdges.map((e) => e.data?.labelStyle ?? defaults.edgeLabelStyle)
  );
  const edgeLineStyle = common(
    targetEdges.map(
      (e) => e.data?.lineStyle ?? (e.data?.dashed ? 'dashed' : defaults.edgeLineStyle)
    )
  );
  const edgeArrowType = common(
    targetEdges.map((e) => e.data?.arrowType ?? defaults.edgeArrowType)
  );
  const edgeCurveStyle = common(
    targetEdges.map((e) => e.data?.curveStyle ?? defaults.edgeCurveStyle)
  );
  const edgeColor = common(
    targetEdges.map((e) => (normalizeHex(e.data?.customColor) ? undefined : e.data?.color))
  );
  const edgeCustomColor = common(
    targetEdges.map((e) => normalizeHex(e.data?.customColor) ?? '')
  );
  const edgeAnimated = common(targetEdges.map((e) => Boolean(e.animated)));
  const hasEdgeLabelOverride = targetEdges.some(
    (e) =>
      e.data?.labelPosition !== undefined ||
      e.data?.labelStyle !== undefined ||
      (e.data?.labelOffsetX ?? 0) !== 0 ||
      (e.data?.labelOffsetY ?? 0) !== 0
  );
  const hasEdgeLineOverride = targetEdges.some(
    (e) =>
      e.data?.lineStyle !== undefined ||
      e.data?.dashed !== undefined ||
      e.data?.arrowType !== undefined ||
      e.data?.curveStyle !== undefined
  );
  const hasEdgeColor = targetEdges.some(
    (e) => Boolean(e.data?.color) || Boolean(normalizeHex(e.data?.customColor))
  );

  const control = `mt-1 w-full rounded-lg border px-2.5 py-1.5 text-xs outline-none ${inputClass}`;
  const btnIdle = isLight
    ? 'border-slate-300 bg-white text-slate-700 hover:bg-slate-100'
    : 'border-slate-700 bg-slate-900 text-slate-300 hover:bg-slate-800';

  function spoilerField(key: 'spoilerMasked' | 'branchCollapsed', label: string) {
    const value = common(cards.map((n) => Boolean(n.data[key])));
    return (
      <label className="block">
        <span className={`text-[11px] font-semibold ${labelTextClass}`}>{label}</span>
        <select
          className={control}
          value={String(value ?? '')}
          onChange={(e) => setSpoiler(cardIds, { [key]: e.target.value === 'true' })}
        >
          {value === undefined && (
            <option value="" disabled>
              {MIXED_LABEL}
            </option>
          )}
          <option value="true">ON</option>
          <option value="false">OFF</option>
        </select>
      </label>
    );
  }

  function textField(
    key:
      | 'location'
      | 'timeLabel'
      | 'seasonOrPhase'
      | 'routeTag'
      | 'saveNumber'
      | 'saveTiming'
      | 'loadNumber'
      | 'loadTiming',
    label: string,
    targets: AppFlowNode[]
  ) {
    if (masked) return null;
    const value = common(targets.map((n) => n.data[key] ?? ''));
    const hasAny = targets.some((n) => Boolean(n.data[key]));
    const targetIds = targets.map((n) => n.id);
    return (
      <label className="block">
        <div className="flex items-center justify-between">
          <span className={`text-[11px] font-semibold ${labelTextClass}`}>{label}</span>
          {hasAny && (
            <button
              type="button"
              onClick={() => update(targetIds, { [key]: '' })}
              className="text-[10px] text-slate-400 hover:text-rose-500 transition"
              title={`${label}を一括クリア`}
            >
              クリア
            </button>
          )}
        </div>
        <input
          className={control}
          value={value ?? ''}
          placeholder={value === undefined ? MIXED_LABEL : ''}
          onChange={(e) => update(targetIds, { [key]: e.target.value })}
        />
      </label>
    );
  }

  const summaryParts: string[] = [];
  if (cards.length > 0) summaryParts.push(`カード ${cards.length}`);
  if (lanesCount > 0) summaryParts.push(`枠 ${lanesCount}`);
  if (edges.length > 0) summaryParts.push(`接続線 ${edges.length}`);
  const totalDirect = nodes.length + edges.length;

  return (
    <aside className={`flex h-full w-80 shrink-0 flex-col border-l text-xs ${panelClass}`}>
      <div className={`border-b px-3.5 py-2.5 ${headerBorderClass}`}>
        <div className="flex items-center justify-between gap-2">
          <h2 className="font-bold truncate">
            {totalDirect}件を一括設定
          </h2>
          <button
            type="button"
            onClick={clearAllSelection}
            title="選択を解除 (Esc)"
            className={`inline-flex items-center gap-0.5 rounded-md border px-1.5 py-0.5 text-[10.5px] font-medium transition ${btnIdle}`}
          >
            <X className="h-3 w-3" />
            解除
          </button>
        </div>
        {summaryParts.length > 0 && (
          <p className="mt-0.5 text-[10.5px] text-slate-400">
            {summaryParts.join('・')}
            {isContainedEdgeFallback ? `（範囲内の線 ${containedEdges.length}本）` : ''}
          </p>
        )}
        <div className="mt-2 flex flex-wrap gap-1.5">
          {nodes.length > 0 && (
            <>
              <button
                type="button"
                className="inline-flex items-center gap-1 rounded-md bg-indigo-600 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-indigo-500 transition"
                onClick={() => duplicate(ids)}
              >
                <Copy className="h-3 w-3" />
                複製
              </button>
              <button
                type="button"
                className="inline-flex items-center gap-1 rounded-md bg-rose-600 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-rose-500 transition"
                onClick={() => remove(ids)}
              >
                <Trash2 className="h-3 w-3" />
                ノード削除
              </button>
            </>
          )}
          {edges.length > 0 && (
            <button
              type="button"
              className="inline-flex items-center gap-1 rounded-md bg-rose-600 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-rose-500 transition"
              onClick={() => deleteEdge(edges.map((e) => e.id))}
            >
              <Unlink className="h-3 w-3" />
              線削除 ({edges.length})
            </button>
          )}
        </div>

        {/* ノード / 接続線 タブ切替 */}
        {nodes.length > 0 && targetEdges.length > 0 && (
          <div className={`mt-2.5 grid grid-cols-2 gap-1 rounded-lg border p-0.5 ${subBoxClass}`}>
            <button
              type="button"
              onClick={() => setTab('nodes')}
              className={`inline-flex items-center justify-center gap-1 rounded-md py-1 text-[11px] font-semibold transition ${
                activeTab === 'nodes'
                  ? 'bg-indigo-600 text-white shadow-xs'
                  : isLight
                  ? 'text-slate-600 hover:text-slate-900'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              <GitBranch className="h-3 w-3" />
              ノード ({nodes.length})
            </button>
            <button
              type="button"
              onClick={() => setTab('edges')}
              className={`inline-flex items-center justify-center gap-1 rounded-md py-1 text-[11px] font-semibold transition ${
                activeTab === 'edges'
                  ? 'bg-indigo-600 text-white shadow-xs'
                  : isLight
                  ? 'text-slate-600 hover:text-slate-900'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              <Link2 className="h-3 w-3" />
              {isContainedEdgeFallback ? '範囲内の線' : '接続線'} ({targetEdges.length})
            </button>
          </div>
        )}
      </div>

      {/* ===== ノード一括設定 ===== */}
      {activeTab === 'nodes' && nodes.length > 0 && (
        <div className="flex-1 space-y-3.5 overflow-y-auto p-3.5 text-[11px] font-medium">
          {/* 整列＆枠で囲む */}
          {cards.length > 0 && (
            <div className="flex flex-wrap gap-1">
              {(
                [
                  ['left', '左揃え'],
                  ['centerX', '左右中央'],
                  ['right', '右揃え'],
                  ['top', '上揃え'],
                  ['centerY', '上下中央'],
                  ['bottom', '下揃え'],
                  ['distributeX', '横等間隔'],
                  ['distributeY', '縦等間隔'],
                ] as const
              ).map(
                ([mode, label]) =>
                  cards.length >= (mode.startsWith('distribute') ? 3 : 2) && (
                    <button
                      key={mode}
                      type="button"
                      className={`rounded-md border px-2 py-1 text-[10.5px] transition ${btnIdle}`}
                      onClick={() => align(cardIds, mode)}
                    >
                      {label}
                    </button>
                  )
              )}
              <button
                type="button"
                className={`rounded-md border px-2 py-1 text-[10.5px] font-semibold transition ${
                  isLight
                    ? 'border-sky-300 bg-sky-50 text-sky-800 hover:bg-sky-100'
                    : 'border-sky-500/40 bg-sky-950/40 text-sky-200 hover:bg-sky-900/50'
                }`}
                onClick={() => wrap(cardIds)}
              >
                枠で囲む
              </button>
            </div>
          )}

          {/* 色・スタイル一律変更 */}
          <div className={`rounded-xl border p-2.5 space-y-2.5 ${subBoxClass}`}>
            <div className="flex items-center justify-between">
              <span className={`text-[11px] font-semibold ${labelTextClass}`}>
                色・スタイル（一律変更）
              </span>
              {nodes.some((n) => hasCustomColors(n.data.customColors)) && (
                <button
                  type="button"
                  onClick={() => updateNodeCustomColors(ids, null)}
                  className="text-[10px] font-semibold text-rose-500 hover:underline"
                >
                  カスタム色リセット
                </button>
              )}
            </div>

            {/* 基本8色 */}
            <div className="flex items-center gap-1.5">
              {(Object.keys(ACCENT_COLORS) as AccentColor[]).map((c) => (
                <button
                  key={c}
                  type="button"
                  title={ACCENT_COLORS[c].label}
                  aria-pressed={color === c}
                  className={`h-5 w-5 rounded-full transition-transform ${
                    color === c
                      ? 'scale-115 ring-2 ring-indigo-500 ring-offset-1'
                      : 'opacity-70 hover:opacity-100'
                  }`}
                  style={{ backgroundColor: ACCENT_COLORS[c].hex }}
                  onClick={() => update(ids, { color: c, customColors: undefined })}
                />
              ))}
            </div>

            {/* Mermaid風パレット */}
            <div>
              <div className="text-[10px] text-slate-400 mb-1">
                Mermaid風パレット（背景＋枠線＋文字）
              </div>
              <div className="flex flex-wrap gap-1.5">
                {MERMAID_COLOR_PRESETS.map((preset) => (
                  <button
                    key={preset.id}
                    type="button"
                    title={preset.label}
                    style={{ backgroundColor: preset.fill, borderColor: preset.stroke }}
                    className="h-5 w-5 rounded-md border-2 hover:scale-110 transition-transform"
                    onClick={() =>
                      update(ids, {
                        customColors: {
                          fill: preset.fill,
                          stroke: preset.stroke,
                          textColor: preset.textColor,
                        },
                      })
                    }
                  />
                ))}
              </div>
            </div>

            {/* 自由カラーピッカー */}
            <div className="grid grid-cols-3 gap-1.5 pt-0.5">
              {(
                [
                  ['fill', '背景', '#fef9c3'],
                  ['stroke', '枠線', '#ca8a04'],
                  ['textColor', '文字', '#0f172a'],
                ] as const
              ).map(([key, label, fallback]) => {
                const commonHex = common(
                  nodes.map((n) => normalizeHex(n.data.customColors?.[key]) ?? '')
                );
                return (
                  <label key={key} className="block space-y-0.5">
                    <span className="block text-[10px] text-slate-400">{label}</span>
                    <div className="flex items-center gap-1">
                      <input
                        type="color"
                        value={commonHex || fallback}
                        onChange={(e) =>
                          updateNodeCustomColors(ids, { [key]: e.target.value })
                        }
                        className="h-6 w-7 shrink-0 cursor-pointer rounded border border-slate-400/50 bg-transparent p-0"
                      />
                      <input
                        type="text"
                        value={commonHex ?? ''}
                        placeholder={commonHex === undefined ? '混在' : '自動'}
                        onChange={(e) =>
                          updateNodeCustomColors(ids, {
                            [key]: e.target.value || undefined,
                          })
                        }
                        className={`w-full min-w-0 rounded border px-1 py-0.5 font-mono text-[10px] outline-none ${inputClass}`}
                      />
                    </div>
                  </label>
                );
              })}
            </div>

            {/* 枠線スタイル */}
            <div>
              <div className="flex items-center justify-between mb-1">
                <span className="text-[10px] text-slate-400">枠線スタイル</span>
                {hasNodeStyleOverride && (
                  <button
                    type="button"
                    onClick={() =>
                      update(ids, { borderStyle: undefined, shape: undefined })
                    }
                    className="text-[10px] font-semibold text-indigo-500 hover:underline"
                  >
                    既定に戻す
                  </button>
                )}
              </div>
              <div className="grid grid-cols-3 gap-1">
                {(
                  [
                    ['solid', '実線枠'],
                    ['dashed', '破線枠'],
                    ['thick', '太線枠'],
                  ] as [NodeBorderStyle, string][]
                ).map(([val, lbl]) => (
                  <button
                    key={val}
                    type="button"
                    onClick={() => update(ids, { borderStyle: val })}
                    className={`rounded-md border py-1 text-[10.5px] font-semibold transition ${
                      borderStyle === val
                        ? 'border-indigo-500 bg-indigo-600 text-white'
                        : btnIdle
                    }`}
                  >
                    {lbl}
                  </button>
                ))}
              </div>
            </div>

            {/* ノード形状（カードのみ） */}
            {cards.length > 0 && (
              <div>
                <div className="text-[10px] text-slate-400 mb-1">
                  ノード形状（カード {cards.length}件）
                </div>
                <div className="grid grid-cols-3 gap-1">
                  {(Object.keys(NODE_SHAPE_META) as NodeShape[]).map((sh) => {
                    const meta = NODE_SHAPE_META[sh];
                    return (
                      <button
                        key={sh}
                        type="button"
                        title={meta.description}
                        onClick={() => update(cardIds, { shape: sh })}
                        className={`rounded-md border px-1.5 py-1 text-[10px] font-semibold transition ${
                          nodeShape === sh
                            ? 'border-indigo-500 bg-indigo-600 text-white'
                            : btnIdle
                        }`}
                      >
                        {meta.label} <span className="opacity-70">{meta.syntax}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          {/* 場所・時間・季節（ノード共通） */}
          <div className="space-y-2.5">
            {textField('location', project.locationAxisLabel, nodes)}
            {textField('timeLabel', project.timeAxisLabel, nodes)}
            {textField('seasonOrPhase', project.phaseAxisLabel, nodes)}
          </div>

          {/* カード専用の一括設定 */}
          {cards.length > 0 && (
            <>
              <h3 className={`border-t pt-3 text-xs font-bold ${headerBorderClass}`}>
                カードのみ一律変更（{cards.length}件）
              </h3>

              <label className="block">
                <span className={`text-[11px] font-semibold ${labelTextClass}`}>
                  ノード種別
                </span>
                <select
                  className={control}
                  value={kind ?? ''}
                  onChange={(e) => {
                    const next = e.target.value as FlowNodeKind;
                    update(cardIds, {
                      kind: next,
                      color: NODE_KIND_META[next].defaultColor,
                    });
                  }}
                >
                  {!kind && (
                    <option value="" disabled>
                      {MIXED_LABEL}
                    </option>
                  )}
                  {(Object.keys(NODE_KIND_META) as FlowNodeKind[])
                    .filter((k) => k !== 'lane')
                    .map((k) => (
                      <option key={k} value={k}>
                        {NODE_KIND_META[k].label}
                      </option>
                    ))}
                </select>
              </label>

              {textField('routeTag', 'ルート区分', cards)}
              {textField('saveNumber', 'セーブ番号', cards)}
              {textField('saveTiming', 'セーブタイミング', cards)}
              {textField('loadNumber', 'ロード番号', cards)}
              {textField('loadTiming', 'ロードタイミング', cards)}

              <label className="block">
                <span className={`text-[11px] font-semibold ${labelTextClass}`}>
                  表示状態
                </span>
                <select
                  className={control}
                  value={String(minimized ?? '')}
                  onChange={(e) =>
                    update(cardIds, { minimized: e.target.value === 'true' })
                  }
                >
                  {minimized === undefined && (
                    <option value="" disabled>
                      {MIXED_LABEL}
                    </option>
                  )}
                  <option value="false">展開（通常表示）</option>
                  <option value="true">最小化</option>
                </select>
              </label>

              {spoilerField('spoilerMasked', '伏せ字')}
              {spoilerField('branchCollapsed', '以降を非表示')}

              {/* 所属する枠 / レーンへ一括リンク */}
              {allLanes.length > 0 && (
                <div
                  className={`rounded-xl border p-2.5 space-y-2 ${
                    isLight
                      ? 'border-sky-200 bg-sky-50/40'
                      : 'border-sky-500/25 bg-sky-950/15'
                  }`}
                >
                  <div
                    className={`flex items-center gap-1.5 text-[11px] font-bold ${
                      isLight ? 'text-sky-800' : 'text-sky-300'
                    }`}
                  >
                    <Layers className="h-3.5 w-3.5" />
                    <span>所属する枠 / レーン（一括リンク）</span>
                  </div>
                  <div className="space-y-1.5">
                    {allLanes.map((lane) => {
                      const linked = new Set(lane.data.laneLinkedNodeIds ?? []);
                      const memberCount = cardIds.filter((cid) => linked.has(cid)).length;
                      return (
                        <div
                          key={lane.id}
                          className={`flex items-center justify-between gap-1.5 rounded-lg border px-2 py-1 ${
                            isLight
                              ? 'border-slate-200 bg-white'
                              : 'border-slate-800 bg-slate-900/90'
                          }`}
                        >
                          <div className="min-w-0">
                            <div className="truncate font-semibold text-[11px]">
                              {lane.data.title || '無題の枠'}
                            </div>
                            <div className="text-[10px] text-slate-400">
                              {memberCount} / {cardIds.length}件 所属
                            </div>
                          </div>
                          <div className="flex shrink-0 gap-1">
                            {memberCount < cardIds.length && (
                              <button
                                type="button"
                                onClick={() => linkNodesToLane(lane.id, cardIds, 'add')}
                                className="rounded bg-sky-600 px-1.5 py-0.5 text-[10px] font-semibold text-white hover:bg-sky-500 transition"
                              >
                                追加
                              </button>
                            )}
                            {memberCount > 0 && (
                              <button
                                type="button"
                                onClick={() => linkNodesToLane(lane.id, cardIds, 'remove')}
                                className="rounded bg-rose-500/15 px-1.5 py-0.5 text-[10px] font-semibold text-rose-500 hover:bg-rose-600 hover:text-white transition"
                              >
                                解除
                              </button>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* 登場名簿（キャラクター・場所・要素）への一括リンク */}
              {!masked && (project.entities?.length ?? 0) > 0 && (
                <div className={`rounded-xl border p-2.5 space-y-2 ${subBoxClass}`}>
                  <div className="flex items-center gap-1.5 text-[11px] font-bold">
                    <Users className="h-3.5 w-3.5 text-indigo-500" />
                    <span>登場名簿（一括参加・解除）</span>
                  </div>
                  <div className="space-y-1 max-h-36 overflow-y-auto">
                    {(project.entities ?? []).map((ent) => {
                      const attachedCount = cards.filter((c) =>
                        c.data.entityIds?.includes(ent.id)
                      ).length;
                      return (
                        <div
                          key={ent.id}
                          className={`flex items-center justify-between gap-1.5 rounded-lg border px-2 py-1 ${
                            isLight
                              ? 'border-slate-200 bg-white'
                              : 'border-slate-800 bg-slate-900/90'
                          }`}
                        >
                          <span className="truncate font-semibold text-[11px]">
                            {ent.avatarEmoji ?? ''} {ent.name}{' '}
                            <span className="text-[10px] text-slate-400">
                              ({attachedCount}/{cardIds.length})
                            </span>
                          </span>
                          <div className="flex shrink-0 gap-1">
                            {attachedCount < cardIds.length && (
                              <button
                                type="button"
                                onClick={() =>
                                  toggleEntityOnNodes(cardIds, ent.id, true)
                                }
                                className="rounded bg-indigo-600 px-1.5 py-0.5 text-[10px] font-semibold text-white hover:bg-indigo-500 transition"
                              >
                                追加
                              </button>
                            )}
                            {attachedCount > 0 && (
                              <button
                                type="button"
                                onClick={() =>
                                  toggleEntityOnNodes(cardIds, ent.id, false)
                                }
                                className="rounded bg-rose-500/15 px-1.5 py-0.5 text-[10px] font-semibold text-rose-500 hover:bg-rose-600 hover:text-white transition"
                              >
                                解除
                              </button>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* 別ボードへのジャンプ接続（一括） */}
              {!masked && otherBoards.length > 0 && (
                <div
                  className={`rounded-xl border p-2.5 space-y-1.5 ${
                    isLight
                      ? 'border-violet-200 bg-violet-50/50'
                      : 'border-violet-500/30 bg-violet-950/20'
                  }`}
                >
                  <div
                    className={`flex items-center gap-1.5 text-[11px] font-bold ${
                      isLight ? 'text-violet-800' : 'text-violet-300'
                    }`}
                  >
                    <ExternalLink className="h-3.5 w-3.5" />
                    <span>別ボードへのジャンプ接続</span>
                  </div>
                  <select
                    className={control}
                    value={linkedBoardId === undefined ? '__mixed__' : linkedBoardId}
                    onChange={(e) => {
                      const nextBoard = e.target.value || undefined;
                      update(cardIds, {
                        linkedBoardId: nextBoard,
                        linkedNodeId: undefined,
                      });
                    }}
                  >
                    {linkedBoardId === undefined && (
                      <option value="__mixed__" disabled>
                        {MIXED_LABEL}
                      </option>
                    )}
                    <option value="">（接続なし）</option>
                    {otherBoards.map((b) => (
                      <option key={b.id} value={b.id}>
                        [{b.category}] {b.name}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {/* カスタム項目 */}
              {!masked && (
                <div className={`rounded-xl border p-2.5 space-y-2 ${subBoxClass}`}>
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-bold">カスタム項目</span>
                    <button
                      type="button"
                      onClick={onOpenCustomFields}
                      className={`inline-flex items-center gap-1 rounded px-2 py-0.5 text-[10px] transition ${
                        isLight
                          ? 'bg-indigo-50 text-indigo-700 hover:bg-indigo-100'
                          : 'bg-slate-800 text-indigo-300 hover:bg-slate-700'
                      }`}
                    >
                      <SlidersHorizontal className="h-3 w-3" />
                      管理
                    </button>
                  </div>
                  {project.customFields.length === 0 ? (
                    <p className="text-[10.5px] text-slate-500">
                      カスタム項目はまだありません。
                    </p>
                  ) : (
                    project.customFields.map((field) => {
                      const bool = field.type === 'boolean';
                      const value = common(
                        cards.map((n) => {
                          const v = n.data.customValues?.[field.id];
                          return bool ? Boolean(v) : v ?? '';
                        })
                      );
                      const setValue = (v: string | number | boolean) =>
                        update(cardIds, { customValues: { [field.id]: v } });
                      return (
                        <label className="block" key={field.id}>
                          <span className={`text-[11px] ${labelTextClass}`}>
                            {field.name}
                          </span>
                          {bool || field.type === 'select' ? (
                            <select
                              className={control}
                              value={value === undefined ? '__mixed__' : String(value)}
                              onChange={(e) =>
                                setValue(
                                  bool ? e.target.value === 'true' : e.target.value
                                )
                              }
                            >
                              {value === undefined && (
                                <option value="__mixed__" disabled>
                                  {MIXED_LABEL}
                                </option>
                              )}
                              {bool ? (
                                <>
                                  <option value="true">ON</option>
                                  <option value="false">OFF</option>
                                </>
                              ) : (
                                <>
                                  <option value="">（未選択）</option>
                                  {field.options?.map((opt) => (
                                    <option key={opt} value={opt}>
                                      {opt}
                                    </option>
                                  ))}
                                </>
                              )}
                            </select>
                          ) : (
                            <input
                              className={control}
                              type={field.type}
                              value={String(value ?? '')}
                              placeholder={
                                value === undefined ? MIXED_LABEL : field.placeholder
                              }
                              onChange={(e) =>
                                setValue(
                                  field.type === 'number' && e.target.value !== ''
                                    ? Number(e.target.value)
                                    : e.target.value
                                )
                              }
                            />
                          )}
                        </label>
                      );
                    })
                  )}
                </div>
              )}
            </>
          )}
        </div>
      )}

      {/* ===== 接続線（エッジ）一括設定 ===== */}
      {activeTab === 'edges' && targetEdges.length > 0 && (
        <div className="flex-1 space-y-3.5 overflow-y-auto p-3.5 text-xs">
          {isContainedEdgeFallback && (
            <div
              className={`rounded-xl border p-2.5 text-[11px] space-y-1.5 ${
                isLight
                  ? 'border-indigo-200 bg-indigo-50/70 text-indigo-900'
                  : 'border-indigo-500/30 bg-indigo-950/30 text-indigo-200'
              }`}
            >
              <p className="leading-relaxed">
                範囲選択したノード間をつなぐ接続線 <strong>{targetEdges.length}本</strong>{' '}
                に一律適用します。
              </p>
              <button
                type="button"
                onClick={() => setSelection([], targetEdgeIds)}
                className="rounded-md bg-indigo-600 px-2 py-1 text-[10.5px] font-semibold text-white hover:bg-indigo-500 transition"
              >
                これらの接続線だけを選択状態にする
              </button>
            </div>
          )}

          {/* ラベル一括設定 */}
          <div>
            <div className="flex items-center justify-between mb-1">
              <label className={`text-[11px] font-semibold ${labelTextClass}`}>
                ラベル（選択肢・分岐条件）
              </label>
              {targetEdges.some((e) => Boolean(e.label)) && (
                <button
                  type="button"
                  onClick={() => updateEdgeProps(targetEdgeIds, { label: '' })}
                  className="text-[10px] text-slate-400 hover:text-rose-500 transition"
                >
                  クリア
                </button>
              )}
            </div>
            <input
              type="text"
              value={edgeLabel ?? ''}
              placeholder={edgeLabel === undefined ? MIXED_LABEL : '例: 選択肢A / 成功'}
              onChange={(e) =>
                updateEdgeProps(targetEdgeIds, { label: e.target.value })
              }
              className={`w-full rounded-lg border px-2.5 py-1.5 text-xs outline-none ${inputClass}`}
            />
            <div className="mt-1.5 flex flex-wrap gap-1">
              {EDGE_QUICK_LABELS.map((lbl) => (
                <button
                  key={lbl}
                  type="button"
                  onClick={() => updateEdgeProps(targetEdgeIds, { label: lbl })}
                  className={`rounded px-2 py-0.5 text-[10px] transition ${
                    isLight
                      ? 'bg-slate-100 text-slate-700 hover:bg-indigo-600 hover:text-white'
                      : 'bg-slate-800 text-slate-300 hover:bg-indigo-600 hover:text-white'
                  }`}
                >
                  {lbl}
                </button>
              ))}
            </div>
          </div>

          {/* ラベル表示位置・見た目 */}
          <div className={`rounded-xl border p-2.5 space-y-2.5 ${subBoxClass}`}>
            <div className="flex items-center justify-between gap-2">
              <span className={`text-[11px] font-semibold ${labelTextClass}`}>
                ラベル表示位置
              </span>
              <div className="flex items-center gap-2">
                {hasEdgeLabelOverride && (
                  <button
                    type="button"
                    onClick={() =>
                      updateEdgeProps(targetEdgeIds, {
                        labelPosition: null,
                        labelStyle: null,
                        labelOffsetX: 0,
                        labelOffsetY: 0,
                      })
                    }
                    className="text-[10px] font-semibold text-rose-500 hover:underline"
                  >
                    既定に戻す
                  </button>
                )}
                <button
                  type="button"
                  onClick={onOpenDefaultsSettings}
                  className="text-[10px] font-semibold text-indigo-500 hover:underline"
                >
                  デフォルト設定
                </button>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-1">
              {(
                [
                  ['center', '中央 (Mermaid)'],
                  ['source', '始点寄り'],
                  ['target', '終点寄り'],
                  ['auto', '自動回避'],
                ] as [EdgeLabelPosition, string][]
              ).map(([pos, lbl]) => (
                <button
                  key={pos}
                  type="button"
                  onClick={() =>
                    updateEdgeProps(targetEdgeIds, { labelPosition: pos })
                  }
                  className={`rounded-md border py-1 text-[10.5px] font-semibold transition ${
                    edgeLabelPos === pos
                      ? 'border-indigo-500 bg-indigo-600 text-white'
                      : btnIdle
                  }`}
                >
                  {lbl}
                </button>
              ))}
            </div>

            <div>
              <div className="text-[10px] text-slate-400 mb-1">ラベルの見た目</div>
              <div className="grid grid-cols-2 gap-1">
                {(
                  [
                    ['mermaid', 'Mermaid風（線上）'],
                    ['card', 'カード枠'],
                  ] as [EdgeLabelStyle, string][]
                ).map(([st, lbl]) => (
                  <button
                    key={st}
                    type="button"
                    onClick={() =>
                      updateEdgeProps(targetEdgeIds, { labelStyle: st })
                    }
                    className={`rounded-md border py-1 text-[10.5px] font-semibold transition ${
                      edgeLabelStyle === st
                        ? 'border-indigo-500 bg-indigo-600 text-white'
                        : btnIdle
                    }`}
                  >
                    {lbl}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* 線の種類＆矢印の向き */}
          <div className={`rounded-xl border p-2.5 space-y-2.5 ${subBoxClass}`}>
            <div>
              <div className="flex items-center justify-between mb-1">
                <span className={`text-[11px] font-semibold ${labelTextClass}`}>
                  線の種類（Mermaid記法）
                </span>
                {hasEdgeLineOverride && (
                  <button
                    type="button"
                    onClick={() =>
                      updateEdgeProps(targetEdgeIds, {
                        lineStyle: null,
                        arrowType: null,
                        curveStyle: null,
                      })
                    }
                    className="text-[10px] font-semibold text-rose-500 hover:underline"
                  >
                    既定に戻す
                  </button>
                )}
              </div>
              <div className="grid grid-cols-3 gap-1">
                {(
                  [
                    ['solid', '実線 -->'],
                    ['dashed', '破線 -.->'],
                    ['thick', '太線 ==>'],
                  ] as [EdgeLineStyle, string][]
                ).map(([st, lbl]) => (
                  <button
                    key={st}
                    type="button"
                    onClick={() =>
                      updateEdgeProps(targetEdgeIds, { lineStyle: st })
                    }
                    className={`rounded-md border py-1 text-[10px] font-semibold transition ${
                      edgeLineStyle === st
                        ? 'border-indigo-500 bg-indigo-600 text-white'
                        : btnIdle
                    }`}
                  >
                    {lbl}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <div className={`text-[11px] font-semibold mb-1 ${labelTextClass}`}>
                矢印の向き
              </div>
              <div className="grid grid-cols-3 gap-1">
                {(
                  [
                    ['arrow', '片矢印 -->'],
                    ['both', '両矢印 <-->'],
                    ['none', '線のみ ---'],
                  ] as [EdgeArrowType, string][]
                ).map(([ar, lbl]) => (
                  <button
                    key={ar}
                    type="button"
                    onClick={() =>
                      updateEdgeProps(targetEdgeIds, { arrowType: ar })
                    }
                    className={`rounded-md border py-1 text-[10px] font-semibold transition ${
                      edgeArrowType === ar
                        ? 'border-indigo-500 bg-indigo-600 text-white'
                        : btnIdle
                    }`}
                  >
                    {lbl}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <div className={`text-[11px] font-semibold mb-1 ${labelTextClass}`}>
                線の軌道（カーブ形状）
              </div>
              <div className="grid grid-cols-3 gap-1">
                {(Object.keys(EDGE_CURVE_STYLE_META) as EdgeCurveStyle[]).map((cs) => (
                  <button
                    key={cs}
                    type="button"
                    title={EDGE_CURVE_STYLE_META[cs].description}
                    onClick={() =>
                      updateEdgeProps(targetEdgeIds, { curveStyle: cs })
                    }
                    className={`rounded-md border py-1 text-[10px] font-semibold transition ${
                      edgeCurveStyle === cs
                        ? 'border-indigo-500 bg-indigo-600 text-white'
                        : btnIdle
                    }`}
                  >
                    {EDGE_CURVE_STYLE_META[cs].shortLabel}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* 線の色 */}
          <div className={`rounded-xl border p-2.5 space-y-2 ${subBoxClass}`}>
            <div className="flex items-center justify-between">
              <span className={`text-[11px] font-semibold ${labelTextClass}`}>
                線の色
              </span>
              {hasEdgeColor && (
                <button
                  type="button"
                  onClick={() =>
                    updateEdgeProps(targetEdgeIds, {
                      color: null,
                      customColor: null,
                    })
                  }
                  className="text-[10px] font-semibold text-rose-500 hover:underline"
                >
                  標準色に戻す
                </button>
              )}
            </div>
            <div className="flex items-center gap-1.5">
              {(Object.keys(ACCENT_COLORS) as AccentColor[]).map((c) => (
                <button
                  key={c}
                  type="button"
                  title={ACCENT_COLORS[c].label}
                  onClick={() => updateEdgeProps(targetEdgeIds, { color: c })}
                  style={{ backgroundColor: ACCENT_COLORS[c].hex }}
                  className={`h-5 w-5 rounded-full transition-transform ${
                    edgeColor === c
                      ? 'scale-115 ring-2 ring-indigo-500 ring-offset-1'
                      : 'opacity-70 hover:opacity-100'
                  }`}
                />
              ))}
            </div>
            <div className="flex items-center gap-2 pt-0.5">
              <span className="text-[10px] text-slate-400">カスタム色:</span>
              <input
                type="color"
                value={edgeCustomColor || '#6366f1'}
                onChange={(e) =>
                  updateEdgeProps(targetEdgeIds, { customColor: e.target.value })
                }
                className="h-6 w-8 cursor-pointer rounded border border-slate-400/50 bg-transparent p-0"
              />
              <input
                type="text"
                value={edgeCustomColor ?? ''}
                placeholder={edgeCustomColor === undefined ? '混在' : '#6366f1'}
                onChange={(e) =>
                  updateEdgeProps(targetEdgeIds, {
                    customColor: e.target.value || null,
                  })
                }
                className={`flex-1 rounded border px-1.5 py-0.5 font-mono text-[10.5px] outline-none ${inputClass}`}
              />
            </div>
          </div>

          {/* 流れアニメーション */}
          <label className="block">
            <span className={`text-[11px] font-semibold ${labelTextClass}`}>
              流れアニメーション
            </span>
            <select
              className={control}
              value={String(edgeAnimated ?? '')}
              onChange={(e) =>
                updateEdgeProps(targetEdgeIds, {
                  animated: e.target.value === 'true',
                })
              }
            >
              {edgeAnimated === undefined && (
                <option value="" disabled>
                  {MIXED_LABEL}
                </option>
              )}
              <option value="true">ON（アニメーション表示）</option>
              <option value="false">OFF（通常表示）</option>
            </select>
          </label>

          {/* 一括削除 */}
          <button
            type="button"
            onClick={() => deleteEdge(targetEdgeIds)}
            className="flex w-full items-center justify-center gap-1.5 rounded-lg border border-rose-500/40 bg-rose-500/10 py-1.5 text-[11px] font-semibold text-rose-500 hover:bg-rose-600 hover:text-white transition"
          >
            <Unlink className="h-3.5 w-3.5" />
            対象の接続線 {targetEdges.length}本をすべて切り離す
          </button>
        </div>
      )}
    </aside>
  );
}
