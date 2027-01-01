import type {
  AppFlowEdge,
  AppFlowNode,
  EdgeArrowType,
  EdgeLineStyle,
  FlowNodeKind,
  NodeBorderStyle,
  NodeCustomColors,
  NodeShape,
} from '../types/flowchart';
import { NODE_KIND_META, normalizeHex } from './colors';

export interface MermaidParseResult {
  direction: 'TB' | 'LR';
  nodes: AppFlowNode[];
  edges: AppFlowEdge[];
  warnings: string[];
}

interface ParsedStyle {
  customColors?: NodeCustomColors;
  borderStyle?: NodeBorderStyle;
}

interface ParsedNodeDraft {
  mermaidId: string;
  title: string;
  kind: FlowNodeKind;
  shape: NodeShape;
  className?: string;
  style?: ParsedStyle;
}

function unquote(text: string): string {
  const t = text.trim();
  const unwrapped =
    (t.startsWith('"') && t.endsWith('"')) || (t.startsWith("'") && t.endsWith("'"))
      ? t.slice(1, -1)
      : t;
  return unwrapped.replace(/<br\s*\/?>/gi, '\n').trim();
}

function parseStyleProps(raw: string): ParsedStyle {
  const customColors: NodeCustomColors = {};
  let borderStyle: NodeBorderStyle | undefined;

  for (const part of raw.split(',')) {
    const idx = part.indexOf(':');
    if (idx === -1) continue;
    const key = part.slice(0, idx).trim().toLowerCase();
    const val = part.slice(idx + 1).trim();
    if (key === 'fill') {
      const hex = normalizeHex(val);
      if (hex) customColors.fill = hex;
    } else if (key === 'stroke') {
      const hex = normalizeHex(val);
      if (hex) customColors.stroke = hex;
    } else if (key === 'color') {
      const hex = normalizeHex(val);
      if (hex) customColors.textColor = hex;
    } else if (key === 'stroke-dasharray') {
      if (val && val !== '0' && val !== 'none') {
        borderStyle = 'dashed';
      }
    } else if (key === 'stroke-width') {
      const px = parseFloat(val);
      if (Number.isFinite(px) && px >= 3 && borderStyle !== 'dashed') {
        borderStyle = 'thick';
      }
    }
  }

  return {
    ...(Object.keys(customColors).length > 0 ? { customColors } : {}),
    ...(borderStyle ? { borderStyle } : {}),
  };
}

function parseNodeToken(token: string): {
  id: string;
  title?: string;
  shape?: NodeShape;
  kind?: FlowNodeKind;
  className?: string;
} | null {
  let s = token.trim();
  if (!s) return null;

  let className: string | undefined;
  const classMatch = s.match(/:::([A-Za-z0-9_-]+)$/);
  if (classMatch) {
    className = classMatch[1];
    s = s.slice(0, classMatch.index).trim();
  }

  const patterns: {
    regex: RegExp;
    shape: NodeShape;
    kind: FlowNodeKind;
  }[] = [
    { regex: /^([A-Za-z0-9_-]+)\(\[([\s\S]*?)\]\)$/, shape: 'stadium', kind: 'start' },
    { regex: /^([A-Za-z0-9_-]+)\(\(([\s\S]*?)\)\)$/, shape: 'stadium', kind: 'scene' },
    { regex: /^([A-Za-z0-9_-]+)\[\[([\s\S]*?)\]\]$/, shape: 'subroutine', kind: 'portal' },
    { regex: /^([A-Za-z0-9_-]+)\{\{([\s\S]*?)\}\}$/, shape: 'hexagon', kind: 'condition' },
    { regex: /^([A-Za-z0-9_-]+)\{([\s\S]*?)\}$/, shape: 'hexagon', kind: 'branch' },
    { regex: /^([A-Za-z0-9_-]+)\[([\s\S]*?)\]$/, shape: 'rect', kind: 'scene' },
    { regex: /^([A-Za-z0-9_-]+)\(([\s\S]*?)\)$/, shape: 'rounded', kind: 'scene' },
  ];

  for (const p of patterns) {
    const m = s.match(p.regex);
    if (m) {
      return {
        id: m[1],
        title: unquote(m[2]),
        shape: p.shape,
        kind: p.kind,
        className,
      };
    }
  }

  const bare = s.match(/^([A-Za-z0-9_-]+)$/);
  if (bare) {
    return { id: bare[1], className };
  }
  return null;
}

