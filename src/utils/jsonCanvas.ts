import type {
  AccentColor,
  AppFlowEdge,
  AppFlowNode,
  EdgeArrowType,
  FlowBoard,
  FlowProject,
} from '../types/flowchart';
import { ACCENT_COLORS, normalizeHex } from './colors';
import { getNodeDimensions } from './nodeDimensions';
import { applySpoilers } from './spoiler';
import { findNodeIdsInsideLane } from './laneSync';

// JSON Canvas Spec 1.0 (https://jsoncanvas.org/spec/1.0/)
export type JsonCanvasSide = 'top' | 'right' | 'bottom' | 'left';
export type JsonCanvasEnd = 'none' | 'arrow';

export interface JsonCanvasNodeBase {
  id: string;
  type: 'text' | 'file' | 'link' | 'group';
  x: number;
  y: number;
  width: number;
  height: number;
  color?: string;
}

export interface JsonCanvasTextNode extends JsonCanvasNodeBase {
  type: 'text';
  text: string;
}

export interface JsonCanvasFileNode extends JsonCanvasNodeBase {
  type: 'file';
  file: string;
  subpath?: string;
}

export interface JsonCanvasLinkNode extends JsonCanvasNodeBase {
  type: 'link';
  url: string;
}

export interface JsonCanvasGroupNode extends JsonCanvasNodeBase {
  type: 'group';
  label?: string;
  background?: string;
  backgroundStyle?: 'cover' | 'ratio' | 'repeat';
}

export type JsonCanvasNode =
  | JsonCanvasTextNode
  | JsonCanvasFileNode
  | JsonCanvasLinkNode
  | JsonCanvasGroupNode;

export interface JsonCanvasEdge {
  id: string;
  fromNode: string;
  fromSide?: JsonCanvasSide;
  fromEnd?: JsonCanvasEnd;
  toNode: string;
  toSide?: JsonCanvasSide;
  toEnd?: JsonCanvasEnd;
  color?: string;
  label?: string;
}

export interface JsonCanvasDocument {
  nodes?: JsonCanvasNode[];
  edges?: JsonCanvasEdge[];
}

const ACCENT_TO_CANVAS_COLOR: Record<AccentColor, string> = {
  rose: '1',
  amber: '2',
  emerald: '4',
  sky: '5',
  teal: '5',
  violet: '6',
  indigo: '6',
  slate: '#64748b',
};

const CANVAS_COLOR_TO_ACCENT: Record<string, AccentColor> = {
  '1': 'rose',
  '2': 'amber',
  '3': 'amber',
  '4': 'emerald',
  '5': 'sky',
  '6': 'violet',
};

function resolveSides(
  src: AppFlowNode,
  tgt: AppFlowNode
): { fromSide: JsonCanvasSide; toSide: JsonCanvasSide } {
  const dx = tgt.position.x - src.position.x;
  const dy = tgt.position.y - src.position.y;
  if (Math.abs(dx) > Math.abs(dy) * 1.15) {
    return dx >= 0
      ? { fromSide: 'right', toSide: 'left' }
      : { fromSide: 'left', toSide: 'right' };
  }
  return dy >= 0
    ? { fromSide: 'bottom', toSide: 'top' }
    : { fromSide: 'top', toSide: 'bottom' };
}

function formatNodeMarkdown(project: FlowProject, node: AppFlowNode): string {
  const lines: string[] = [];
  lines.push(`# ${node.data.title || '無題'}`);

  const meta: string[] = [];
  if (node.data.location) meta.push(`📍 ${node.data.location}`);
  if (node.data.timeLabel) meta.push(`⏱ ${node.data.timeLabel}`);
  if (node.data.seasonOrPhase) meta.push(`📅 ${node.data.seasonOrPhase}`);
  if (node.data.routeTag) meta.push(`🏷 ${node.data.routeTag}`);
  if (meta.length > 0) {
    lines.push(meta.join(' / '));
  }

  if (node.data.summary?.trim()) {
    lines.push('', node.data.summary.trim());
  }

  const customLines: string[] = [];
  for (const cf of project.customFields) {
    const val = node.data.customValues?.[cf.id];
    if (val !== undefined && val !== '' && val !== false) {
      customLines.push(`- **${cf.name}**: ${typeof val === 'boolean' ? 'ON' : String(val)}`);
    }
  }
  if (customLines.length > 0) {
    lines.push('', ...customLines);
  }

  return lines.join('\n');
}

