import React, { useMemo, useState } from 'react';
import { BookMarked, ChevronDown, ChevronUp } from 'lucide-react';
import type {
  AppDefaults,
  AppFlowEdge,
  AppFlowNode,
  EdgeLineStyle,
  FlowNodeKind,
} from '../../types/flowchart';
import { ACCENT_COLORS, NODE_KIND_META, UI_THEMES } from '../../utils/colors';
import { formatLoadInfo, formatSaveInfo } from '../../utils/saveInfo';
import { useFlowStore } from '../../store/useFlowStore';

const LEGEND_COLLAPSED_KEY = 'routeweaver_legend_collapsed_v1';

export interface FlowLegendEntry {
  key: string;
  label: string;
  colorHex: string;
  entryType: 'node' | 'edge' | 'badge';
  lineStyle?: EdgeLineStyle;
}

const NODE_ORDER: Exclude<FlowNodeKind, 'lane'>[] = [
  'start',
  'scene',
  'branch',
  'condition',
  'portal',
  'ending',
  'note',
];

/**
 * 現在のボードで実際に使用されているノード種別・接続線種別・セーブ/ロードバッジのみを抽出する
 */
export function collectUsedFlowLegendEntries(
  nodes: AppFlowNode[],
  edges: AppFlowEdge[],
  defaults?: Pick<AppDefaults, 'edgeLineStyle'>
): FlowLegendEntry[] {
  const usedKinds = new Set<Exclude<FlowNodeKind, 'lane'>>();
  let hasSave = false;
  let hasLoad = false;

  for (const n of nodes) {
    if (n.hidden || n.data.kind === 'lane') continue;
    usedKinds.add(n.data.kind);
    if (!n.data.spoilerMasked) {
      if (formatSaveInfo(n.data)) hasSave = true;
      if (formatLoadInfo(n.data)) hasLoad = true;
    }
  }

  const usedLineStyles = new Set<EdgeLineStyle>();
  const defaultLine = defaults?.edgeLineStyle ?? 'solid';
  for (const e of edges) {
    if (e.hidden) continue;
    const st = e.data?.lineStyle ?? (e.data?.dashed ? 'dashed' : defaultLine);
    usedLineStyles.add(st);
  }

  const entries: FlowLegendEntry[] = [];

  for (const kind of NODE_ORDER) {
    if (!usedKinds.has(kind)) continue;
    const meta = NODE_KIND_META[kind];
    entries.push({
      key: `node:${kind}`,
      label: meta.label.split(' ')[0],
      colorHex: ACCENT_COLORS[meta.defaultColor].hex,
      entryType: 'node',
    });
  }

  const lineMeta: Record<EdgeLineStyle, { label: string; hex: string }> = {
    solid: { label: '通常遷移 (実線)', hex: '#64748b' },
    dashed: { label: '条件・補足 (破線)', hex: '#94a3b8' },
    thick: { label: '重要ルート (太線)', hex: '#6366f1' },
  };
  for (const st of ['solid', 'dashed', 'thick'] as EdgeLineStyle[]) {
    if (!usedLineStyles.has(st)) continue;
    entries.push({
      key: `edge:${st}`,
      label: lineMeta[st].label,
      colorHex: lineMeta[st].hex,
      entryType: 'edge',
      lineStyle: st,
    });
  }

  if (hasSave) {
    entries.push({
      key: 'badge:save',
      label: 'SAVE ポイント',
      colorHex: '#e11d48',
      entryType: 'badge',
    });
  }
  if (hasLoad) {
    entries.push({
      key: 'badge:load',
      label: 'LOAD ポイント',
      colorHex: '#0284c7',
      entryType: 'badge',
    });
  }

  return entries;
}

const LegendSymbol: React.FC<{ entry: FlowLegendEntry }> = ({ entry }) => {
  if (entry.entryType === 'node') {
    return (
      <span
        style={{
          borderColor: entry.colorHex,
          backgroundColor: `${entry.colorHex}26`,
        }}
        className="inline-block h-3 w-5 shrink-0 rounded-[4px] border-[1.8px]"
      />
    );
  }
  if (entry.entryType === 'badge') {
    return (
      <span
        style={{ backgroundColor: entry.colorHex }}
        className="inline-flex h-3.5 w-5 shrink-0 items-center justify-center rounded text-[7.5px] font-black text-white"
      >
        {entry.key === 'badge:save' ? 'SV' : 'LD'}
      </span>
    );
  }
  return (
    <svg width="24" height="12" viewBox="0 0 24 12" className="shrink-0">
      <line
        x1="1"
        y1="6"
        x2="21"
        y2="6"
        stroke={entry.colorHex}
        strokeWidth={entry.lineStyle === 'thick' ? 3.2 : 2}
        strokeDasharray={entry.lineStyle === 'dashed' ? '4 2.5' : undefined}
      />
      <polygon points="18,3 23,6 18,9" fill={entry.colorHex} />
    </svg>
  );
};