function classifyConnector(raw: string): {
  lineStyle: EdgeLineStyle;
  arrowType: EdgeArrowType;
  label?: string;
} {
  const s = raw.trim();
  // パイプ付きラベル: -->|label|
  let label: string | undefined;
  let core = s;
  const pipeMatch = s.match(/^([^\s|]+)\s*\|([\s\S]*?)\|$/);
  if (pipeMatch) {
    core = pipeMatch[1].trim();
    label = unquote(pipeMatch[2]);
  } else {
    // インラインラベル: -- label --> / -. label .-> / == label ==>
    const inlineDashed = s.match(/^-\.\s+([\s\S]+?)\s+\.->$/);
    const inlineThick = s.match(/^==\s+([\s\S]+?)\s+==>$/);
    const inlineSolid = s.match(/^--\s+([\s\S]+?)\s+-->$/);
    const inlineLine = s.match(/^--\s+([\s\S]+?)\s+---$/);
    if (inlineDashed) {
      return { lineStyle: 'dashed', arrowType: 'arrow', label: unquote(inlineDashed[1]) };
    }
    if (inlineThick) {
      return { lineStyle: 'thick', arrowType: 'arrow', label: unquote(inlineThick[1]) };
    }
    if (inlineSolid) {
      return { lineStyle: 'solid', arrowType: 'arrow', label: unquote(inlineSolid[1]) };
    }
    if (inlineLine) {
      return { lineStyle: 'solid', arrowType: 'none', label: unquote(inlineLine[1]) };
    }
  }

  if (core.includes('.')) {
    const arrowType: EdgeArrowType =
      core.startsWith('<') && core.endsWith('>')
        ? 'both'
        : core.endsWith('>')
        ? 'arrow'
        : 'none';
    return { lineStyle: 'dashed', arrowType, label };
  }
  if (core.includes('=')) {
    const arrowType: EdgeArrowType =
      core.startsWith('<') && core.endsWith('>')
        ? 'both'
        : core.endsWith('>')
        ? 'arrow'
        : 'none';
    return { lineStyle: 'thick', arrowType, label };
  }
  const arrowType: EdgeArrowType =
    core.startsWith('<') && core.endsWith('>')
      ? 'both'
      : core.endsWith('>')
      ? 'arrow'
      : 'none';
  return { lineStyle: 'solid', arrowType, label };
}

const EDGE_LINE_REGEX =
  /^(.+?)\s+(<-?\.+-?>|-\.->|-\.-|<==+>|==+>|===+|<--+>|--+>|---+|-\.\s+[\s\S]+?\s+\.->|==\s+[\s\S]+?\s+==>|__\s+[\s\S]+?\s+__|-\-\s+[\s\S]+?\s+-->|--\s+[\s\S]+?\s+---)(?:\s*\|([\s\S]*?)\|)?\s+(.+)$/;

