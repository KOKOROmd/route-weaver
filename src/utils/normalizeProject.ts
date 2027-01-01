import { CUSTOM_FIELD_PRESETS } from '../data/presets';
import type {
  AppFlowEdge,
  AppFlowNode,
  EdgeArrowType,
  EdgeLabelPosition,
  EdgeLabelStyle,
  EdgeLineStyle,
  FlowBoard,
  FlowProject,
  NodeBorderStyle,
  NodeCustomColors,
  NodeShape,
} from '../types/flowchart';
import { ACCENT_COLORS, NODE_KIND_META, normalizeHex } from './colors';

const NODE_SHAPES: Record<NodeShape, true> = {
  rounded: true,
  rect: true,
  stadium: true,
  subroutine: true,
  hexagon: true,
};

const BORDER_STYLES: Record<NodeBorderStyle, true> = {
  solid: true,
  dashed: true,
  thick: true,
};

const EDGE_LINE_STYLES: Record<EdgeLineStyle, true> = {
  solid: true,
  dashed: true,
  thick: true,
};

const EDGE_ARROW_TYPES: Record<EdgeArrowType, true> = {
  arrow: true,
  both: true,
  none: true,
};

const EDGE_LABEL_POSITIONS: Record<EdgeLabelPosition, true> = {
  center: true,
  source: true,
  target: true,
  auto: true,
};

const EDGE_LABEL_STYLES: Record<EdgeLabelStyle, true> = {
  card: true,
  mermaid: true,
};

function sanitizeCustomColors(raw: unknown): NodeCustomColors | undefined {
  if (!isObject(raw)) return undefined;
  const fill = normalizeHex(typeof raw.fill === 'string' ? raw.fill : undefined);
  const headerBg = normalizeHex(typeof raw.headerBg === 'string' ? raw.headerBg : undefined);
  const stroke = normalizeHex(typeof raw.stroke === 'string' ? raw.stroke : undefined);
  const textColor = normalizeHex(typeof raw.textColor === 'string' ? raw.textColor : undefined);
  if (!fill && !headerBg && !stroke && !textColor) return undefined;
  return {
    ...(fill ? { fill } : {}),
    ...(headerBg ? { headerBg } : {}),
    ...(stroke ? { stroke } : {}),
    ...(textColor ? { textColor } : {}),
  };
}

