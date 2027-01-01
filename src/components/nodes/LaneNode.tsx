import { memo } from 'react';
import { NodeResizer, type NodeProps } from '@xyflow/react';
import { Layers, Clock, MapPin, Link2, Lock } from 'lucide-react';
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
      className={`h-full w-full min-w-[260px] min-h-[160px] rounded-2xl ${borderStyleClass} transition-colors flex flex-col justify-between pointer-events-auto ${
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

      {/* レーン上部ヘッダー */}
      <div
        style={{
          ...(headerBgStyle ? { backgroundColor: headerBgStyle } : {}),
          ...(headerTextColor ? { color: headerTextColor } : {}),
        }}
        className={`flex flex-wrap items-center justify-between gap-2 rounded-t-xl px-4 py-2 border-b ${
          headerLight ? 'border-slate-200/80' : 'border-white/10'
        } ${headerBg}`}
      >
        <div className="flex items-center gap-2 min-w-0">
          <Layers className={`h-4 w-4 shrink-0 ${badgeText}`} />
          <div className="min-w-0">
            <div
              style={headerTextColor ? { color: headerTextColor } : undefined}
              className={`truncate text-sm font-bold ${
                headerTextColor ? '' : isLight ? 'text-slate-800' : 'text-slate-100'
              }`}
            >
              {data.title || '時間軸・ルート枠'}
            </div>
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
            ? 'リンク対象ノードに自動追従中（枠をドラッグすると中身も一緒に移動）'
            : '四隅をドラッグして枠サイズを調整できます'}
        </div>
      )}
    </div>
  );
});

LaneNode.displayName = 'LaneNode';