export function parseMermaidFlowchart(input: string): MermaidParseResult {
  const warnings: string[] = [];
  let direction: 'TB' | 'LR' = 'TB';

  const nodeDrafts = new Map<string, ParsedNodeDraft>();
  const classDefs = new Map<string, ParsedStyle>();
  const directStyles = new Map<string, ParsedStyle>();
  const edgeDrafts: {
    sourceId: string;
    targetId: string;
    label?: string;
    lineStyle: EdgeLineStyle;
    arrowType: EdgeArrowType;
  }[] = [];
  const linkStyles = new Map<number, string>();

  const subgraphs: { title: string; memberIds: string[] }[] = [];
  const subgraphStack: { title: string; memberIds: string[] }[] = [];

  const ensureNode = (token: ReturnType<typeof parseNodeToken>) => {
    if (!token) return null;
    const existing = nodeDrafts.get(token.id);
    if (!existing) {
      nodeDrafts.set(token.id, {
        mermaidId: token.id,
        title: token.title ?? token.id,
        kind: token.kind ?? 'scene',
        shape: token.shape ?? 'rounded',
        className: token.className,
      });
    } else {
      if (token.title !== undefined) existing.title = token.title;
      if (token.shape !== undefined) existing.shape = token.shape;
      if (token.kind !== undefined) existing.kind = token.kind;
      if (token.className !== undefined) existing.className = token.className;
    }
    const currentSg = subgraphStack[subgraphStack.length - 1];
    if (currentSg && !currentSg.memberIds.includes(token.id)) {
      currentSg.memberIds.push(token.id);
    }
    return token.id;
  };

  // コードフェンスを剥がす
  const cleaned = input
    .replace(/^\s*```(?:mermaid)?\s*$/gim, '')
    .split(/\r\n?|\n/);

  for (const rawLine of cleaned) {
    const line = rawLine.trim();
    if (!line || line.startsWith('%%')) continue;

    // 方向宣言
    const dirMatch = line.match(/^(?:flowchart|graph)\s+(TD|TB|LR|RL|BT)\b/i);
    if (dirMatch) {
      const d = dirMatch[1].toUpperCase();
      direction = d === 'LR' || d === 'RL' ? 'LR' : 'TB';
      continue;
    }

    // subgraph 開始
    const sgMatch = line.match(/^subgraph\s+(.+)$/i);
    if (sgMatch) {
      const body = sgMatch[1].trim();
      const bracketMatch = body.match(/^[A-Za-z0-9_-]+\s*\[([\s\S]*?)\]$/);
      const title = bracketMatch ? unquote(bracketMatch[1]) : unquote(body);
      const sg = { title: title || 'グループ', memberIds: [] };
      subgraphs.push(sg);
      subgraphStack.push(sg);
      continue;
    }

    // subgraph 終了
    if (/^end$/i.test(line)) {
      subgraphStack.pop();
      continue;
    }

    // classDef
    const classDefMatch = line.match(/^classDef\s+([A-Za-z0-9_-]+)\s+(.+)$/i);
    if (classDefMatch) {
      classDefs.set(classDefMatch[1], parseStyleProps(classDefMatch[2]));
      continue;
    }

    // class A,B className
    const classAssignMatch = line.match(/^class\s+([A-Za-z0-9_,\s-]+?)\s+([A-Za-z0-9_-]+)$/i);
    if (classAssignMatch) {
      const ids = classAssignMatch[1].split(',').map((v) => v.trim()).filter(Boolean);
      const cls = classAssignMatch[2];
      for (const nid of ids) {
        const draft = nodeDrafts.get(nid);
        if (draft) {
          draft.className = cls;
        } else {
          nodeDrafts.set(nid, {
            mermaidId: nid,
            title: nid,
            kind: 'scene',
            shape: 'rounded',
            className: cls,
          });
        }
      }
      continue;
    }

    // style A fill:#...,stroke:#...
    const styleMatch = line.match(/^style\s+([A-Za-z0-9_-]+)\s+(.+)$/i);
    if (styleMatch) {
      directStyles.set(styleMatch[1], parseStyleProps(styleMatch[2]));
      continue;
    }

    // linkStyle 0 stroke:#...
    const linkStyleMatch = line.match(/^linkStyle\s+(\d+)\s+(.+)$/i);
    if (linkStyleMatch) {
      const idx = Number(linkStyleMatch[1]);
      const st = parseStyleProps(linkStyleMatch[2]);
      if (st.customColors?.stroke) {
        linkStyles.set(idx, st.customColors.stroke);
      }
      continue;
    }

    // エッジ行
    const edgeMatch = line.match(EDGE_LINE_REGEX);
    if (edgeMatch) {
      const leftToken = parseNodeToken(edgeMatch[1]);
      const connectorRaw = edgeMatch[3] ? `${edgeMatch[2]}|${edgeMatch[3]}|` : edgeMatch[2];
      const rightToken = parseNodeToken(edgeMatch[4]);
      if (leftToken && rightToken) {
        const srcId = ensureNode(leftToken);
        const tgtId = ensureNode(rightToken);
        if (srcId && tgtId) {
          const conn = classifyConnector(connectorRaw);
          edgeDrafts.push({
            sourceId: srcId,
            targetId: tgtId,
            label: conn.label,
            lineStyle: conn.lineStyle,
            arrowType: conn.arrowType,
          });
        }
        continue;
      }
    }

    // 単体ノード行
    const single = parseNodeToken(line);
    if (single) {
      ensureNode(single);
      continue;
    }

    warnings.push(`未対応の行をスキップしました: ${line}`);
  }

  const stamp = Date.now();
  const idMap = new Map<string, string>();
  let nodeIdx = 0;

  const cardNodes: AppFlowNode[] = [];
  for (const draft of nodeDrafts.values()) {
    const newId = `node_mmd_${stamp}_${nodeIdx++}`;
    idMap.set(draft.mermaidId, newId);

    const clsStyle = draft.className ? classDefs.get(draft.className) : undefined;
    const directStyle = directStyles.get(draft.mermaidId);
    const mergedColors: NodeCustomColors | undefined =
      clsStyle?.customColors || directStyle?.customColors
        ? {
            ...(clsStyle?.customColors ?? {}),
            ...(directStyle?.customColors ?? {}),
          }
        : undefined;
    const mergedBorder = directStyle?.borderStyle ?? clsStyle?.borderStyle;

    cardNodes.push({
      id: newId,
      type: 'flowCard',
      position: { x: 0, y: 0 },
      data: {
        kind: draft.kind,
        title: draft.title,
        summary: '',
        location: '',
        timeLabel: '',
        seasonOrPhase: '',
        routeTag: '',
        color: NODE_KIND_META[draft.kind].defaultColor,
        shape: draft.shape,
        ...(mergedColors ? { customColors: mergedColors } : {}),
        ...(mergedBorder ? { borderStyle: mergedBorder } : {}),
        customValues: {},
      },
    });
  }

  const laneNodes: AppFlowNode[] = subgraphs
    .map((sg, idx): AppFlowNode | null => {
      const linked = sg.memberIds
        .map((mid) => idMap.get(mid))
        .filter((v): v is string => Boolean(v));
      if (linked.length === 0) return null;
      return {
        id: `lane_mmd_${stamp}_${idx}`,
        type: 'laneNode',
        position: { x: 0, y: 0 },
        zIndex: -10,
        style: { width: 420, height: 280 },
        data: {
          kind: 'lane',
          title: sg.title,
          summary: '',
          location: '',
          timeLabel: '',
          seasonOrPhase: '',
          routeTag: '',
          color: 'sky',
          laneWidth: 420,
          laneHeight: 280,
          laneLinkedNodeIds: linked,
          laneAutoFit: true,
          customValues: {},
        },
      };
    })
    .filter((v): v is AppFlowNode => v !== null);

  const edges: AppFlowEdge[] = edgeDrafts.map((ed, idx) => {
    const strokeHex = linkStyles.get(idx);
    return {
      id: `edge_mmd_${stamp}_${idx}`,
      source: idMap.get(ed.sourceId)!,
      target: idMap.get(ed.targetId)!,
      type: 'interactive',
      label: ed.label,
      data: {
        lineStyle: ed.lineStyle,
        dashed: ed.lineStyle === 'dashed',
        arrowType: ed.arrowType,
        labelPosition: 'center',
        labelStyle: 'mermaid',
        ...(strokeHex ? { customColor: strokeHex } : {}),
      },
    };
  });

  return {
    direction,
    nodes: [...laneNodes, ...cardNodes],
    edges,
    warnings,
  };
}
