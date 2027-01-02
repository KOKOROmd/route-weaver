import { memo, useEffect, useState } from 'react';
import { Handle, NodeResizer, Position, type NodeProps } from '@xyflow/react';
import {
  Layers,
  Clock,
  MapPin,
  Link2,
  Lock,
  Maximize,
  Minimize2,
  Maximize2,
} from 'lucide-react';
import type { AppFlowNode } from '../../types/flowchart';
import {
  ACCENT_COLORS,
  UI_THEMES,
  getContrastTextColor,
  hexToRgba,
  isLightHex,
  normalizeHex,
} from '../../utils/colors';
import { useFlowStore } from '../../store/useFlowStore';

export const LaneNode = memo(({ id, data, selected }: NodeProps<AppFlowNode>) => {
  const uiTheme = useFlowStore((s) => s.uiTheme);
  const isLight = UI_THEMES[uiTheme].isLight;
  const theme = ACCENT_COLORS[data.color] ?? ACCENT_COLORS.sky;
  const pushSnapshot = useFlowStore((s) => s.pushSnapshot);
  const updateLaneDimensions = useFlowStore((s) => s.updateLaneDimensions);
  const laneLinkTargetLaneId = useFlowStore((s) => s.laneLinkTargetLaneId);
  const startLaneLinkMode = useFlowStore((s) => s.startLaneLinkMode);
  const fitLaneToLinkedNodes = useFlowStore((s) => s.fitLaneToLinkedNodes);
  const toggleLaneCollapsed = useFlowStore((s) => s.toggleLaneCollapsed);
  const setSelectedNodeId = useFlowStore((s) => s.setSelectedNodeId);
  const updateNodeData = useFlowStore((s) => s.updateNodeData);
  const editRequested = useFlowStore((s) => s.titleEditNodeId === id);

  const [isEditingTitle, setIsEditingTitle] = useState(false);
  const [draftTitle, setDraftTitle] = useState('');
  const startTitleEdit = () => {
    setDraftTitle(data.title);
    setIsEditingTitle(true);
  };

  useEffect(() => {
    if (!editRequested) return;
    startTitleEdit();
    useFlowStore.setState({ titleEditNodeId: null });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editRequested]);

  const customFill = normalizeHex(data.customColors?.fill);
  const customStroke = normalizeHex(data.customColors?.stroke);
  const customText = normalizeHex(data.customColors?.textColor);

  const laneBg = customFill
    ? hexToRgba(customFill, isLight ? 0.22 : 0.16)
    : isLight
    ? theme.lightLaneBg
    : theme.laneBg;
  const laneBorder = customStroke
    ? customStroke
    : isLight
    ? theme.lightLaneBorder
    : theme.laneBorder;
  const headerBg = customFill ? '' : isLight ? theme.lightHeaderBg : theme.headerBg;
  const headerBgStyle = customFill ? hexToRgba(customFill, isLight ? 0.65 : 0.38) : undefined;
  const headerTextColor =
    customText ?? (customFill ? getContrastTextColor(customFill) : undefined);
  const headerLight = customFill ? isLightHex(customFill) : isLight;
  const badgeText = headerTextColor ? '' : isLight ? theme.lightBadgeText : theme.badgeText;

  const borderStyleClass =
    data.borderStyle === 'solid'
      ? 'border-2 border-solid'
      : data.borderStyle === 'thick'
      ? 'border-[3px] border-solid'
      : 'border-2 border-dashed';

  const linkedCount = data.laneLinkedNodeIds?.length ?? 0;
  const isAutoFitActive = linkedCount > 0 && data.laneAutoFit !== false;
  const isPickingLinks = laneLinkTargetLaneId === id;
  const isCollapsed = Boolean(data.laneCollapsed);

  // 折りたたみ時：コンパクトな集約カードとして表示（集約エッジ用の4方向ハンドル付き）
  if (isCollapsed) {
    return (
      <div
        onClick={(e) => {
          e.stopPropagation();
          setSelectedNodeId(id);
        }}
        style={{
          backgroundColor: isLight ? '#ffffff' : '#0f172a',
          borderColor: selected ? '#6366f1' : customStroke ?? theme.hex,
        }}
        className="lane-node-header pointer-events-auto cursor-grab active:cursor-grabbing w-[260px] rounded-2xl border-2 border-dashed shadow-lg px-3.5 py-2.5 flex flex-col gap-1.5 transition-all"
      >
        <Handle type="target" position={Position.Top} id="top" className="!opacity-0 !pointer-events-none" />
        <Handle type="target" position={Position.Left} id="left" className="!opacity-0 !pointer-events-none" />
        <Handle type="source" position={Position.Bottom} id="bottom" className="!opacity-0 !pointer-events-none" />
        <Handle type="source" position={Position.Right} id="right" className="!opacity-0 !pointer-events-none" />

        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 min-w-0 flex-1">
            <Layers className={`h-3.5 w-3.5 shrink-0 ${badgeText}`} />
            {isEditingTitle ? (
              <input
                type="text"
                autoFocus
                value={draftTitle}
                onClick={(e) => e.stopPropagation()}
                onChange={(e) => {
                  setDraftTitle(e.target.value);
                  updateNodeData(id, { title: e.target.value });
                }}
                onBlur={() => setIsEditingTitle(false)}
                onKeyDown={(e) => {
                  if (e.nativeEvent.isComposing) return;
                  if (e.key === 'Enter' || e.key === 'Escape') {
                    e.preventDefault();
                    setIsEditingTitle(false);
                  }
                }}
                className={`nodrag nowheel w-full rounded px-1.5 py-0.5 text-xs font-bold outline-none ring-1 ring-indigo-400 ${
                  isLight ? 'bg-white text-slate-900' : 'bg-slate-800 text-white'
                }`}
              />
            ) : (
              <span
                onDoubleClick={(e) => {
                  e.stopPropagation();
                  startTitleEdit();
                }}
                title="ダブルクリックで枠タイトルを直接編集"
                className={`truncate text-xs font-bold cursor-text ${
                  isLight ? 'text-slate-900' : 'text-slate-100'
                }`}
              >
                {data.title || '時間軸・ルート枠'}
              </span>
            )}
          </div>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              toggleLaneCollapsed(id);
            }}
            title="枠を展開して内部のノードを表示"
            className={`nodrag inline-flex items-center gap-1 rounded-md border px-1.5 py-0.5 text-[10px] font-semibold transition ${
              isLight
                ? 'border-indigo-300 bg-indigo-50 text-indigo-700 hover:bg-indigo-100'
                : 'border-indigo-500/40 bg-indigo-500/20 text-indigo-200 hover:bg-indigo-500/30'
            }`}
          >
            <Maximize2 className="h-2.5 w-2.5" />
            展開
          </button>
        </div>

        <div className="flex items-center justify-between gap-2 text-[10.5px]">
          <span className={isLight ? 'text-slate-500' : 'text-slate-400'}>
            折りたたみ中（集約表示）
          </span>
          <span
            className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 font-bold ${
              isLight ? 'bg-slate-100 text-slate-700' : 'bg-slate-800 text-slate-200'
            }`}
          >
            <Link2 className="h-2.5 w-2.5" />
            {linkedCount}件
          </span>
        </div>
      </div>
    );
  }

  return (
    <div
      style={{
        backgroundColor: laneBg,
        borderColor: isPickingLinks
          ? '#0ea5e9'
          : selected
          ? '#6366f1'
          : laneBorder,
      }}
      className={`h-full w-full min-w-[260px] min-h-[160px] rounded-2xl ${borderStyleClass} transition-colors flex flex-col justify-between pointer-events-none ${
        isPickingLinks ? 'ring-3 ring-sky-400/70 shadow-[0_0_24px_rgba(14,165,233,0.28)]' : ''
      }`}
    >
      <NodeResizer
        isVisible={selected && !isAutoFitActive}
        minWidth={260}
        minHeight={160}
        lineClassName="!border-indigo-500"
        handleClassName="!h-3 !w-3 !rounded-sm !bg-indigo-500 !border-white"
        onResizeStart={() => pushSnapshot()}
        onResizeEnd={(_event, params) => {
          updateLaneDimensions(id, Math.round(params.width), Math.round(params.height));
        }}
      />

      {/* レーン上部ヘッダー（ここをクリック・ドラッグしたときのみ枠を選択・移動できる） */}
      <div
        onClick={(e) => {
          e.stopPropagation();
          setSelectedNodeId(id);
        }}
        style={{
          ...(headerBgStyle ? { backgroundColor: headerBgStyle } : {}),
          ...(headerTextColor ? { color: headerTextColor } : {}),
        }}
        className={`lane-node-header pointer-events-auto cursor-grab active:cursor-grabbing flex flex-wrap items-center justify-between gap-2 rounded-t-xl px-4 py-2 border-b ${
          headerLight ? 'border-slate-200/80' : 'border-white/10'
        } ${headerBg}`}
      >
        <div className="flex items-center gap-2 min-w-0">
          <Layers className={`h-4 w-4 shrink-0 ${badgeText}`} />
          <div className="min-w-0">
            {isEditingTitle ? (
              <input
                type="text"
                autoFocus
                value={draftTitle}
                onClick={(e) => e.stopPropagation()}
                onChange={(e) => {
                  setDraftTitle(e.target.value);
                  updateNodeData(id, { title: e.target.value });
                }}
                onBlur={() => setIsEditingTitle(false)}
                onKeyDown={(e) => {
                  if (e.nativeEvent.isComposing) return;
                  if (e.key === 'Enter' || e.key === 'Escape') {
                    e.preventDefault();
                    setIsEditingTitle(false);
                  }
                }}
                className={`nodrag nowheel w-52 max-w-full rounded px-2 py-0.5 text-sm font-bold outline-none ring-1 ring-indigo-400 ${
                  isLight ? 'bg-white/95 text-slate-900' : 'bg-slate-800 text-white'
                }`}
              />
            ) : (
              <div
                onDoubleClick={(e) => {
                  e.stopPropagation();
                  startTitleEdit();
                }}
                title="ダブルクリックで枠タイトルを直接編集"
                style={headerTextColor ? { color: headerTextColor } : undefined}
                className={`truncate text-sm font-bold cursor-text ${
                  headerTextColor ? '' : isLight ? 'text-slate-800' : 'text-slate-100'
                }`}
              >
                {data.title || '時間軸・ルート枠'}
              </div>
            )}
            {data.laneSubtitle && (
              <div
                style={headerTextColor ? { color: headerTextColor, opacity: 0.82 } : undefined}
                className={`truncate text-[11px] ${
                  headerTextColor ? '' : isLight ? 'text-slate-600' : 'text-slate-300/80'
                }`}
              >
                {data.laneSubtitle}
              </div>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
          {linkedCount > 0 && (
            <>
              <span
                className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 border font-medium ${
                  isAutoFitActive
                    ? isLight
                      ? 'bg-sky-50 text-sky-700 border-sky-300'
                      : 'bg-sky-950/80 text-sky-300 border-sky-500/40'
                    : isLight
                    ? 'bg-slate-100 text-slate-600 border-slate-300'
                    : 'bg-slate-900/75 text-slate-300 border-slate-600/40'
                }`}
                title={
                  isAutoFitActive
                    ? 'リンク中のノードに合わせて枠の位置・サイズを自動調整します'
                    : 'ノードとリンク済み（自動追従OFF）'
                }
              >
                <Lock className="h-2.5 w-2.5" />
                {isAutoFitActive ? `自動追従: ${linkedCount}` : `リンク: ${linkedCount}`}
              </span>

              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  fitLaneToLinkedNodes(id);
                }}
                title="リンク済みノードに合わせて枠サイズを自動調整"
                className={`nodrag inline-flex items-center gap-0.5 rounded-md border px-1.5 py-0.5 text-[10px] font-medium transition ${
                  isLight
                    ? 'border-slate-300 bg-white text-slate-700 hover:bg-indigo-50 hover:text-indigo-700'
                    : 'border-white/15 bg-slate-900/80 text-slate-200 hover:bg-indigo-600 hover:text-white'
                }`}
              >
                <Maximize className="h-2.5 w-2.5" />
                フィット
              </button>

              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  toggleLaneCollapsed(id);
                }}
                title="枠を折りたたんで集約エッジ表示にする"
                className={`nodrag inline-flex items-center gap-0.5 rounded-md border px-1.5 py-0.5 text-[10px] font-medium transition ${
                  isLight
                    ? 'border-slate-300 bg-white text-slate-700 hover:bg-amber-50 hover:text-amber-700'
                    : 'border-white/15 bg-slate-900/80 text-slate-200 hover:bg-amber-600 hover:text-white'
                }`}
              >
                <Minimize2 className="h-2.5 w-2.5" />
                畳む
              </button>
            </>
          )}

          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              startLaneLinkMode(id);
            }}
            title="キャンバス上でノードをクリックしてこの枠にリンク／解除"
            className={`nodrag inline-flex items-center gap-1 rounded-md px-2 py-0.5 border font-semibold transition ${
              isPickingLinks
                ? 'bg-sky-600 text-white border-sky-500 shadow'
                : isLight
                ? 'bg-white/90 text-slate-700 border-slate-300 hover:bg-sky-50 hover:text-sky-700 hover:border-sky-300'
                : 'bg-slate-900/75 text-slate-200 border-white/15 hover:bg-sky-600/30 hover:text-sky-200 hover:border-sky-400/50'
            }`}
          >
            <Link2 className="h-3 w-3" />
            <span>{isPickingLinks ? '選択中...' : 'ノードリンク'}</span>
          </button>

          {data.location && (
            <span
              className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 border ${
                isLight
                  ? 'bg-white/90 text-emerald-700 border-emerald-200'
                  : 'bg-slate-900/75 text-emerald-300 border-emerald-500/20'
              }`}
            >
              <MapPin className="h-3 w-3" />
              {data.location}
            </span>
          )}
          {(data.timeLabel || data.seasonOrPhase) && (
            <span
              className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 border ${
                isLight
                  ? 'bg-white/90 text-amber-800 border-amber-200'
                  : 'bg-slate-900/75 text-amber-200 border-amber-500/20'
              }`}
            >
              <Clock className="h-3 w-3" />
              {[data.seasonOrPhase, data.timeLabel].filter(Boolean).join(' / ')}
            </span>
          )}
        </div>
      </div>

      {selected && (
        <div
          className={`px-3 py-1 text-right text-[10px] select-none ${
            isLight ? 'text-slate-500' : 'text-slate-400'
          }`}
        >
          {isAutoFitActive
            ? '上部ヘッダーをドラッグするとリンク済みノードも一緒に移動します'
            : '上部ヘッダーで移動・四隅ドラッグで枠サイズを調整できます'}
        </div>
      )}
    </div>
  );
});

LaneNode.displayName = 'LaneNode';