export function exportBoardToJsonCanvas(
  project: FlowProject,
  board: FlowBoard,
  spoilerSafe = false
): JsonCanvasDocument {
  const targetBoard = spoilerSafe ? applySpoilers(board) : board;
  const visibleNodes = targetBoard.nodes.filter((n) => !n.hidden);
  const visibleIdSet = new Set(visibleNodes.map((n) => n.id));
  const nodeMap = new Map(visibleNodes.map((n) => [n.id, n]));

  const canvasNodes: JsonCanvasNode[] = visibleNodes.map((n) => {
    const customHex = normalizeHex(n.data.customColors?.fill) ?? normalizeHex(n.data.customColors?.stroke);
    const color = customHex ?? ACCENT_TO_CANVAS_COLOR[n.data.color] ?? ACCENT_COLORS[n.data.color]?.hex;

    if (n.data.kind === 'lane') {
      const width = Math.round(
        Number(n.style?.width) || n.measured?.width || n.data.laneWidth || 760
      );
      const height = Math.round(
        Number(n.style?.height) || n.measured?.height || n.data.laneHeight || 280
      );
      const label = [n.data.title, n.data.laneSubtitle].filter(Boolean).join(' - ');
      return {
        id: n.id,
        type: 'group',
        x: Math.round(n.position.x),
        y: Math.round(n.position.y),
        width,
        height,
        ...(label ? { label } : {}),
        ...(color ? { color } : {}),
      };
    }

    const dims = getNodeDimensions(n);
    return {
      id: n.id,
      type: 'text',
      x: Math.round(n.position.x),
      y: Math.round(n.position.y),
      width: Math.round(dims.width),
      height: Math.round(dims.height),
      text: formatNodeMarkdown(project, n),
      ...(color ? { color } : {}),
    };
  });

  const canvasEdges: JsonCanvasEdge[] = [];
  for (const e of targetBoard.edges) {
    if (e.hidden || !visibleIdSet.has(e.source) || !visibleIdSet.has(e.target)) continue;
    const src = nodeMap.get(e.source);
    const tgt = nodeMap.get(e.target);
    if (!src || !tgt) continue;

    const { fromSide, toSide } = resolveSides(src, tgt);
    const arrowType: EdgeArrowType = e.data?.arrowType ?? 'arrow';
    const fromEnd: JsonCanvasEnd = arrowType === 'both' ? 'arrow' : 'none';
    const toEnd: JsonCanvasEnd = arrowType === 'none' ? 'none' : 'arrow';
    const edgeColor =
      normalizeHex(e.data?.customColor) ??
      (e.data?.color ? ACCENT_TO_CANVAS_COLOR[e.data.color] : undefined);

    canvasEdges.push({
      id: e.id,
      fromNode: e.source,
      fromSide,
      fromEnd,
      toNode: e.target,
      toSide,
      toEnd,
      ...(edgeColor ? { color: edgeColor } : {}),
      ...(e.label ? { label: String(e.label) } : {}),
    });
  }

  return { nodes: canvasNodes, edges: canvasEdges };
}

function parseColor(raw?: string): { color: AccentColor; customHex?: string } {
  if (!raw) return { color: 'indigo' };
  const trimmed = raw.trim();
  if (CANVAS_COLOR_TO_ACCENT[trimmed]) {
    return { color: CANVAS_COLOR_TO_ACCENT[trimmed] };
  }
  const hex = normalizeHex(trimmed);
  if (hex) {
    return { color: 'indigo', customHex: hex };
  }
  return { color: 'indigo' };
}

function parseTextContent(rawText: string): {
  title: string;
  summary: string;
  location: string;
  timeLabel: string;
  seasonOrPhase: string;
  routeTag: string;
} {
  const lines = rawText.replace(/\r\n?/g, '\n').split('\n');
  let title = '';
  let location = '';
  let timeLabel = '';
  let seasonOrPhase = '';
  let routeTag = '';
  const bodyLines: string[] = [];

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].trim();
    if (!title && line) {
      const headingMatch = line.match(/^#{1,6}\s+(.+)$/);
      title = headingMatch ? headingMatch[1].trim() : line;
      continue;
    }
    if (
      !bodyLines.length &&
      (line.includes('📍') || line.includes('⏱') || line.includes('📅') || line.includes('🏷'))
    ) {
      for (const part of line.split('/').map((p) => p.trim())) {
        if (part.startsWith('📍')) location = part.replace(/^📍\s*/, '');
        else if (part.startsWith('⏱')) timeLabel = part.replace(/^⏱\s*/, '');
        else if (part.startsWith('📅')) seasonOrPhase = part.replace(/^📅\s*/, '');
        else if (part.startsWith('🏷')) routeTag = part.replace(/^🏷\s*/, '');
      }
      continue;
    }
    bodyLines.push(lines[i]);
  }

  return {
    title: title || '無題のカード',
    summary: bodyLines.join('\n').trim(),
    location,
    timeLabel,
    seasonOrPhase,
    routeTag,
  };
}

export interface JsonCanvasParseResult {
  nodes: AppFlowNode[];
  edges: AppFlowEdge[];
  warnings: string[];
}