function isObject(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function records(value: unknown): Record<string, unknown>[] {
  return Array.isArray(value) ? value.filter(isObject) : [];
}

function text(value: unknown, fallback = '') {
  return typeof value === 'string' ? value : fallback;
}

function keyOf<T extends object>(map: T, value: unknown, fallback: keyof T): keyof T {
  return typeof value === 'string' && Object.hasOwn(map, value) ? value as keyof T : fallback;
}

export function normalizeProject(raw: unknown): FlowProject | null {
  if (!isObject(raw)) return null;
  const source = records(raw.boards);
  if (!source.length) return null;

  const timestamp = Date.now();
  const now = new Date(timestamp).toISOString();
  const preset = keyOf(CUSTOM_FIELD_PRESETS, raw.preset, 'game');
  const axes = CUSTOM_FIELD_PRESETS[preset];
  const boards = source.map((b, index): FlowBoard => {
    const nodes: AppFlowNode[] = [];
    for (const node of records(b.nodes)) {
      if (typeof node.id !== 'string') continue;
      const d = isObject(node.data) ? node.data : {};
      const kind = keyOf(NODE_KIND_META, d.kind, 'scene');
      const pos = isObject(node.position) ? node.position : {};
      const values = isObject(d.customValues) ? d.customValues : {};
      const { branchCollapsed, spoilerMasked, customColors, borderStyle, shape, ...rest } = d;
      const validCustomColors = sanitizeCustomColors(customColors);
      const validBorderStyle =
        typeof borderStyle === 'string' && Object.hasOwn(BORDER_STYLES, borderStyle)
          ? (borderStyle as NodeBorderStyle)
          : undefined;
      const validShape =
        typeof shape === 'string' && Object.hasOwn(NODE_SHAPES, shape)
          ? (shape as NodeShape)
          : undefined;
      nodes.push({
        ...node,
        id: node.id,
        type: kind === 'lane' ? 'laneNode' : 'flowCard',
        position: {
          ...pos,
          x: typeof pos.x === 'number' && Number.isFinite(pos.x) ? pos.x : 0,
          y: typeof pos.y === 'number' && Number.isFinite(pos.y) ? pos.y : 0,
        },
        data: {
          ...rest, kind,
          ...(branchCollapsed === true && { branchCollapsed }),
          ...(spoilerMasked === true && { spoilerMasked }),
          ...(validCustomColors && { customColors: validCustomColors }),
          ...(validBorderStyle && { borderStyle: validBorderStyle }),
          ...(validShape && { shape: validShape }),
          title: text(d.title), summary: text(d.summary), location: text(d.location),
          timeLabel: text(d.timeLabel), seasonOrPhase: text(d.seasonOrPhase),
          routeTag: text(d.routeTag),
          color: keyOf(ACCENT_COLORS, d.color, NODE_KIND_META[kind].defaultColor),
          customValues: Object.fromEntries(Object.entries(values).filter(
            (entry): entry is [string, string | boolean | number] =>
              ['string', 'boolean', 'number'].includes(typeof entry[1])
          )),
          ...('laneSubtitle' in d && { laneSubtitle: text(d.laneSubtitle) }),
          ...('saveNumber' in d && { saveNumber: text(d.saveNumber) }),
          ...('saveTiming' in d && { saveTiming: text(d.saveTiming) }),
          ...('loadNumber' in d && { loadNumber: text(d.loadNumber) }),
          ...('loadTiming' in d && { loadTiming: text(d.loadTiming) }),
          ...('linkedBoardId' in d && { linkedBoardId: text(d.linkedBoardId) }),
          ...('linkedNodeId' in d && { linkedNodeId: text(d.linkedNodeId) }),
        },
      });
    }
    const ids = new Set(nodes.map((n) => n.id));
    const edges: AppFlowEdge[] = [];
    for (const edge of records(b.edges)) {
      const { id, source, target } = edge;
      if (typeof id === 'string' && typeof source === 'string' && typeof target === 'string' &&
          ids.has(source) && ids.has(target)) {
        const rawData = isObject(edge.data) ? edge.data : undefined;
        let normalizedData: AppFlowEdge['data'] = undefined;
        if (rawData) {
          const customColor = normalizeHex(typeof rawData.customColor === 'string' ? rawData.customColor : undefined);
          const lineStyle =
            typeof rawData.lineStyle === 'string' && Object.hasOwn(EDGE_LINE_STYLES, rawData.lineStyle)
              ? (rawData.lineStyle as EdgeLineStyle)
              : undefined;
          const arrowType =
            typeof rawData.arrowType === 'string' && Object.hasOwn(EDGE_ARROW_TYPES, rawData.arrowType)
              ? (rawData.arrowType as EdgeArrowType)
              : undefined;
          const labelPosition =
            typeof rawData.labelPosition === 'string' && Object.hasOwn(EDGE_LABEL_POSITIONS, rawData.labelPosition)
              ? (rawData.labelPosition as EdgeLabelPosition)
              : undefined;
          const labelStyle =
            typeof rawData.labelStyle === 'string' && Object.hasOwn(EDGE_LABEL_STYLES, rawData.labelStyle)
              ? (rawData.labelStyle as EdgeLabelStyle)
              : undefined;
          const labelOffsetX =
            typeof rawData.labelOffsetX === 'number' && Number.isFinite(rawData.labelOffsetX)
              ? rawData.labelOffsetX
              : undefined;
          const labelOffsetY =
            typeof rawData.labelOffsetY === 'number' && Number.isFinite(rawData.labelOffsetY)
              ? rawData.labelOffsetY
              : undefined;
          normalizedData = {
            ...rawData,
            ...(typeof rawData.color === 'string' && Object.hasOwn(ACCENT_COLORS, rawData.color)
              ? { color: rawData.color as keyof typeof ACCENT_COLORS }
              : { color: undefined }),
            ...(customColor ? { customColor } : { customColor: undefined }),
            ...(lineStyle ? { lineStyle } : { lineStyle: undefined }),
            ...(arrowType ? { arrowType } : { arrowType: undefined }),
            ...(labelPosition ? { labelPosition } : { labelPosition: undefined }),
            ...(labelStyle ? { labelStyle } : { labelStyle: undefined }),
            ...(labelOffsetX !== undefined ? { labelOffsetX } : { labelOffsetX: undefined }),
            ...(labelOffsetY !== undefined ? { labelOffsetY } : { labelOffsetY: undefined }),
          };
        }
        edges.push({ ...edge, id, source, target, ...(normalizedData ? { data: normalizedData } : {}) });
      }
    }
    return {
      ...b,
      id: typeof b.id === 'string' ? b.id : `board_${timestamp}_${index}`,
      name: text(b.name, `ボード ${index + 1}`), category: text(b.category),
      episodeOrScope: text(b.episodeOrScope), defaultLocation: text(b.defaultLocation),
      defaultTimeRange: text(b.defaultTimeRange), description: text(b.description),
      color: keyOf(ACCENT_COLORS, b.color, 'indigo'),
      nodes, edges, updatedAt: text(b.updatedAt, now),
    };
  });

  const customFields: FlowProject['customFields'] = [];
  for (const field of records(raw.customFields)) {
    const { id, name, type, options } = field;
    if (typeof id !== 'string' || typeof name !== 'string') continue;
    customFields.push({
      ...field, id, name,
      type: type === 'number' || type === 'boolean' || type === 'select' ? type : 'text',
      showOnCard: field.showOnCard === true,
      ...('options' in field && {
        options: Array.isArray(options) ? options.filter((v) => typeof v === 'string') : [],
      }),
    });
  }
  return {
    ...raw,
    id: typeof raw.id === 'string' ? raw.id : `proj_${timestamp}_${Math.random().toString(36).slice(2, 6)}`,
    name: text(raw.name, '無題のプロジェクト'), subtitle: text(raw.subtitle), preset,
    timeAxisLabel: text(raw.timeAxisLabel, axes.timeAxisLabel),
    phaseAxisLabel: text(raw.phaseAxisLabel, axes.phaseAxisLabel),
    locationAxisLabel: text(raw.locationAxisLabel, axes.locationAxisLabel),
    customFields, boards,
    activeBoardId: boards.find((b) => b.id === raw.activeBoardId)?.id ?? boards[0].id,
    updatedAt: text(raw.updatedAt, now),
  };
}
