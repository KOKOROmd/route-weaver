import { applySpoilers, countHiddenAfter, expandAll, expandOneStep, getHiddenNodeIds, maskNodeData } from '../../utils/spoiler';
import { cardEmphasis } from '../../utils/emphasis';
import React, { memo, useEffect, useMemo, useState } from 'react';
import { Handle, Position, type NodeProps } from '@xyflow/react';
import {
  Play,
  Save,
  FolderOpen,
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
  ChevronDown,
  ChevronRight,
  AlertTriangle,
  FileEdit,
} from 'lucide-react';
import type { AppFlowNode, FlowNodeKind } from '../../types/flowchart';
import {
  ACCENT_COLORS,
  NODE_KIND_META,
  UI_THEMES,
  adjustHexBrightness,
  getContrastTextColor,
  hexToRgba,
  isLightHex,
  normalizeHex,
} from '../../utils/colors';
import { useFlowStore } from '../../store/useFlowStore';
import { formatLoadInfo, formatSaveInfo, loadShortNumber, saveShortNumber } from '../../utils/saveInfo';

const KIND_ICONS: Record<FlowNodeKind, React.ComponentType<{ className?: string }>> = {
  start: Play,
  scene: Clapperboard,
  branch: GitBranch,
  condition: ShieldCheck,
  portal: ExternalLink,
  ending: Flag,
  note: StickyNote,
  lane: Sparkles,
};