export function parseJsonCanvas(input: string): JsonCanvasParseResult {
  const warnings: string[] = [];
  let doc: JsonCanvasDocument;
  try {
    doc = JSON.parse(input) as JsonCanvasDocument;
  } catch {
    return { nodes: [], edges: [], warnings: ['JSONとして解析できませんでした。'] };
  }

  if (!doc || typeof doc !== 'object') {
    return { nodes: [], edges: [], warnings: ['JSON Canvas の形式が不正です。'] };
  }

  const rawNodes = Array.isArray(doc.nodes) ? doc.nodes : [];
  const rawEdges = Array.isArray(doc.edges) ? doc.edges : [];
  const stamp = `${Date.now()}_${Math.random().toString(36).slice(2, 5)}`;
  const idMap = new Map<string, string>();

  const laneNodes: AppFlowNode[] = [];
  const cardNodes: AppFlowNode[] = [];

  rawNodes.forEach((rn, idx) => {
    if (!rn || typeof rn !== 'object' || typeof rn.id !== 'string') return;
    const x = typeof rn.x === 'number' && Number.isFinite(rn.x) ? rn.x : idx * 320;
    const y = typeof rn.y === 'number' && Number.isFinite(rn.y) ? rn.y : 0;
    const width = typeof rn.width === 'number' && rn.width > 0 ? rn.width : 300;
    const height = typeof rn.height === 'number' && rn.height > 0 ? rn.height : 160;
    const { color, customHex } = parseColor(rn.color);

    if (rn.type === 'group') {
      const newId = `lane_jc_${stamp}_${idx}`;
      idMap.set(rn.id, newId);
      laneNodes.push({
        id: newId,
        type: 'laneNode',
        position: { x, y },
        zIndex: -10,
        style: { width, height },
        data: {
          kind: 'lane',
          title: rn.label?.trim() || `グループ ${idx + 1}`,
          summary: '',
          location: '',
          timeLabel: '',
          seasonOrPhase: '',
          routeTag: '',
          color,
          ...(customHex ? { customColors: { stroke: customHex } } : {}),
          laneWidth: width,
          laneHeight: height,
          laneSubtitle: '',
          laneLinkedNodeIds: [],
          laneAutoFit: true,
          customValues: {},
        },
      });
      return;
    }

    const newId = `node_jc_${stamp}_${idx}`;
    idMap.set(rn.id, newId);

    let title = '無題のカード';
    let summary = '';
    let location = '';
    let timeLabel = '';
    let seasonOrPhase = '';
    let routeTag = '';

    if (rn.type === 'text') {
      const parsed = parseTextContent(typeof rn.text === 'string' ? rn.text : '');
      title = parsed.title;
      summary = parsed.summary;
      location = parsed.location;
      timeLabel = parsed.timeLabel;
      seasonOrPhase = parsed.seasonOrPhase;
      routeTag = parsed.routeTag;
    } else if (rn.type === 'file') {
      title = rn.file || 'ファイル';
      summary = rn.subpath ? `${rn.file}${rn.subpath}` : rn.file;
    } else if (rn.type === 'link') {
      title = rn.url || 'リンク';
      summary = rn.url || '';
    } else {
      warnings.push(`未対応のノード種別をスキップしました: ${(rn as { type?: string }).type}`);
      return;
    }

    cardNodes.push({
      id: newId,
      type: 'flowCard',
      position: { x, y },
      data: {
        kind: 'scene',
        title,
        summary,
        location,
        timeLabel,
        seasonOrPhase,
        routeTag,
        color,
        ...(customHex ? { customColors: { stroke: customHex } } : {}),
        customValues: {},
      },
    });
  });

  // グループ枠の内側にあるカードノードを自動リンク
  const allNodes = [...laneNodes, ...cardNodes];
  for (const lane of laneNodes) {
    const inside = findNodeIdsInsideLane(lane, allNodes);
    if (inside.length > 0) {
      lane.data.laneLinkedNodeIds = inside;
    }
  }

  const cardIdSet = new Set(cardNodes.map((n) => n.id));
  const edges: AppFlowEdge[] = [];

  rawEdges.forEach((re, idx) => {
    if (!re || typeof re !== 'object') return;
    const source = idMap.get(re.fromNode);
    const target = idMap.get(re.toNode);
    if (!source || !target || source === target) return;
    if (!cardIdSet.has(source) || !cardIdSet.has(target)) return;

    const fromArrow = re.fromEnd === 'arrow';
    const toArrow = re.toEnd !== 'none';
    const arrowType: EdgeArrowType =
      fromArrow && toArrow ? 'both' : !fromArrow && !toArrow ? 'none' : 'arrow';
    const { color, customHex } = parseColor(re.color);

    edges.push({
      id: `e_jc_${stamp}_${idx}`,
      source,
      target,
      type: 'interactive',
      label: typeof re.label === 'string' ? re.label : '',
      data: {
        arrowType,
        ...(re.color ? (customHex ? { customColor: customHex } : { color }) : {}),
      },
    });
  });

  return { nodes: allNodes, edges, warnings };
}
