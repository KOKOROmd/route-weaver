import React, { memo, useMemo, useState } from 'react';
import { Handle, Position, type NodeProps } from '@xyflow/react';
import {
  Clapperboard,
  GitBranch,
  ShieldCheck,
  ExternalLink,
  Flag,
  StickyNote,
  MapPin,
  Clock,
  Sparkles,
  ArrowDown,
  ArrowRight,
  Split,
  Tag,
  Minimize2,
  Maximize2,
  Link2,
  Unlink,
} from 'lucide-react';
import type { AppFlowNode, FlowNodeKind } from '../../types/flowchart';
import { ACCENT_COLORS, NODE_KIND_META, UI_THEMES } from '../../utils/colors';
import { useFlowStore } from '../../store/useFlowStore';

const KIND_ICONS: Record<FlowNodeKind, React.ComponentType<{ className?: string }>> = {
  scene: Clapperboard,
  branch: GitBranch,
  condition: ShieldCheck,
  portal: ExternalLink,
  ending: Flag,
  note: StickyNote,
  lane: Sparkles,
};

export const FlowCardNode = memo(({ id, data, selected }: NodeProps<AppFlowNode>) => {
  const uiTheme = useFlowStore((s) => s.uiTheme);
  const isLight = UI_THEMES[uiTheme].isLight;
  const theme = ACCENT_COLORS[data.color] ?? ACCENT_COLORS.indigo;
  const kindMeta = NODE_KIND_META[data.kind] ?? NODE_KIND_META.scene;
  const Icon = KIND_ICONS[data.kind] ?? Clapperboard;

  const project = useFlowStore((s) =>
    s.projects.find((p) => p.id === s.activeProjectId) ?? s.projects[0]
  );
  const board = useMemo(
    () =>
      project.boards.find((b) => b.id === project.activeBoardId) ??
      project.boards[0],
    [project]
  );

  const searchQuery = useFlowStore((s) => s.searchQuery);
  const filterRouteTag = useFlowStore((s) => s.filterRouteTag);
  const filterLocation = useFlowStore((s) => s.filterLocation);

  const connectMode = useFlowStore((s) => s.connectMode);
  const connectSourceNodeId = useFlowStore((s) => s.connectSourceNodeId);
  const startConnectFromNode = useFlowStore((s) => s.startConnectFromNode);
  const laneLinkTargetLaneId = useFlowStore((s) => s.laneLinkTargetLaneId);

  const addConnectedChild = useFlowStore((s) => s.addConnectedChild);
  const addBranchPair = useFlowStore((s) => s.addBranchPair);
  const setActiveBoard = useFlowStore((s) => s.setActiveBoard);
  const updateNodeData = useFlowStore((s) => s.updateNodeData);
  const toggleNodeMinimized = useFlowStore((s) => s.toggleNodeMinimized);

  const [isEditingTitle, setIsEditingTitle] = useState(false);

  const linkedBoard = data.linkedBoardId
    ? project.boards.find((b) => b.id === data.linkedBoardId)
    : undefined;
  const linkedNode =
    linkedBoard && data.linkedNodeId
      ? linkedBoard.nodes.find((n) => n.id === data.linkedNodeId)
      : undefined;

  // 枠リンク選択モード中の状態判定
  const isLaneLinkMode = Boolean(laneLinkTargetLaneId);
  const isLinkedToTargetLane = useMemo(() => {
    if (!laneLinkTargetLaneId) return false;
    const lane = board.nodes.find((n) => n.id === laneLinkTargetLaneId);
    return Boolean(lane?.data.laneLinkedNodeIds?.includes(id));
  }, [laneLinkTargetLaneId, board.nodes, id]);

  // 接続モード中の状態判定
  const isConnectSource = connectMode && connectSourceNodeId === id;
  const isAlreadyConnectedToSource = useMemo(() => {
    if (!connectMode || !connectSourceNodeId || connectSourceNodeId === id) {
      return false;
    }
    return board.edges.some(
      (e) =>
        (e.source === connectSourceNodeId && e.target === id) ||
        (e.source === id && e.target === connectSourceNodeId)
    );
  }, [connectMode, connectSourceNodeId, id, board.edges]);

  // 検索・フィルタ一致判定
  const hasActiveFilter =
    searchQuery.trim() !== '' ||
    filterRouteTag.trim() !== '' ||
    filterLocation.trim() !== '';

  let matchesFilter = true;
  if (searchQuery.trim()) {
    const q = searchQuery.toLowerCase();
    const customText = Object.values(data.customValues ?? {})
      .map(String)
      .join(' ')
      .toLowerCase();
    const haystack = [
      data.title,
      data.summary,
      data.location,
      data.timeLabel,
      data.seasonOrPhase,
      data.routeTag,
      customText,
    ]
      .join(' ')
      .toLowerCase();
    if (!haystack.includes(q)) matchesFilter = false;
  }
  if (filterRouteTag && data.routeTag !== filterRouteTag) {
    matchesFilter = false;
  }
  if (filterLocation && data.location !== filterLocation) {
    matchesFilter = false;
  }

  const visibleCustomFields = project.customFields.filter((cf) => {
    if (!cf.showOnCard) return false;
    const val = data.customValues?.[cf.id];
    return val !== undefined && val !== '' && val !== false;
  });

  const dimmed = hasActiveFilter && !matchesFilter;
  const highlighted = hasActiveFilter && matchesFilter;
  const isMinimized = Boolean(data.minimized);

  const cardBg = isLight ? theme.lightBg : theme.bg;
  const cardBorder = isLight ? theme.lightBorder : theme.border;
  const headerBg = isLight ? theme.lightHeaderBg : theme.headerBg;
  const badgeBg = isLight ? theme.lightBadgeBg : theme.badgeBg;
  const badgeText = isLight ? theme.lightBadgeText : theme.badgeText;

  const handleCommonClass = isLight
    ? '!h-3.5 !w-3.5 !border-2 !border-white !bg-indigo-500 shadow transition-transform hover:scale-135'
    : '!h-3.5 !w-3.5 !border-2 !border-slate-900 !bg-indigo-400 shadow transition-transform hover:scale-135';

  return (
    <div
      className={`group relative ${
        isMinimized ? 'w-[235px]' : 'w-[292px]'
      } rounded-xl border transition-all duration-150 ${cardBg} ${cardBorder} ${
        isLaneLinkMode && isLinkedToTargetLane
          ? 'ring-3 ring-sky-400 shadow-[0_0_24px_rgba(14,165,233,0.4)] cursor-pointer'
          : isLaneLinkMode
          ? 'hover:ring-3 hover:ring-sky-400 cursor-pointer'
          : isConnectSource
          ? 'ring-3 ring-emerald-400 shadow-[0_0_28px_rgba(16,185,129,0.45)]'
          : connectMode && connectSourceNodeId && isAlreadyConnectedToSource
          ? 'ring-2 ring-rose-400/80 hover:ring-rose-500 cursor-pointer'
          : connectMode && connectSourceNodeId
          ? 'hover:ring-3 hover:ring-emerald-400 cursor-pointer'
          : selected
          ? 'ring-2 ring-indigo-500 shadow-[0_8px_28px_rgba(99,102,241,0.3)]'
          : highlighted
          ? 'ring-2 ring-amber-400 shadow-[0_0_22px_rgba(245,158,11,0.32)]'
          : isLight
          ? 'shadow-md shadow-slate-900/8 hover:border-slate-400'
          : 'shadow-lg shadow-black/40 hover:border-slate-400/70'
      } ${dimmed ? 'opacity-25' : 'opacity-100'}`}
    >
      {/* 4方向の大きめ接続ハンドル（ドラッグでも簡単に線をつなげる） */}
      <Handle
        type="target"
        position={Position.Top}
        id="top"
        className={handleCommonClass}
      />
      <Handle
        type="target"
        position={Position.Left}
        id="left"
        className={handleCommonClass}
      />
      <Handle
        type="source"
        position={Position.Bottom}
        id="bottom"
        className={handleCommonClass}
      />
      <Handle
        type="source"
        position={Position.Right}
        id="right"
        className={handleCommonClass}
      />

      {/* 枠リンク選択モード時のオーバーレイバッジ */}
      {isLaneLinkMode && (
        <div className="pointer-events-none absolute -top-3 right-2 z-20">
          {isLinkedToTargetLane ? (
            <span className="inline-flex items-center gap-1 rounded-full bg-sky-600 px-2 py-0.5 text-[10px] font-bold text-white shadow">
              <Link2 className="h-2.5 w-2.5" />
              枠にリンク中（クリックで解除）
            </span>
          ) : (
            <span className="hidden group-hover:inline-flex items-center gap-1 rounded-full bg-sky-600 px-2 py-0.5 text-[10px] font-bold text-white shadow">
              <Link2 className="h-2.5 w-2.5" />
              クリックで枠にリンク
            </span>
          )}
        </div>
      )}

      {/* 接続モード時のオーバーレイバッジ */}
      {connectMode && connectSourceNodeId && (
        <div className="pointer-events-none absolute -top-3 right-2 z-20">
          {isConnectSource ? (
            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-600 px-2 py-0.5 text-[10px] font-bold text-white shadow">
              <Link2 className="h-2.5 w-2.5" />
              接続元（相手をクリック）
            </span>
          ) : isAlreadyConnectedToSource ? (
            <span className="inline-flex items-center gap-1 rounded-full bg-rose-600 px-2 py-0.5 text-[10px] font-bold text-white shadow">
              <Unlink className="h-2.5 w-2.5" />
              クリックで切り離す
            </span>
          ) : (
            <span className="hidden group-hover:inline-flex items-center gap-1 rounded-full bg-emerald-600 px-2 py-0.5 text-[10px] font-bold text-white shadow">
              <Link2 className="h-2.5 w-2.5" />
              クリックでここへ接続
            </span>
          )}
        </div>
      )}

      {/* カードヘッダー：種別・ルートタグ・接続ボタン・最小化トグル */}
      <div
        className={`flex items-center justify-between gap-1 ${
          isMinimized ? 'rounded-t-xl' : 'rounded-t-xl'
        } border-b ${
          isLight ? 'border-slate-200/90' : 'border-white/10'
        } px-2.5 py-1.5 ${headerBg}`}
      >
        <div className="flex items-center gap-1.5 min-w-0">
          <Icon className={`h-3.5 w-3.5 shrink-0 ${badgeText}`} />
          <span className={`truncate text-[11px] font-semibold tracking-wide ${badgeText}`}>
            {kindMeta.label.split(' ')[0]}
          </span>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          {data.routeTag && !isMinimized && (
            <span
              className={`inline-flex max-w-[105px] items-center gap-1 truncate rounded-full px-2 py-0.5 text-[10px] font-medium border ${
                isLight ? 'border-black/10' : 'border-white/10'
              } ${badgeBg} ${badgeText}`}
              title={`ルート: ${data.routeTag}`}
            >
              <Tag className="h-2.5 w-2.5 shrink-0" />
              <span className="truncate">{data.routeTag}</span>
            </span>
          )}

          {/* このノードから別ノードへクリック接続するボタン */}
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              startConnectFromNode(id);
            }}
            title="他のノードとクリックで接続・切り離し"
            className={`nodrag rounded p-1 transition ${
              isConnectSource
                ? 'bg-emerald-600 text-white'
                : isLight
                ? 'text-slate-500 hover:bg-slate-200 hover:text-indigo-600'
                : 'text-slate-400 hover:bg-slate-700 hover:text-emerald-300'
            }`}
          >
            <Link2 className="h-3 w-3" />
          </button>

          {/* 最小表示 / 通常表示 切り替えボタン */}
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              toggleNodeMinimized(id);
            }}
            title={isMinimized ? '詳細表示に戻す' : '最小表示に折りたたむ'}
            className={`nodrag rounded p-1 transition ${
              isLight
                ? 'text-slate-500 hover:bg-slate-200 hover:text-slate-900'
                : 'text-slate-400 hover:bg-slate-700 hover:text-white'
            }`}
          >
            {isMinimized ? (
              <Maximize2 className="h-3 w-3" />
            ) : (
              <Minimize2 className="h-3 w-3" />
            )}
          </button>
        </div>
      </div>

      {/* ===== 最小表示モード（コンパクト表示） ===== */}
      {isMinimized ? (
        <div className="px-2.5 py-2 space-y-1">
          <div className="flex items-center justify-between gap-1.5">
            {isEditingTitle ? (
              <input
                type="text"
                autoFocus
                value={data.title}
                onChange={(e) => updateNodeData(id, { title: e.target.value })}
                onBlur={() => setIsEditingTitle(false)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === 'Escape') {
                    setIsEditingTitle(false);
                  }
                }}
                className={`nodrag w-full rounded px-1.5 py-0.5 text-xs font-bold outline-none ring-1 ring-indigo-400 ${
                  isLight ? 'bg-slate-100 text-slate-900' : 'bg-slate-800 text-white'
                }`}
              />
            ) : (
              <div
                onDoubleClick={() => setIsEditingTitle(true)}
                title={`${data.title}\n（ダブルクリックでタイトル編集）`}
                className={`truncate text-xs font-bold cursor-text ${
                  isLight ? 'text-slate-800' : 'text-slate-100'
                }`}
              >
                {data.title || '（無題）'}
              </div>
            )}

            {linkedBoard && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setActiveBoard(linkedBoard.id, data.linkedNodeId);
                }}
                title={`遷移先: ${linkedBoard.name} へジャンプ`}
                className="nodrag shrink-0 rounded bg-violet-500/20 p-1 text-violet-500 hover:bg-violet-500 hover:text-white transition"
              >
                <ExternalLink className="h-3 w-3" />
              </button>
            )}
          </div>

          {(data.timeLabel || data.location) && (
            <div className="flex items-center gap-1.5 text-[10px]">
              {data.timeLabel && (
                <span
                  className={`inline-flex items-center gap-0.5 truncate ${
                    isLight ? 'text-amber-700' : 'text-amber-300'
                  }`}
                >
                  <Clock className="h-2.5 w-2.5 shrink-0" />
                  <span className="max-w-[95px] truncate">{data.timeLabel}</span>
                </span>
              )}
              {data.location && (
                <span
                  className={`inline-flex items-center gap-0.5 truncate ${
                    isLight ? 'text-emerald-700' : 'text-emerald-300'
                  }`}
                >
                  <MapPin className="h-2.5 w-2.5 shrink-0" />
                  <span className="max-w-[95px] truncate">{data.location}</span>
                </span>
              )}
            </div>
          )}
        </div>
      ) : (
        /* ===== 通常表示モード ===== */
        <>
          {/* 場所・時間（ターン数・季節・話数）専用バー */}
          {(data.location || data.timeLabel || data.seasonOrPhase) && (
            <div
              className={`flex flex-wrap items-center gap-1.5 border-b px-3 py-1.5 text-[11px] ${
                isLight
                  ? 'border-slate-200 bg-slate-50/90'
                  : 'border-slate-800/90 bg-slate-950/60'
              }`}
            >
              {data.location && (
                <span
                  className={`inline-flex items-center gap-1 rounded px-1.5 py-0.5 border ${
                    isLight
                      ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                      : 'bg-slate-800/90 text-emerald-300 border-emerald-500/20'
                  }`}
                  title={`${project.locationAxisLabel}: ${data.location}`}
                >
                  <MapPin
                    className={`h-3 w-3 shrink-0 ${
                      isLight ? 'text-emerald-600' : 'text-emerald-400'
                    }`}
                  />
                  <span className="max-w-[125px] truncate">{data.location}</span>
                </span>
              )}
              {data.timeLabel && (
                <span
                  className={`inline-flex items-center gap-1 rounded px-1.5 py-0.5 border ${
                    isLight
                      ? 'bg-amber-50 text-amber-900 border-amber-200'
                      : 'bg-slate-800/90 text-amber-200 border-amber-500/20'
                  }`}
                  title={`${project.timeAxisLabel}: ${data.timeLabel}`}
                >
                  <Clock
                    className={`h-3 w-3 shrink-0 ${
                      isLight ? 'text-amber-600' : 'text-amber-400'
                    }`}
                  />
                  <span className="max-w-[120px] truncate">{data.timeLabel}</span>
                </span>
              )}
              {data.seasonOrPhase && (
                <span
                  className={`inline-flex items-center gap-1 rounded px-1.5 py-0.5 border ${
                    isLight
                      ? 'bg-sky-50 text-sky-800 border-sky-200'
                      : 'bg-slate-800/90 text-sky-200 border-sky-500/20'
                  }`}
                  title={`${project.phaseAxisLabel}: ${data.seasonOrPhase}`}
                >
                  <Sparkles
                    className={`h-2.5 w-2.5 shrink-0 ${
                      isLight ? 'text-sky-600' : 'text-sky-400'
                    }`}
                  />
                  <span className="max-w-[110px] truncate">
                    {data.seasonOrPhase}
                  </span>
                </span>
              )}
            </div>
          )}

          {/* メイン本文：タイトル・概要 */}
          <div className="px-3 py-2.5 space-y-1.5">
            {isEditingTitle ? (
              <input
                type="text"
                autoFocus
                value={data.title}
                onChange={(e) => updateNodeData(id, { title: e.target.value })}
                onBlur={() => setIsEditingTitle(false)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === 'Escape') {
                    setIsEditingTitle(false);
                  }
                }}
                className={`nodrag w-full rounded px-2 py-0.5 text-sm font-bold outline-none ring-1 ring-indigo-400 ${
                  isLight ? 'bg-slate-100 text-slate-900' : 'bg-slate-800 text-white'
                }`}
              />
            ) : (
              <div
                onDoubleClick={() => setIsEditingTitle(true)}
                title="ダブルクリックでタイトルを直接編集"
                className={`text-[13.5px] font-bold leading-snug cursor-text ${
                  isLight ? 'text-slate-900' : 'text-slate-100'
                }`}
              >
                {data.title || '（無題のノード）'}
              </div>
            )}

            {data.summary && (
              <p
                className={`line-clamp-3 text-xs leading-relaxed whitespace-pre-line ${
                  isLight ? 'text-slate-600' : 'text-slate-300/90'
                }`}
              >
                {data.summary}
              </p>
            )}

            {/* カスタム項目バッジ表示 */}
            {visibleCustomFields.length > 0 && (
              <div className="flex flex-wrap gap-1 pt-1">
                {visibleCustomFields.map((cf) => {
                  const val = data.customValues?.[cf.id];
                  const display =
                    typeof val === 'boolean'
                      ? val
                        ? cf.name
                        : ''
                      : `${cf.name}: ${val}`;
                  if (!display) return null;
                  return (
                    <span
                      key={cf.id}
                      className={`inline-block max-w-full truncate rounded border px-1.5 py-0.5 text-[10.5px] ${
                        isLight
                          ? 'bg-slate-100 border-slate-200 text-slate-700'
                          : 'bg-slate-800/90 border-slate-700/80 text-slate-300'
                      }`}
                      title={display}
                    >
                      {display}
                    </span>
                  );
                })}
              </div>
            )}

            {/* 別ボード（別ルート・別話数）へのジャンプボタン */}
            {linkedBoard && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setActiveBoard(linkedBoard.id, data.linkedNodeId);
                }}
                className={`nodrag mt-1.5 flex w-full items-center justify-between gap-2 rounded-lg border px-2.5 py-1.5 text-left text-xs font-medium transition ${
                  isLight
                    ? 'border-violet-300 bg-violet-50 text-violet-800 hover:bg-violet-100'
                    : 'border-violet-400/40 bg-violet-500/15 text-violet-200 hover:bg-violet-500/30 hover:border-violet-300'
                }`}
              >
                <span className="truncate">
                  ↪ {linkedBoard.name}
                  {linkedNode ? ` / ${linkedNode.data.title}` : ''}
                </span>
                <ExternalLink className="h-3.5 w-3.5 shrink-0" />
              </button>
            )}
          </div>

          {/* ワンクリック派生ノード追加クイックバー（選択時またはホバー時） */}
          <div
            className={`nodrag flex items-center justify-end gap-1 border-t px-2 py-1 rounded-b-xl transition-opacity ${
              isLight
                ? 'border-slate-200/80 bg-slate-50/80'
                : 'border-slate-800/80 bg-slate-950/50'
            } ${selected ? 'opacity-100' : 'opacity-0 group-hover:opacity-100'}`}
          >
            <span className="mr-auto text-[10px] text-slate-500 pl-1">
              次を追加:
            </span>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                addConnectedChild(id, 'down', 'scene');
              }}
              title="下に接続ノードを追加"
              className={`inline-flex items-center gap-0.5 rounded px-1.5 py-0.5 text-[10.5px] transition ${
                isLight
                  ? 'bg-slate-200/80 text-slate-700 hover:bg-indigo-600 hover:text-white'
                  : 'bg-slate-800 text-slate-200 hover:bg-indigo-600 hover:text-white'
              }`}
            >
              <ArrowDown className="h-3 w-3" />
              下へ
            </button>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                addConnectedChild(id, 'right', 'scene');
              }}
              title="右に接続ノードを追加"
              className={`inline-flex items-center gap-0.5 rounded px-1.5 py-0.5 text-[10.5px] transition ${
                isLight
                  ? 'bg-slate-200/80 text-slate-700 hover:bg-indigo-600 hover:text-white'
                  : 'bg-slate-800 text-slate-200 hover:bg-indigo-600 hover:text-white'
              }`}
            >
              <ArrowRight className="h-3 w-3" />
              右へ
            </button>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                addBranchPair(id, 'down');
              }}
              title="2分岐（選択肢A/B）をまとめて追加"
              className={`inline-flex items-center gap-0.5 rounded px-1.5 py-0.5 text-[10.5px] transition ${
                isLight
                  ? 'bg-amber-100 text-amber-800 hover:bg-amber-600 hover:text-white'
                  : 'bg-slate-800 text-amber-200 hover:bg-amber-600 hover:text-white'
              }`}
            >
              <Split className="h-3 w-3" />
              2分岐
            </button>
          </div>
        </>
      )}
    </div>
  );
});

FlowCardNode.displayName = 'FlowCardNode';