interface FlowLegendProps {
  nodes: AppFlowNode[];
  edges: AppFlowEdge[];
}

export const FlowLegend: React.FC<FlowLegendProps> = ({ nodes, edges }) => {
  const uiTheme = useFlowStore((s) => s.uiTheme);
  const defaults = useFlowStore((s) => s.defaults);
  const focusHighlight = useFlowStore((s) => s.ui.focusHighlight);
  const palette = UI_THEMES[uiTheme];
  const isLight = palette.isLight;

  const [collapsed, setCollapsed] = useState<boolean>(() => {
    try {
      return localStorage.getItem(LEGEND_COLLAPSED_KEY) === '1';
    } catch {
      return true;
    }
  });

  const entries = useMemo(
    () => collectUsedFlowLegendEntries(nodes, edges, defaults),
    [nodes, edges, defaults]
  );

  if (entries.length === 0) return null;

  const toggle = () => {
    setCollapsed((prev) => {
      const next = !prev;
      try {
        localStorage.setItem(LEGEND_COLLAPSED_KEY, next ? '1' : '0');
      } catch {
        // ignore
      }
      return next;
    });
  };

  return (
    <div
      data-minimap-obstacle="true"
      className={`nopan nodrag pointer-events-auto absolute left-3 top-3 z-20 max-w-[210px] overflow-hidden rounded-xl border shadow-lg select-none transition-colors ${
        isLight
          ? uiTheme === 'paper'
            ? 'border-[#d6d0c0] bg-[#faf7ef]/95 text-stone-800'
            : 'border-slate-300 bg-white/95 text-slate-800'
          : 'border-slate-700/80 bg-slate-900/92 text-slate-100'
      }`}
    >
      <button
        type="button"
        onClick={toggle}
        className={`flex w-full items-center justify-between gap-2 px-2.5 py-1.5 text-[10.5px] font-bold transition ${
          collapsed ? '' : 'border-b'
        } ${
          isLight
            ? uiTheme === 'paper'
              ? 'border-[#e4dfd0] hover:bg-[#f3eee2]'
              : 'border-slate-200 hover:bg-slate-50'
            : 'border-slate-800 hover:bg-slate-800/70'
        }`}
      >
        <span className="inline-flex items-center gap-1.5">
          <BookMarked className="h-3 w-3 text-indigo-500" />
          <span>凡例 ({entries.length})</span>
        </span>
        {collapsed ? (
          <ChevronDown className="h-3 w-3 opacity-70" />
        ) : (
          <ChevronUp className="h-3 w-3 opacity-70" />
        )}
      </button>

      {!collapsed && (
        <div className="grid grid-cols-1 gap-1 px-2.5 py-2 text-[10.5px]">
          {entries.map((entry) => (
            <div key={entry.key} className="flex items-center gap-2">
              <LegendSymbol entry={entry} />
              <span className="truncate font-medium">{entry.label}</span>
            </div>
          ))}
          {focusHighlight && (
            <div
              className={`mt-1 border-t pt-1.5 space-y-1 ${
                isLight ? 'border-slate-200' : 'border-slate-800'
              }`}
            >
              <div className="flex items-center gap-2">
                <span
                  style={{ borderColor: isLight ? '#7c3aed' : '#a78bfa' }}
                  className="inline-block h-3 w-5 shrink-0 rounded-[4px] border-2"
                />
                <span className="truncate font-medium">← 流入元 (上流)</span>
              </div>
              <div className="flex items-center gap-2">
                <span
                  style={{ borderColor: isLight ? '#0284c7' : '#38bdf8' }}
                  className="inline-block h-3 w-5 shrink-0 rounded-[4px] border-2"
                />
                <span className="truncate font-medium">→ 分岐先 (下流)</span>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