export const FlowCardNode = memo(({ id, data, selected }: NodeProps<AppFlowNode>) => {
  const view = data.spoilerMasked ? maskNodeData(data) : data;
  const setSpoiler = useFlowStore(s => s.setSpoiler);
  const applySpoilerChange = useFlowStore(s => s.applySpoilerChange);
  const uiTheme = useFlowStore((s) => s.uiTheme);
  const defaults = useFlowStore((s) => s.defaults);
  const isLight = UI_THEMES[uiTheme].isLight;
  const theme = ACCENT_COLORS[view.color] ?? ACCENT_COLORS.indigo;
  const saveInfo = formatSaveInfo(view);
  const num = saveShortNumber(view.saveNumber);
  const loadInfo = formatLoadInfo(view);
  const loadNum = loadShortNumber(view.loadNumber);
  const saveFocus = useFlowStore(s => s.saveFocus);
  const loadFocus = useFlowStore(s => s.loadFocus);
  const disconnectBetweenNodes = useFlowStore(s => s.disconnectBetweenNodes);
  const kindMeta = NODE_KIND_META[view.kind] ?? NODE_KIND_META.scene;
  const Icon = KIND_ICONS[view.kind] ?? Clapperboard;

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
  const filterKind = useFlowStore((s) => s.filterKind);
  const hoveredEdgeId = useFlowStore((s) => s.hoveredEdgeId);
  const dropEntityOnCanvas = useFlowStore((s) => s.dropEntityOnCanvas);
  const setSelectedEntityId = useFlowStore((s) => s.setSelectedEntityId);

  const entityMap = useMemo(
    () => new Map((project.entities ?? []).map((e) => [e.id, e])),
    [project.entities]
  );
  const linkedEntities = useMemo(
    () =>
      (view.entityIds ?? [])
        .map((eid) => entityMap.get(eid))
        .filter((e): e is NonNullable<typeof e> => Boolean(e)),
    [view.entityIds, entityMap]
  );
  const isHoveredEdgeEndpoint = useMemo(() => {
    if (!hoveredEdgeId) return false;
    const edge = board.edges.find((e) => e.id === hoveredEdgeId);
    return Boolean(edge && (edge.source === id || edge.target === id));
  }, [hoveredEdgeId, board.edges, id]);

  const connectMode = useFlowStore((s) => s.connectMode);
  const connectSourceNodeId = useFlowStore((s) => s.connectSourceNodeId);
  const startConnectFromNode = useFlowStore((s) => s.startConnectFromNode);
  const laneLinkTargetLaneId = useFlowStore((s) => s.laneLinkTargetLaneId);

  const addConnectedChild = useFlowStore((s) => s.addConnectedChild);
  const addBranches = useFlowStore((s) => s.addBranches);
  const [branchCount, setBranchCount] = useState('2');
  const addChoices = () => addBranches(id, 'down', Number(branchCount));
  const setActiveBoard = useFlowStore((s) => s.setActiveBoard);
  const updateNodeData = useFlowStore((s) => s.updateNodeData);
  const toggleNodeMinimized = useFlowStore((s) => s.toggleNodeMinimized);

  const [isEditingTitle, setIsEditingTitle] = useState(false);
  const [draftTitle, setDraftTitle] = useState('');
  const startTitleEdit = () => {
    setDraftTitle(view.title);
    setIsEditingTitle(true);
  };

  const [isEditingSummary, setIsEditingSummary] = useState(false);
  const [draftSummary, setDraftSummary] = useState('');
  const startSummaryEdit = () => {
    if (view.spoilerMasked) return;
    if (isMinimized) toggleNodeMinimized(id);
    setDraftSummary(view.summary ?? '');
    setIsEditingSummary(true);
  };

  const linkedBoard = data.linkedBoardId
    ? project.boards.find((b) => b.id === data.linkedBoardId)
    : undefined;
  const toggleBranch = (e: React.MouseEvent) => {
    e.stopPropagation();
    setSpoiler([id], { branchCollapsed: !view.branchCollapsed });
  };
  const hiddenCount = useMemo(() => view.branchCollapsed
    ? countHiddenAfter(board.nodes, board.edges, id, getHiddenNodeIds(board.nodes, board.edges))
    : 0, [board.nodes, board.edges, id, view.branchCollapsed]);
  const linkedNode =
    linkedBoard && view.linkedNodeId
      ? applySpoilers(linkedBoard).nodes.find((n) => n.id === data.linkedNodeId)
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
  const connectionCount = useMemo(() => {
    if (!connectMode || !connectSourceNodeId || connectSourceNodeId === id) {
      return 0;
    }
    return board.edges.filter(
      (e) =>
        (e.source === connectSourceNodeId && e.target === id) ||
        (e.source === id && e.target === connectSourceNodeId)
    ).length;
  }, [connectMode, connectSourceNodeId, id, board.edges]);

  // 検索・フィルタ一致判定
  const visibleCustomFields = project.customFields.filter((cf) => {
    if (!cf.showOnCard) return false;
    const val = view.customValues?.[cf.id];
    return val !== undefined && val !== '' && val !== false;
  });

  const { dimmed, highlighted } = cardEmphasis(data, {
    searchQuery,
    filterRouteTag,
    filterLocation,
    filterKind,
    saveFocus,
    loadFocus,
    entityMap,
  });
  const editRequested = useFlowStore(s => s.titleEditNodeId === id);
  useEffect(() => {
    if (!editRequested) return;
    if (!data.spoilerMasked) startTitleEdit();
    useFlowStore.setState({ titleEditNodeId: null });
  }, [editRequested]);

  const isMinimized = Boolean(view.minimized);

  // Mermaid style 風のカスタム配色解決
  const customFill = normalizeHex(view.customColors?.fill);
  const customStroke = normalizeHex(view.customColors?.stroke);
  const customText = normalizeHex(view.customColors?.textColor);
  const customHeaderBg = normalizeHex(view.customColors?.headerBg);
  const effectiveLight = customFill ? isLightHex(customFill) : isLight;

  const resolvedTextColor = customText ?? (customFill ? getContrastTextColor(customFill) : undefined);
  const resolvedHeaderBg =
    customHeaderBg ??
    (customFill ? adjustHexBrightness(customFill, effectiveLight ? -14 : 16) : undefined);
  const resolvedStroke =
    customStroke ??
    (customFill ? adjustHexBrightness(customFill, effectiveLight ? -42 : 42) : undefined);

  const cardBg = customFill ? '' : isLight ? theme.lightBg : theme.bg;
  const cardBorder = resolvedStroke ? '' : isLight ? theme.lightBorder : theme.border;
  const headerBg = resolvedHeaderBg ? '' : isLight ? theme.lightHeaderBg : theme.headerBg;
  const badgeBg = customFill ? '' : isLight ? theme.lightBadgeBg : theme.badgeBg;
  const badgeText = resolvedTextColor ? '' : isLight ? theme.lightBadgeText : theme.badgeText;

  const borderStyle = view.borderStyle ?? defaults.nodeBorderStyle;
  const borderStyleClass =
    borderStyle === 'dashed'
      ? 'border-2 border-dashed'
      : borderStyle === 'thick'
      ? 'border-[3px]'
      : 'border';

  const shape = view.shape ?? defaults.nodeShape;
  const shapeRadiusClass =
    shape === 'rect'
      ? 'rounded-sm'
      : shape === 'stadium'
      ? 'rounded-[24px]'
      : shape === 'subroutine'
      ? 'rounded-md'
      : shape === 'hexagon'
      ? 'rounded-2xl'
      : 'rounded-xl';

  const headerRadiusClass =
    shape === 'rect'
      ? 'rounded-t-[2px]'
      : shape === 'stadium'
      ? 'rounded-t-[22px]'
      : shape === 'subroutine'
      ? 'rounded-t-[4px]'
      : shape === 'hexagon'
      ? 'rounded-t-[14px]'
      : 'rounded-t-xl';

  const footerRadiusClass =
    shape === 'rect'
      ? 'rounded-b-[2px]'
      : shape === 'stadium'
      ? 'rounded-b-[22px]'
      : shape === 'subroutine'
      ? 'rounded-b-[4px]'
      : shape === 'hexagon'
      ? 'rounded-b-[14px]'
      : 'rounded-b-xl';

  const cardInlineStyle: React.CSSProperties = {
    ...(customFill ? { backgroundColor: customFill } : {}),
    ...(resolvedStroke ? { borderColor: resolvedStroke } : {}),
    ...(resolvedTextColor ? { color: resolvedTextColor } : {}),
    ...(shape === 'subroutine'
      ? {
          boxShadow: `inset 5px 0 0 ${resolvedStroke ?? theme.hex}55, inset -5px 0 0 ${resolvedStroke ?? theme.hex}55`,
        }
      : shape === 'hexagon'
      ? {
          boxShadow: `inset 4px 0 0 ${resolvedStroke ?? theme.hex}, inset -4px 0 0 ${resolvedStroke ?? theme.hex}`,
        }
      : {}),
  };

  const handleCommonClass = isLight
    ? '!h-3.5 !w-3.5 !border-2 !border-white !bg-indigo-500 shadow transition-transform hover:scale-135'
    : '!h-3.5 !w-3.5 !border-2 !border-slate-900 !bg-indigo-400 shadow transition-transform hover:scale-135';

  const hasEmphasisOutline = Boolean(saveInfo || loadInfo);
  const useLoadOutline = Boolean(loadInfo) && (!saveInfo || (loadFocus && !saveFocus));
  const emphasisOutlineClass = hasEmphasisOutline
    ? `outline-double outline-4 outline-offset-3 ${
        useLoadOutline
          ? isLight
            ? 'outline-sky-600'
            : 'outline-sky-400'
          : isLight
          ? 'outline-rose-600'
          : 'outline-rose-400'
      }`
    : '';

  return (
    <div
      data-card=""
      data-editing={isEditingTitle || isEditingSummary ? '' : undefined}
      style={cardInlineStyle}
      onDragOver={(e) => {
        if (e.dataTransfer.types.includes('application/routeweaver-entity-id')) {
          e.preventDefault();
          e.stopPropagation();
          e.dataTransfer.dropEffect = 'copy';
        }
      }}
      onDrop={(e) => {
        const entityId = e.dataTransfer.getData('application/routeweaver-entity-id');
        if (entityId && !data.spoilerMasked) {
          e.preventDefault();
          e.stopPropagation();
          dropEntityOnCanvas(entityId, { x: 0, y: 0 }, id);
        }
      }}
      className={`group relative ${emphasisOutlineClass} ${
        isMinimized ? 'w-[235px]' : 'w-[292px]'
      } ${shapeRadiusClass} ${borderStyleClass} transition-all duration-150 ${cardBg} ${cardBorder} ${
        isLaneLinkMode && isLinkedToTargetLane
          ? 'ring-3 ring-sky-400 shadow-[0_0_24px_rgba(14,165,233,0.4)] cursor-pointer'
          : isLaneLinkMode
          ? 'hover:ring-3 hover:ring-sky-400 cursor-pointer'
          : isConnectSource
          ? 'ring-3 ring-emerald-400 shadow-[0_0_28px_rgba(16,185,129,0.45)]'
          : connectMode && connectSourceNodeId && connectionCount
          ? 'ring-2 ring-rose-400/80 hover:ring-emerald-400 cursor-pointer'
          : connectMode && connectSourceNodeId
          ? 'hover:ring-3 hover:ring-emerald-400 cursor-pointer'
          : selected
          ? 'ring-2 ring-indigo-500 shadow-[0_8px_28px_rgba(99,102,241,0.3)]'
          : isHoveredEdgeEndpoint
          ? 'ring-2 ring-sky-400 shadow-[0_0_22px_rgba(56,189,248,0.4)]'
          : highlighted
          ? 'ring-2 ring-amber-400 shadow-[0_0_22px_rgba(245,158,11,0.32)]'
          : isLight
          ? 'shadow-md shadow-slate-900/8 hover:shadow-lg hover:shadow-slate-900/15'
          : 'shadow-lg shadow-black/40 hover:border-slate-400/70'
      } ${dimmed ? 'opacity-25' : 'opacity-100'}`}
    >
      {((data.diffStatus && data.diffStatus !== 'unchanged') ||
        (data.inspectIssues && data.inspectIssues.length > 0)) && (
        <div className="pointer-events-none absolute -top-3.5 left-2 z-20 flex items-center gap-1">
          {data.diffStatus && data.diffStatus !== 'unchanged' && (
            <span
              className={`inline-flex items-center rounded-full px-2 py-0.5 text-[9.5px] font-bold shadow ${
                data.diffStatus === 'added'
                  ? 'bg-emerald-600 text-white'
                  : 'bg-amber-500 text-slate-950'
              }`}
            >
              {data.diffStatus === 'added' ? '+新規' : '変化'}
            </span>
          )}
          {data.inspectIssues && data.inspectIssues.length > 0 && (
            <span
              title={`点検項目: ${data.inspectIssues.join(' / ')}`}
              className="pointer-events-auto inline-flex items-center gap-1 rounded-full border border-amber-300/60 bg-amber-500 px-2 py-0.5 text-[9.5px] font-bold text-slate-950 shadow"
            >
              <AlertTriangle className="h-2.5 w-2.5 shrink-0" />
              <span>{data.inspectIssues[0]}</span>
              {data.inspectIssues.length > 1 && (
                <span>+{data.inspectIssues.length - 1}</span>
              )}
            </span>
          )}
        </div>
      )}
      {(saveInfo || loadInfo) && (
        <>
          {!(connectMode && connectSourceNodeId) && (
            <div className="pointer-events-none absolute -top-4 right-2 z-10 flex items-center gap-1">
              {saveInfo && (
                <span className="max-w-[120px] truncate rounded border border-white bg-rose-600 px-1.5 text-xs font-black text-white">
                  {num ? `SAVE ${num}` : 'SAVE'}
                </span>
              )}
              {loadInfo && (
                <span className="max-w-[120px] truncate rounded border border-white bg-sky-600 px-1.5 text-xs font-black text-white">
                  {loadNum ? `LOAD ${loadNum}` : 'LOAD'}
                </span>
              )}
            </div>
          )}
          <div className="pointer-events-none absolute right-full mr-2 -top-1 flex flex-col gap-1">
            {saveInfo && (
              <span className="flex w-[26px] flex-col items-center rounded-full bg-rose-600 py-1 text-white">
                <Save className="h-3.5 w-3.5" />
                <span className="max-w-full truncate text-[8.5px] font-bold">{num || 'SAVE'}</span>
              </span>
            )}
            {loadInfo && (
              <span className="flex w-[26px] flex-col items-center rounded-full bg-sky-600 py-1 text-white">
                <FolderOpen className="h-3.5 w-3.5" />
                <span className="max-w-full truncate text-[8.5px] font-bold">{loadNum || 'LOAD'}</span>
              </span>
            )}
          </div>
        </>
      )}
      <div className="rw-lod pointer-events-none absolute inset-0 items-center gap-2 overflow-hidden rounded-[inherit] border-l-8 px-3"
        style={{ borderColor: ACCENT_COLORS[kindMeta.defaultColor].hex, color: resolvedTextColor }}>
        <Icon className="h-7 w-7 shrink-0" />
        <strong className={isMinimized ? 'line-clamp-2 break-all text-xl leading-tight' : 'line-clamp-3 break-all text-2xl leading-tight'}>
          {view.title || '無題'}
        </strong>
      </div>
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
          ) : connectionCount ? (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                disconnectBetweenNodes(connectSourceNodeId, id);
              }}
              className="nodrag pointer-events-auto inline-flex items-center gap-1 rounded-full bg-rose-600 px-2 py-0.5 text-[10px] font-bold text-white shadow">
              <Unlink className="h-2.5 w-2.5" />
              切り離す（{connectionCount}本）
            </button>
          ) : (
            <span className="hidden group-hover:inline-flex items-center gap-1 rounded-full bg-emerald-600 px-2 py-0.5 text-[10px] font-bold text-white shadow">
              <Link2 className="h-2.5 w-2.5" />
              クリックでここへ接続
            </span>
          )}
        </div>
      )}

      <div className="rw-detail contents">
      {/* カードヘッダー：種別・ルートタグ・接続ボタン・最小化トグル */}
      <div
        style={{
          ...(resolvedHeaderBg ? { backgroundColor: resolvedHeaderBg } : {}),
          ...(resolvedTextColor ? { color: resolvedTextColor } : {}),
        }}
        className={`flex items-center justify-between gap-1 ${headerRadiusClass} border-b ${
          effectiveLight ? 'border-black/10' : 'border-white/10'
        } px-2.5 py-1.5 ${headerBg}`}
      >
        <div className="flex items-center gap-1.5 min-w-0">
          <Icon className={`h-3.5 w-3.5 shrink-0 ${badgeText}`} />
          <span className={`truncate text-[11px] font-semibold tracking-wide ${badgeText}`}>
            {kindMeta.label.split(' ')[0]}
          </span>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          {view.routeTag && !isMinimized && (
            <span
              style={
                customFill
                  ? {
                      backgroundColor: hexToRgba(resolvedTextColor ?? '#0f172a', 0.1),
                      color: resolvedTextColor,
                    }
                  : undefined
              }
              className={`inline-flex max-w-[105px] items-center gap-1 truncate rounded-full px-2 py-0.5 text-[10px] font-medium border ${
                effectiveLight ? 'border-black/10' : 'border-white/10'
              } ${badgeBg} ${badgeText}`}
              title={`ルート: ${view.routeTag}`}
            >
              <Tag className="h-2.5 w-2.5 shrink-0" />
              <span className="truncate">{view.routeTag}</span>
            </span>
          )}

          {/* 概要メモをその場で編集するボタン */}
          {!view.spoilerMasked && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                startSummaryEdit();
              }}
              title="概要・内容メモをこの場で編集"
              className={`nodrag rounded p-1 transition ${
                isEditingSummary
                  ? 'bg-indigo-600 text-white'
                  : isLight
                  ? 'text-slate-700 hover:bg-white/70 hover:text-indigo-700'
                  : 'text-slate-400 hover:bg-slate-700 hover:text-indigo-300'
              }`}
            >
              <FileEdit className="h-3 w-3" />
            </button>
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
                ? 'text-slate-700 hover:bg-white/70 hover:text-indigo-700'
                : 'text-slate-400 hover:bg-slate-700 hover:text-emerald-300'
            }`}
          >
            <Link2 className="h-3 w-3" />
          </button>

          {(view.branchCollapsed || board.edges.some(e => e.source === id)) && (
            <button type="button" onClick={toggleBranch} title={view.branchCollapsed ? '展開' : '以降を非表示'}
              className={`nodrag rounded p-1 ${badgeText} ${isLight ? 'hover:bg-white/70' : 'hover:bg-slate-700'}`}>
              {view.branchCollapsed ? <ChevronRight className="h-3 w-3" /> : <ChevronDown className="h-3 w-3" />}
            </button>
          )}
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
                ? 'text-slate-700 hover:bg-white/70 hover:text-slate-900'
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
            {isEditingTitle && !view.spoilerMasked ? (
              <textarea
                rows={draftTitle.split(/\r\n?|\n/).length}
                autoFocus
                value={draftTitle}
                onChange={(e) => {
                  setDraftTitle(e.target.value);
                  updateNodeData(id, { title: e.target.value });
                }}
                onBlur={() => setIsEditingTitle(false)}
                onKeyDown={(e) => {
                  if (e.nativeEvent.isComposing) return;
                  if ((e.key === 'Enter' && !e.shiftKey) || e.key === 'Escape') {
                    e.preventDefault();
                    setIsEditingTitle(false);
                  }
                }}
                className={`nodrag nowheel resize-none w-full rounded px-1.5 py-0.5 text-xs font-bold outline-none ring-1 ring-indigo-400 ${
                  isLight ? 'bg-white/90 text-slate-900' : 'bg-slate-800 text-white'
                }`}
              />
            ) : (
              <div
                onDoubleClick={view.spoilerMasked ? undefined : startTitleEdit}
                title={view.spoilerMasked ? undefined : `${view.title}\n（ダブルクリックでタイトル編集）`}
                style={resolvedTextColor ? { color: resolvedTextColor } : undefined}
                className={`truncate text-xs font-bold cursor-text ${
                  resolvedTextColor ? '' : isLight ? 'text-slate-800' : 'text-slate-100'
                }`}
              >
                {view.title || '（無題）'}
              </div>
            )}

            {linkedBoard && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setActiveBoard(linkedBoard.id, data.linkedNodeId);
                }}
                title={view.spoilerMasked ? '???' : `遷移先: ${linkedBoard.name} へジャンプ`}
                className={`nodrag shrink-0 rounded p-1 hover:text-white transition ${
                  isLight
                    ? 'bg-white/70 text-violet-800 hover:bg-violet-700'
                    : 'bg-violet-500/20 text-violet-500 hover:bg-violet-500'
                }`}
              >
                <ExternalLink className="h-3 w-3" />
              </button>
            )}
          </div>

          {(view.timeLabel || view.location) && (
            <div className="flex items-center gap-1.5 text-[10px]">
              {view.timeLabel && (
                <span
                  className={`inline-flex items-center gap-0.5 truncate ${
                    isLight ? 'text-amber-900' : 'text-amber-300'
                  }`}
                >
                  <Clock className="h-2.5 w-2.5 shrink-0" />
                  <span className="max-w-[95px] truncate">{view.timeLabel}</span>
                </span>
              )}
              {view.location && (
                <span
                  className={`inline-flex items-center gap-0.5 truncate ${
                    isLight ? 'text-emerald-900' : 'text-emerald-300'
                  }`}
                >
                  <MapPin className="h-2.5 w-2.5 shrink-0" />
                  <span className="max-w-[95px] truncate">{view.location}</span>
                </span>
              )}
            </div>
          )}
          {saveInfo && (
            <div
              className={`flex items-center gap-1 text-[10px] ${isLight ? 'text-rose-900' : 'text-rose-300'}`}
              title={`セーブ: ${saveInfo}`}
            >
              <Save className="h-2.5 w-2.5 shrink-0" />
              <span className="min-w-0 truncate">セーブ: {saveInfo}</span>
            </div>
          )}
          {loadInfo && (
            <div
              className={`flex items-center gap-1 text-[10px] ${isLight ? 'text-sky-900' : 'text-sky-300'}`}
              title={`ロード: ${loadInfo}`}
            >
              <FolderOpen className="h-2.5 w-2.5 shrink-0" />
              <span className="min-w-0 truncate">ロード: {loadInfo}</span>
            </div>
          )}
        </div>
      ) : (
        /* ===== 通常表示モード ===== */
        <>
          {/* 場所・時間（ターン数・季節・話数）専用バー */}
          {(view.location || view.timeLabel || view.seasonOrPhase) && (
            <div
              className={`flex flex-wrap items-center gap-1.5 border-b px-3 py-1.5 text-[11px] ${
                isLight
                  ? 'border-black/10 bg-white/55'
                  : 'border-slate-800/90 bg-slate-950/60'
              }`}
            >
              {view.location && (
                <span
                  className={`inline-flex items-center gap-1 rounded px-1.5 py-0.5 border ${
                    isLight
                      ? 'bg-white/90 text-emerald-800 border-emerald-300'
                      : 'bg-slate-800/90 text-emerald-300 border-emerald-500/20'
                  }`}
                  title={`${project.locationAxisLabel}: ${view.location}`}
                >
                  <MapPin
                    className={`h-3 w-3 shrink-0 ${
                      isLight ? 'text-emerald-600' : 'text-emerald-400'
                    }`}
                  />
                  <span className="max-w-[125px] truncate">{view.location}</span>
                </span>
              )}
              {view.timeLabel && (
                <span
                  className={`inline-flex items-center gap-1 rounded px-1.5 py-0.5 border ${
                    isLight
                      ? 'bg-white/90 text-amber-900 border-amber-300'
                      : 'bg-slate-800/90 text-amber-200 border-amber-500/20'
                  }`}
                  title={`${project.timeAxisLabel}: ${view.timeLabel}`}
                >
                  <Clock
                    className={`h-3 w-3 shrink-0 ${
                      isLight ? 'text-amber-600' : 'text-amber-400'
                    }`}
                  />
                  <span className="max-w-[120px] truncate">{view.timeLabel}</span>
                </span>
              )}
              {view.seasonOrPhase && (
                <span
                  className={`inline-flex items-center gap-1 rounded px-1.5 py-0.5 border ${
                    isLight
                      ? 'bg-white/90 text-sky-800 border-sky-300'
                      : 'bg-slate-800/90 text-sky-200 border-sky-500/20'
                  }`}
                  title={`${project.phaseAxisLabel}: ${view.seasonOrPhase}`}
                >
                  <Sparkles
                    className={`h-2.5 w-2.5 shrink-0 ${
                      isLight ? 'text-sky-600' : 'text-sky-400'
                    }`}
                  />
                  <span className="max-w-[110px] truncate">
                    {view.seasonOrPhase}
                  </span>
                </span>
              )}
            </div>
          )}

          {saveInfo && (
            <div
              className={`flex items-center gap-1 px-3 py-1 text-[11px] border-b ${
                isLight
                  ? 'bg-white/70 text-rose-900 border-black/10'
                  : 'bg-slate-950/60 text-rose-200 border-slate-800/90'
              }`}
              title={`セーブ: ${saveInfo}`}
            >
              <Save className="h-3 w-3 shrink-0" />
              <span className="min-w-0 truncate">セーブ: {saveInfo}</span>
            </div>
          )}
          {loadInfo && (
            <div
              className={`flex items-center gap-1 px-3 py-1 text-[11px] border-b ${
                isLight
                  ? 'bg-white/70 text-sky-900 border-black/10'
                  : 'bg-slate-950/60 text-sky-200 border-slate-800/90'
              }`}
              title={`ロード: ${loadInfo}`}
            >
              <FolderOpen className="h-3 w-3 shrink-0" />
              <span className="min-w-0 truncate">ロード: {loadInfo}</span>
            </div>
          )}

          {/* メイン本文：タイトル・概要 */}
          <div className="px-3 py-2.5 space-y-1.5">
            {isEditingTitle && !view.spoilerMasked ? (
              <textarea
                rows={draftTitle.split(/\r\n?|\n/).length}
                autoFocus
                value={draftTitle}
                onChange={(e) => {
                  setDraftTitle(e.target.value);
                  updateNodeData(id, { title: e.target.value });
                }}
                onBlur={() => setIsEditingTitle(false)}
                onKeyDown={(e) => {
                  if (e.nativeEvent.isComposing) return;
                  if ((e.key === 'Enter' && !e.shiftKey) || e.key === 'Escape') {
                    e.preventDefault();
                    setIsEditingTitle(false);
                  }
                }}
                className={`nodrag nowheel resize-none w-full rounded px-2 py-0.5 text-sm font-bold outline-none ring-1 ring-indigo-400 ${
                  isLight ? 'bg-white/90 text-slate-900' : 'bg-slate-800 text-white'
                }`}
              />
            ) : (
              <div
                onDoubleClick={view.spoilerMasked ? undefined : startTitleEdit}
                title={view.spoilerMasked ? undefined : 'ダブルクリックでタイトルを直接編集'}
                style={resolvedTextColor ? { color: resolvedTextColor } : undefined}
                className={`whitespace-pre-wrap break-words text-[13.5px] font-bold leading-snug cursor-text ${
                  resolvedTextColor ? '' : isLight ? 'text-slate-900' : 'text-slate-100'
                }`}
              >
                {view.title || '（無題のノード）'}
              </div>
            )}

            {isEditingSummary && !view.spoilerMasked ? (
              <div className="space-y-1">
                <textarea
                  rows={Math.max(2, Math.min(6, draftSummary.split(/\r\n?|\n/).length))}
                  autoFocus
                  placeholder="シーンの概要・メモを入力... (Ctrl+Enter またはフォーカス外れで確定)"
                  value={draftSummary}
                  onChange={(e) => {
                    setDraftSummary(e.target.value);
                    updateNodeData(id, { summary: e.target.value });
                  }}
                  onBlur={() => setIsEditingSummary(false)}
                  onKeyDown={(e) => {
                    if (e.nativeEvent.isComposing) return;
                    if (e.key === 'Escape' || (e.key === 'Enter' && (e.ctrlKey || e.metaKey))) {
                      e.preventDefault();
                      setIsEditingSummary(false);
                    }
                  }}
                  className={`nodrag nowheel w-full rounded px-2 py-1 text-xs leading-relaxed outline-none ring-1 ring-indigo-400 ${
                    isLight ? 'bg-white/95 text-slate-900' : 'bg-slate-800 text-slate-100'
                  }`}
                />
              </div>
            ) : view.summary ? (
              <p
                onDoubleClick={view.spoilerMasked ? undefined : startSummaryEdit}
                title={view.spoilerMasked ? undefined : 'ダブルクリックで概要メモを直接編集'}
                style={resolvedTextColor ? { color: resolvedTextColor, opacity: 0.85 } : undefined}
                className={`line-clamp-3 text-xs leading-relaxed whitespace-pre-line cursor-text rounded px-0.5 -mx-0.5 transition ${
                  resolvedTextColor
                    ? ''
                    : isLight
                    ? 'text-slate-700 hover:bg-black/5'
                    : 'text-slate-300/90 hover:bg-white/5'
                }`}
              >
                {view.summary}
              </p>
            ) : (
              selected &&
              !view.spoilerMasked && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    startSummaryEdit();
                  }}
                  className={`nodrag block w-full rounded border border-dashed px-2 py-1 text-left text-[11px] transition ${
                    isLight
                      ? 'border-slate-300/90 text-slate-500 hover:border-indigo-400 hover:bg-white/60 hover:text-indigo-700'
                      : 'border-slate-700/90 text-slate-400 hover:border-indigo-500/60 hover:bg-slate-800/60 hover:text-indigo-300'
                  }`}
                >
                  ＋ 概要メモを入力...
                </button>
              )
            )}

            {/* 登場キャラ・要素（共通名簿）バッジ表示 */}
            {linkedEntities.length > 0 && (
              <div className="flex flex-wrap gap-1 pt-1">
                {linkedEntities.map((ent) => {
                  const entHex = ACCENT_COLORS[ent.color]?.hex ?? '#6366f1';
                  return (
                    <button
                      key={ent.id}
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setSelectedEntityId(ent.id);
                      }}
                      title={`${ent.name}${ent.role ? ` (${ent.role})` : ''} — クリックで名簿詳細を編集`}
                      style={{ borderColor: `${entHex}66` }}
                      className={`nodrag inline-flex max-w-full items-center gap-1 rounded-full border px-1.5 py-0.5 text-[10px] font-semibold transition hover:scale-103 ${
                        isLight
                          ? 'bg-white/85 text-slate-800 hover:bg-indigo-50'
                          : 'bg-slate-900/85 text-slate-200 hover:bg-slate-800'
                      }`}
                    >
                      {ent.avatarDataUrl ? (
                        <img
                          src={ent.avatarDataUrl}
                          alt={ent.name}
                          className="h-3.5 w-3.5 shrink-0 rounded-full object-cover"
                        />
                      ) : (
                        <span className="shrink-0 text-[10.5px]">
                          {ent.avatarEmoji || ent.name[0]}
                        </span>
                      )}
                      <span className="max-w-[96px] truncate">{ent.name}</span>
                    </button>
                  );
                })}
              </div>
            )}

            {/* カスタム項目バッジ表示 */}
            {visibleCustomFields.length > 0 && (
              <div className="flex flex-wrap gap-1 pt-1">
                {visibleCustomFields.map((cf) => {
                  const val = view.customValues?.[cf.id];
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
                          ? 'bg-white/70 border-black/10 text-slate-800'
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
                title={view.spoilerMasked ? '???' : undefined}
                className={`nodrag mt-1.5 flex w-full items-center justify-between gap-2 rounded-lg border px-2.5 py-1.5 text-left text-xs font-medium transition ${
                  isLight
                    ? 'border-violet-400 bg-white/80 text-violet-900 hover:bg-violet-100'
                    : 'border-violet-400/40 bg-violet-500/15 text-violet-200 hover:bg-violet-500/30 hover:border-violet-300'
                }`}
              >
                <span className="truncate">
                  ↪ {view.spoilerMasked ? '???' : linkedBoard.name}
                  {linkedNode ? ` / ${linkedNode.data.title}` : ''}
                </span>
                <ExternalLink className="h-3.5 w-3.5 shrink-0" />
              </button>
            )}
          </div>

          {/* ワンクリック派生ノード追加クイックバー（選択時またはホバー時） */}
          {!view.branchCollapsed && !view.spoilerMasked && (
          <div
            className={`nodrag flex items-center justify-end gap-1 whitespace-nowrap border-t px-2 py-1 ${footerRadiusClass} transition-opacity focus-within:opacity-100 ${
              effectiveLight
                ? 'border-black/10 bg-white/55'
                : 'border-slate-800/80 bg-slate-950/50'
            } ${selected ? 'opacity-100' : 'opacity-0 group-hover:opacity-100'}`}
          >
            <span className={`mr-auto text-[10px] pl-1 ${isLight ? 'text-slate-700' : 'text-slate-500'}`}>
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
                  ? 'bg-white/90 text-slate-800 hover:bg-indigo-600 hover:text-white'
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
                  ? 'bg-white/90 text-slate-800 hover:bg-indigo-600 hover:text-white'
                  : 'bg-slate-800 text-slate-200 hover:bg-indigo-600 hover:text-white'
              }`}
            >
              <ArrowRight className="h-3 w-3" />
              右へ
            </button>
            <input
              type="number"
              min={2}
              max={12}
              aria-label="分岐数"
              value={branchCount}
              onChange={(e) => setBranchCount(e.target.value)}
              onClick={(e) => e.stopPropagation()}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.nativeEvent.isComposing) {
                  e.preventDefault();
                  e.stopPropagation();
                  addChoices();
                }
              }}
              className={`nodrag w-11 shrink-0 rounded border px-1 text-[11px] leading-5 ${
                isLight ? 'border-slate-400 bg-white text-slate-900' : 'border-slate-500 bg-slate-800 text-white'
              }`}
            />
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                addChoices();
              }}
              title="指定した数の分岐をまとめて追加（2〜12）"
              className={`inline-flex items-center gap-0.5 rounded px-1.5 py-0.5 text-[10.5px] transition ${
                isLight
                  ? 'bg-amber-100 text-amber-900 hover:bg-amber-700 hover:text-white'
                  : 'bg-slate-800 text-amber-200 hover:bg-amber-600 hover:text-white'
              }`}
            >
              <Split className="h-3 w-3" />
              分岐
            </button>
          </div>
          )}
        </>
      )}
      </div>
      {view.branchCollapsed && (
        <div className={`absolute -bottom-3 left-2 z-10 flex items-center gap-2 whitespace-nowrap rounded-full border px-2 py-0.5 text-[10px] font-bold shadow ${cardBorder} ${badgeText} ${isLight ? 'bg-white' : 'bg-slate-900'}`}>
          +{hiddenCount}件
          {([['1段展開', expandOneStep], ['全展開', expandAll]] as const).map(([label, expand]) => (
            <button key={label} type="button" className="nodrag hover:underline" onClick={e => {
              e.stopPropagation();
              applySpoilerChange((nodes, edges) => expand(nodes, edges, id));
            }}>{label}</button>
          ))}
        </div>
      )}
    </div>
  );
});

FlowCardNode.displayName = 'FlowCardNode';
