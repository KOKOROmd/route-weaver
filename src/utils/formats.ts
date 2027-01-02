import type {
  AccentColor,
  AppFlowEdge,
  AppFlowNode,
  EdgeArrowType,
  EdgeLineStyle,
  FlowBoard,
  FlowNodeKind,
  FlowProject,
} from '../types/flowchart';
import { ACCENT_COLORS, NODE_KIND_META } from './colors';
import { applySpoilers } from './spoiler';
import { formatLoadInfo, formatSaveInfo } from './saveInfo';

function escapeDot(text: string): string {
  return text.replace(/\\/g, '\\\\').replace(/"/g, '\\"').replace(/\r?\n/g, '\\n');
}

function escapeD2String(text: string): string {
  return text.replace(/\\/g, '\\\\').replace(/"/g, '\\"').replace(/\r?\n/g, ' ');
}

function escapeCsvCell(val: string | number | boolean | undefined | null): string {
  const s = val === undefined || val === null ? '' : String(val);
  if (/[",\r\n]/.test(s)) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

/**
 * Graphviz (DOT言語) 書き出し
 */
export function generateBoardDot(
  project: FlowProject,
  rawBoard: FlowBoard,
  spoilerSafe = true
): string {
  const board = spoilerSafe ? applySpoilers(rawBoard) : rawBoard;
  const entityMap = new Map((project.entities ?? []).map((e) => [e.id, e]));
  const lines: string[] = [];
  lines.push(`// RouteWeaver Graphviz DOT export: ${board.name}`);
  lines.push('digraph Flowchart {');
  lines.push('  rankdir=TB;');
  lines.push('  overlap=false;');
  lines.push('  splines=true;');
  lines.push(
    '  node [fontname="Hiragino Sans, Yu Gothic UI, sans-serif", fontsize=11, style="rounded,filled"];'
  );
  lines.push(
    '  edge [fontname="Hiragino Sans, Yu Gothic UI, sans-serif", fontsize=10];'
  );
  lines.push('');

  const lanes = board.nodes.filter((n) => n.data.kind === 'lane');
  const cardNodes = board.nodes.filter((n) => n.data.kind !== 'lane');
  const safeIdMap = new Map<string, string>();
  cardNodes.forEach((n, idx) => safeIdMap.set(n.id, `n${idx + 1}`));

  const formatNodeDecl = (n: AppFlowNode, indent: string): string => {
    const id = safeIdMap.get(n.id)!;
    const d = n.data;
    const title = d.title || '無題';
    const subParts = [d.location, d.timeLabel].filter(Boolean);
    const entNames = (d.entityIds ?? [])
      .map((eid) => entityMap.get(eid)?.name)
      .filter(Boolean);
    if (entNames.length > 0) subParts.push(entNames.join('・'));
    const sub = subParts.length > 0 ? `\\n(${subParts.join(' / ')})` : '';
    const fill = d.customColors?.fill;
    const stroke =
      d.customColors?.stroke ?? ACCENT_COLORS[d.color]?.hex ?? '#6366f1';
    const fillColor = fill ?? `${stroke}22`;
    const shape =
      d.kind === 'branch' || d.kind === 'condition'
        ? 'diamond'
        : d.kind === 'start' || d.kind === 'ending'
        ? 'Mrecord'
        : d.kind === 'portal'
        ? 'component'
        : d.kind === 'note'
        ? 'note'
        : 'box';
    const hasSaveLoad = Boolean(formatSaveInfo(d) || formatLoadInfo(d));
    const peripheries = hasSaveLoad ? ', peripheries=2' : '';
    return `${indent}${id} [label="${escapeDot(title)}${escapeDot(sub)}", shape=${shape}, color="${stroke}", fillcolor="${fillColor}"${peripheries}];`;
  };

  const assigned = new Set<string>();
  lanes.forEach((lane, lIdx) => {
    const members = (lane.data.laneLinkedNodeIds ?? [])
      .map((nid) => cardNodes.find((c) => c.id === nid))
      .filter((c): c is AppFlowNode => c !== undefined && !assigned.has(c.id));
    if (members.length === 0) return;
    const lColor = ACCENT_COLORS[lane.data.color]?.hex ?? '#0ea5e9';
    lines.push(`  subgraph cluster_${lIdx + 1} {`);
    lines.push(`    label="${escapeDot(lane.data.title || `枠 ${lIdx + 1}`)}";`);
    lines.push('    style="rounded,dashed,filled";');
    lines.push(`    color="${lColor}";`);
    lines.push(`    fillcolor="${lColor}14";`);
    for (const m of members) {
      assigned.add(m.id);
      lines.push(formatNodeDecl(m, '    '));
    }
    lines.push('  }');
    lines.push('');
  });

  for (const n of cardNodes) {
    if (!assigned.has(n.id)) {
      lines.push(formatNodeDecl(n, '  '));
    }
  }
  lines.push('');

  for (const edge of board.edges) {
    const src = safeIdMap.get(edge.source);
    const tgt = safeIdMap.get(edge.target);
    if (!src || !tgt) continue;
    const d = edge.data;
    const color =
      d?.customColor ??
      (d?.color ? ACCENT_COLORS[d.color]?.hex : undefined) ??
      '#64748b';
    const lineStyle = d?.lineStyle ?? (d?.dashed ? 'dashed' : 'solid');
    const arrowType = d?.arrowType ?? 'arrow';
    const attrs: string[] = [`color="${color}"`];

    if (lineStyle === 'dashed') attrs.push('style="dashed"');
    else if (lineStyle === 'thick') attrs.push('penwidth=2.8');

    if (arrowType === 'both') attrs.push('dir=both');
    else if (arrowType === 'none') attrs.push('dir=none');

    if (edge.label) {
      attrs.push(`label="${escapeDot(String(edge.label))}"`);
    }

    lines.push(`  ${src} -> ${tgt} [${attrs.join(', ')}];`);
  }

  lines.push('}');
  return lines.join('\n');
}

/**
 * D2 (Terrastruct) 書き出し
 */
export function generateBoardD2(
  project: FlowProject,
  rawBoard: FlowBoard,
  spoilerSafe = true
): string {
  const board = spoilerSafe ? applySpoilers(rawBoard) : rawBoard;
  const entityMap = new Map((project.entities ?? []).map((e) => [e.id, e]));
  const lines: string[] = [];
  lines.push(`# RouteWeaver D2 export: ${board.name}`);
  lines.push('direction: down');
  lines.push('');

  const lanes = board.nodes.filter((n) => n.data.kind === 'lane');
  const cardNodes = board.nodes.filter((n) => n.data.kind !== 'lane');
  const nodePathMap = new Map<string, string>();
  const assigned = new Set<string>();

  const formatD2Shape = (kind: FlowNodeKind): string | null => {
    if (kind === 'branch' || kind === 'condition') return 'diamond';
    if (kind === 'start' || kind === 'ending') return 'oval';
    if (kind === 'note') return 'page';
    return null;
  };

  const makeCardLabel = (n: AppFlowNode) => {
    const d = n.data;
    const sub = [
      d.location,
      d.timeLabel,
      ...(d.entityIds ?? [])
        .map((eid) => entityMap.get(eid)?.name)
        .filter(Boolean),
    ]
      .filter(Boolean)
      .join(' / ');
    return escapeD2String(sub ? `${d.title || '無題'} (${sub})` : d.title || '無題');
  };

  lanes.forEach((lane, lIdx) => {
    const members = (lane.data.laneLinkedNodeIds ?? [])
      .map((nid) => cardNodes.find((c) => c.id === nid))
      .filter((c): c is AppFlowNode => c !== undefined && !assigned.has(c.id));
    if (members.length === 0) return;

    const lKey = `lane_${lIdx + 1}`;
    const lTitle = escapeD2String(lane.data.title || `レーン${lIdx + 1}`);
    const lColor = ACCENT_COLORS[lane.data.color]?.hex ?? '#0ea5e9';
    lines.push(`${lKey}: "${lTitle}" {`);
    lines.push(`  style.stroke: "${lColor}"`);
    lines.push('  style.stroke-dash: 4');
    members.forEach((m, mIdx) => {
      assigned.add(m.id);
      const mKey = `n${mIdx + 1}`;
      nodePathMap.set(m.id, `${lKey}.${mKey}`);
      const stroke =
        m.data.customColors?.stroke ?? ACCENT_COLORS[m.data.color]?.hex ?? '#6366f1';
      const shape = formatD2Shape(m.data.kind);
      const props = [`style.stroke: "${stroke}"`];
      if (shape) props.push(`shape: ${shape}`);
      lines.push(`  ${mKey}: "${makeCardLabel(m)}" { ${props.join('; ')} }`);
    });
    lines.push('}');
    lines.push('');
  });

  let standaloneIdx = 1;
  for (const n of cardNodes) {
    if (assigned.has(n.id)) continue;
    const key = `node_${standaloneIdx++}`;
    nodePathMap.set(n.id, key);
    const stroke =
      n.data.customColors?.stroke ?? ACCENT_COLORS[n.data.color]?.hex ?? '#6366f1';
    const shape = formatD2Shape(n.data.kind);
    const props = [`style.stroke: "${stroke}"`];
    if (shape) props.push(`shape: ${shape}`);
    lines.push(`${key}: "${makeCardLabel(n)}" { ${props.join('; ')} }`);
  }
  lines.push('');

  for (const edge of board.edges) {
    const src = nodePathMap.get(edge.source);
    const tgt = nodePathMap.get(edge.target);
    if (!src || !tgt) continue;
    const d = edge.data;
    const arrowType = d?.arrowType ?? 'arrow';
    const op = arrowType === 'both' ? '<->' : arrowType === 'none' ? '--' : '->';
    const labelPart = edge.label ? `: "${escapeD2String(String(edge.label))}"` : '';
    const color =
      d?.customColor ??
      (d?.color ? ACCENT_COLORS[d.color]?.hex : undefined) ??
      '#64748b';
    const lineStyle = d?.lineStyle ?? (d?.dashed ? 'dashed' : 'solid');
    const styleProps = [`style.stroke: "${color}"`];
    if (lineStyle === 'dashed') styleProps.push('style.stroke-dash: 4');
    if (lineStyle === 'thick') styleProps.push('style.stroke-width: 3');
    lines.push(`${src} ${op} ${tgt}${labelPart} { ${styleProps.join('; ')} }`);
  }

  return lines.join('\n');
}

/**
 * CSV 書き出し（シーン・ノード台帳表）
 */
export function generateNodesCsv(
  project: FlowProject,
  rawBoard: FlowBoard,
  spoilerSafe = true
): string {
  const board = spoilerSafe ? applySpoilers(rawBoard) : rawBoard;
  const entityMap = new Map((project.entities ?? []).map((e) => [e.id, e]));
  const customCols = project.customFields.map((cf) => cf.name);
  const header = [
    'title',
    'kind',
    'location',
    'timeLabel',
    'seasonOrPhase',
    'routeTag',
    'entities',
    'saveNumber',
    'saveTiming',
    'loadNumber',
    'loadTiming',
    'summary',
    ...customCols,
  ];
  const rows = [header.join(',')];

  for (const n of board.nodes) {
    if (n.data.kind === 'lane') continue;
    const d = n.data;
    const entNames = (d.entityIds ?? [])
      .map((eid) => entityMap.get(eid)?.name)
      .filter(Boolean)
      .join('; ');
    const customVals = project.customFields.map((cf) => {
      const v = d.customValues?.[cf.id];
      if (v === undefined || v === '') return '';
      if (typeof v === 'boolean') return v ? 'ON' : 'OFF';
      return String(v);
    });
    rows.push(
      [
        d.title,
        d.kind,
        d.location,
        d.timeLabel,
        d.seasonOrPhase,
        d.routeTag,
        entNames,
        d.saveNumber ?? '',
        d.saveTiming ?? '',
        d.loadNumber ?? '',
        d.loadTiming ?? '',
        d.summary,
        ...customVals,
      ]
        .map(escapeCsvCell)
        .join(',')
    );
  }
  return rows.join('\n');
}

/**
 * CSV 書き出し（分岐・接続線表）
 */
export function generateEdgesCsv(
  _project: FlowProject,
  rawBoard: FlowBoard,
  spoilerSafe = true
): string {
  const board = spoilerSafe ? applySpoilers(rawBoard) : rawBoard;
  const nodeMap = new Map(board.nodes.map((n) => [n.id, n]));
  const header = ['source', 'target', 'label', 'lineStyle', 'arrowType'];
  const rows = [header.join(',')];

  for (const e of board.edges) {
    const src = nodeMap.get(e.source);
    const tgt = nodeMap.get(e.target);
    if (!src || !tgt) continue;
    const lineStyle = e.data?.lineStyle ?? (e.data?.dashed ? 'dashed' : 'solid');
    const arrowType = e.data?.arrowType ?? 'arrow';
    rows.push(
      [
        src.data.title || src.id,
        tgt.data.title || tgt.id,
        String(e.label ?? ''),
        lineStyle,
        arrowType,
      ]
        .map(escapeCsvCell)
        .join(',')
    );
  }
  return rows.join('\n');
}

/**
 * 汎用 CSV パーサー（ダブルクォート・改行・BOM対応）
 */
export function parseCsvRows(raw: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let inQuotes = false;
  const text = raw.replace(/^\uFEFF/, '');

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          cell += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        cell += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      row.push(cell.trim());
      cell = '';
    } else if (ch === '\r') {
      if (text[i + 1] === '\n') i++;
      row.push(cell.trim());
      if (row.some((c) => c !== '')) rows.push(row);
      row = [];
      cell = '';
    } else if (ch === '\n') {
      row.push(cell.trim());
      if (row.some((c) => c !== '')) rows.push(row);
      row = [];
      cell = '';
    } else {
      cell += ch;
    }
  }
  if (cell !== '' || row.length > 0) {
    row.push(cell.trim());
    if (row.some((c) => c !== '')) rows.push(row);
  }
  return rows;
}

const NODE_KIND_ALIASES: Record<string, Exclude<FlowNodeKind, 'lane'>> = {
  start: 'start',
  開始: 'start',
  スタート: 'start',
  scene: 'scene',
  シーン: 'scene',
  イベント: 'scene',
  branch: 'branch',
  分岐: 'branch',
  選択肢: 'branch',
  condition: 'condition',
  判定: 'condition',
  条件: 'condition',
  portal: 'portal',
  遷移: 'portal',
  ジャンプ: 'portal',
  ending: 'ending',
  結末: 'ending',
  エンディング: 'ending',
  end: 'ending',
  note: 'note',
  メモ: 'note',
};

export interface ParsedBatchFlowResult {
  nodes: AppFlowNode[];
  edges: AppFlowEdge[];
}

function splitLaneAndTitle(token: string): { lane?: string; title: string } {
  const cleaned = token.trim().replace(/^["']|["']$/g, '');
  const dotIdx = cleaned.indexOf('.');
  if (dotIdx > 0 && dotIdx < cleaned.length - 1) {
    return {
      lane: cleaned.slice(0, dotIdx).trim(),
      title: cleaned.slice(dotIdx + 1).trim(),
    };
  }
  return { title: cleaned };
}

/**
 * D2風テキスト一括入力パーサー（フローチャート向け）
 * 例:
 *   第1話.王都到着 (種別: 開始, 場所: 中央広場, 時間: Turn 1)
 *   第1話.王都到着 -> 第1話.訪問先を選択: 演説後
 *   第1話.訪問先を選択 -> 第2話.大聖堂へ: 選択肢A [thick]
 *   第1話.訪問先を選択 -> 第2話.北城門へ: 選択肢B [dashed]
 */
export function parseQuickFlowText(
  rawText: string,
  createLanes = true
): ParsedBatchFlowResult {
  interface DraftNode {
    id: string;
    title: string;
    lane?: string;
    kind: Exclude<FlowNodeKind, 'lane'>;
    location: string;
    timeLabel: string;
    seasonOrPhase: string;
    routeTag: string;
    summary: string;
  }

  const stamp = `${Date.now()}_${Math.random().toString(36).slice(2, 5)}`;
  const nodeMap = new Map<string, DraftNode>();
  const edges: AppFlowEdge[] = [];
  let seq = 1;

  const ensureNode = (ref: { lane?: string; title: string }): DraftNode | null => {
    const key = ref.title.trim();
    if (!key) return null;
    let item = nodeMap.get(key);
    if (!item) {
      let guessedKind: Exclude<FlowNodeKind, 'lane'> = 'scene';
      if (/^(開始|スタート|start)/i.test(key)) guessedKind = 'start';
      else if (/(END|エンディング|結末)$/i.test(key)) guessedKind = 'ending';
      else if (/(分岐|選択)/.test(key)) guessedKind = 'branch';
      else if (/(判定|チェック)/.test(key)) guessedKind = 'condition';

      item = {
        id: `qnode_${stamp}_${seq++}`,
        title: key,
        lane: ref.lane,
        kind: guessedKind,
        location: '',
        timeLabel: '',
        seasonOrPhase: ref.lane ?? '',
        routeTag: '',
        summary: '',
      };
      nodeMap.set(key, item);
    } else if (ref.lane && !item.lane) {
      item.lane = ref.lane;
      if (!item.seasonOrPhase) item.seasonOrPhase = ref.lane;
    }
    return item;
  };

  const lines = rawText.split(/\r?\n/);
  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#') || line.startsWith('//')) continue;

    const edgeMatch = line.match(
      /^(.+?)\s*(<-->|<->|==>|\.-+>|-\.->|-->|->|<-|---)\s*([^:[\n]+)(?::\s*([^[\n]*))?(?:\[([^\]]+)\])?$/
    );
    if (edgeMatch) {
      const [, lhs, op, rhs, labelRaw, metaRaw] = edgeMatch;
      const srcRef = splitLaneAndTitle(lhs);
      const tgtRef = splitLaneAndTitle(rhs);
      const srcNode = ensureNode(srcRef);
      const tgtNode = ensureNode(tgtRef);
      if (!srcNode || !tgtNode || srcNode.id === tgtNode.id) continue;

      let sourceId = srcNode.id;
      let targetId = tgtNode.id;
      let arrowType: EdgeArrowType = 'arrow';
      let lineStyle: EdgeLineStyle = 'solid';
      let color: AccentColor | undefined;

      if (op === '<-') {
        sourceId = tgtNode.id;
        targetId = srcNode.id;
      } else if (op === '<->' || op === '<-->') {
        arrowType = 'both';
      } else if (op === '---') {
        arrowType = 'none';
      }
      if (op === '==>') lineStyle = 'thick';
      if (op.includes('.')) lineStyle = 'dashed';

      if (metaRaw) {
        const tokens = metaRaw.split(/[,、\s]+/).map((t) => t.trim().toLowerCase());
        for (const t of tokens) {
          if (t === 'dashed' || t === '破線') lineStyle = 'dashed';
          else if (t === 'thick' || t === 'bold' || t === '太線') lineStyle = 'thick';
          else if (t === 'both' || t === '双方向') arrowType = 'both';
          else if (t === 'none' || t === '線のみ') arrowType = 'none';
          else if (Object.hasOwn(ACCENT_COLORS, t)) color = t as AccentColor;
        }
      }

      edges.push({
        id: `qedge_${stamp}_${edges.length + 1}`,
        source: sourceId,
        target: targetId,
        type: 'interactive',
        label: (labelRaw ?? '').trim(),
        animated: lineStyle === 'thick',
        data: {
          lineStyle,
          arrowType,
          dashed: lineStyle === 'dashed',
          ...(color ? { color } : {}),
        },
      });
      continue;
    }

    const nodeMatch = line.match(/^([^:(]+?)(?:\s*\(([^)]+)\))?$/);
    if (nodeMatch) {
      const ref = splitLaneAndTitle(nodeMatch[1]);
      const item = ensureNode(ref);
      if (!item) continue;
      if (nodeMatch[2]) {
        const attrs = nodeMatch[2].split(/[,、]/).map((s) => s.trim());
        for (const attr of attrs) {
          const [k, ...rest] = attr.split(/[:：]/);
          const v = rest.join(':').trim();
          if (!v) {
            const alias = NODE_KIND_ALIASES[k.toLowerCase()];
            if (alias) item.kind = alias;
            continue;
          }
          if (/種別|kind/i.test(k)) {
            item.kind = NODE_KIND_ALIASES[v.toLowerCase()] ?? item.kind;
          } else if (/場所|舞台|loc/i.test(k)) {
            item.location = v;
          } else if (/時間|ターン|time/i.test(k)) {
            item.timeLabel = v;
          } else if (/季節|話数|章|phase/i.test(k)) {
            item.seasonOrPhase = v;
          } else if (/ルート|タグ|route/i.test(k)) {
            item.routeTag = v;
          } else if (/概要|メモ|内容|summary/i.test(k)) {
            item.summary = v;
          }
        }
      }
    }
  }

  const draftList = Array.from(nodeMap.values());
  const cardNodes: AppFlowNode[] = draftList.map((d, idx) => ({
    id: d.id,
    type: 'flowCard',
    position: { x: 100 + (idx % 3) * 340, y: 100 + Math.floor(idx / 3) * 220 },
    data: {
      kind: d.kind,
      title: d.title,
      summary: d.summary,
      location: d.location,
      timeLabel: d.timeLabel,
      seasonOrPhase: d.seasonOrPhase,
      routeTag: d.routeTag,
      color: NODE_KIND_META[d.kind].defaultColor,
      customValues: {},
    },
  }));

  const laneNodes: AppFlowNode[] = [];
  if (createLanes) {
    const laneGroups = new Map<string, string[]>();
    for (const d of draftList) {
      if (!d.lane) continue;
      const list = laneGroups.get(d.lane) ?? [];
      list.push(d.id);
      laneGroups.set(d.lane, list);
    }
    const palette: AccentColor[] = ['indigo', 'sky', 'emerald', 'amber', 'violet', 'teal'];
    let lIdx = 0;
    for (const [laneTitle, memberIds] of laneGroups) {
      laneNodes.push({
        id: `qlane_${stamp}_${lIdx + 1}`,
        type: 'laneNode',
        zIndex: -10,
        position: { x: 60, y: 60 + lIdx * 280 },
        style: { width: 760, height: 260 },
        data: {
          kind: 'lane',
          title: laneTitle,
          summary: '',
          location: '',
          timeLabel: '',
          seasonOrPhase: laneTitle,
          routeTag: '',
          color: palette[lIdx % palette.length],
          laneWidth: 760,
          laneHeight: 260,
          laneLinkedNodeIds: memberIds,
          laneAutoFit: true,
          customValues: {},
        },
      });
      lIdx++;
    }
  }

  return {
    nodes: [...laneNodes, ...cardNodes],
    edges,
  };
}

/**
 * CSV インポートパーサー（シーン台帳表 / 分岐エッジ表をヘッダーから自動判別）
 */
export function parseFlowCsvImport(
  rawCsv: string,
  project?: FlowProject
): ParsedBatchFlowResult {
  const rows = parseCsvRows(rawCsv);
  if (rows.length < 2) return { nodes: [], edges: [] };

  const stamp = `${Date.now()}_${Math.random().toString(36).slice(2, 5)}`;
  const headers = rows[0].map((h) => h.toLowerCase().trim());
  const idx = (...names: string[]) => {
    for (const name of names) {
      const i = headers.indexOf(name.toLowerCase());
      if (i !== -1) return i;
    }
    return -1;
  };

  const srcIdx = idx('source', '起点', '分岐元', 'from', 'fromnode');
  const tgtIdx = idx('target', '遷移先', '分岐先', '相手', 'to', 'tonode');

  if (srcIdx !== -1 && tgtIdx !== -1) {
    // 分岐エッジ表CSV
    const labelIdx = idx('label', 'ラベル', '選択肢', '条件');
    const styleIdx = idx('linestyle', '線種', 'style');
    const arrowIdx = idx('arrowtype', '向き', 'arrow');

    const nodeByTitle = new Map<string, AppFlowNode>();
    const edges: AppFlowEdge[] = [];

    const ensureTitleNode = (title: string): AppFlowNode => {
      let n = nodeByTitle.get(title);
      if (!n) {
        const i = nodeByTitle.size;
        n = {
          id: `csvnode_${stamp}_${i + 1}`,
          type: 'flowCard',
          position: { x: 100 + (i % 3) * 340, y: 100 + Math.floor(i / 3) * 210 },
          data: {
            kind: i === 0 ? 'start' : 'scene',
            title,
            summary: '',
            location: '',
            timeLabel: '',
            seasonOrPhase: '',
            routeTag: '',
            color: i === 0 ? 'emerald' : 'indigo',
            customValues: {},
          },
        };
        nodeByTitle.set(title, n);
      }
      return n;
    };

    for (let r = 1; r < rows.length; r++) {
      const row = rows[r];
      const s = row[srcIdx]?.trim();
      const t = row[tgtIdx]?.trim();
      if (!s || !t) continue;
      const srcNode = ensureTitleNode(s);
      const tgtNode = ensureTitleNode(t);
      if (srcNode.id === tgtNode.id) continue;

      const stRaw = (styleIdx >= 0 ? row[styleIdx] : '')?.trim().toLowerCase();
      const lineStyle: EdgeLineStyle =
        stRaw === 'dashed' || stRaw === '破線'
          ? 'dashed'
          : stRaw === 'thick' || stRaw === '太線'
          ? 'thick'
          : 'solid';
      const arRaw = (arrowIdx >= 0 ? row[arrowIdx] : '')?.trim().toLowerCase();
      const arrowType: EdgeArrowType =
        arRaw === 'both' || arRaw === '双方向'
          ? 'both'
          : arRaw === 'none' || arRaw === 'なし'
          ? 'none'
          : 'arrow';

      edges.push({
        id: `csvedge_${stamp}_${r}`,
        source: srcNode.id,
        target: tgtNode.id,
        type: 'interactive',
        label: labelIdx >= 0 ? row[labelIdx] ?? '' : '',
        data: { lineStyle, arrowType, dashed: lineStyle === 'dashed' },
      });
    }

    return {
      nodes: Array.from(nodeByTitle.values()),
      edges,
    };
  }

  // シーン台帳表CSV
  const titleIdx = idx('title', 'タイトル', 'シーン名', 'name', '名前');
  const kindIdx = idx('kind', '種別', 'type');
  const locIdx = idx('location', '場所', '舞台');
  const timeIdx = idx('timelabel', 'time', '時間', 'ターン');
  const phaseIdx = idx('seasonorphase', 'phase', '季節', '話数', '章');
  const routeIdx = idx('routetag', 'route', 'ルート', 'ルート区分');
  const saveNumIdx = idx('savenumber', 'セーブ番号');
  const saveTimIdx = idx('savetiming', 'セーブタイミング');
  const loadNumIdx = idx('loadnumber', 'ロード番号');
  const loadTimIdx = idx('loadtiming', 'ロードタイミング');
  const sumIdx = idx('summary', '概要', '内容', 'メモ');

  const customFieldColumns: { colIndex: number; fieldId: string; type: string }[] = [];
  if (project) {
    for (const cf of project.customFields) {
      const ci = headers.indexOf(cf.name.toLowerCase().trim());
      if (ci !== -1) {
        customFieldColumns.push({ colIndex: ci, fieldId: cf.id, type: cf.type });
      }
    }
  }

  const nodes: AppFlowNode[] = [];
  for (let r = 1; r < rows.length; r++) {
    const row = rows[r];
    const title = (titleIdx >= 0 ? row[titleIdx] : row[0])?.trim();
    if (!title) continue;
    const kindRaw = (kindIdx >= 0 ? row[kindIdx] : '')?.trim().toLowerCase();
    const kind = NODE_KIND_ALIASES[kindRaw] ?? 'scene';

    const customValues: Record<string, string | number | boolean> = {};
    for (const cfc of customFieldColumns) {
      const val = row[cfc.colIndex]?.trim();
      if (!val) continue;
      if (cfc.type === 'boolean') {
        customValues[cfc.fieldId] = val.toLowerCase() === 'on' || val.toLowerCase() === 'true' || val === '1';
      } else if (cfc.type === 'number') {
        const num = Number(val);
        if (Number.isFinite(num)) customValues[cfc.fieldId] = num;
      } else {
        customValues[cfc.fieldId] = val;
      }
    }

    const i = nodes.length;
    nodes.push({
      id: `csvnode_${stamp}_${i + 1}`,
      type: 'flowCard',
      position: { x: 100 + (i % 3) * 340, y: 100 + Math.floor(i / 3) * 220 },
      data: {
        kind,
        title,
        summary: sumIdx >= 0 ? row[sumIdx] ?? '' : '',
        location: locIdx >= 0 ? row[locIdx] ?? '' : '',
        timeLabel: timeIdx >= 0 ? row[timeIdx] ?? '' : '',
        seasonOrPhase: phaseIdx >= 0 ? row[phaseIdx] ?? '' : '',
        routeTag: routeIdx >= 0 ? row[routeIdx] ?? '' : '',
        ...(saveNumIdx >= 0 && row[saveNumIdx] ? { saveNumber: row[saveNumIdx] } : {}),
        ...(saveTimIdx >= 0 && row[saveTimIdx] ? { saveTiming: row[saveTimIdx] } : {}),
        ...(loadNumIdx >= 0 && row[loadNumIdx] ? { loadNumber: row[loadNumIdx] } : {}),
        ...(loadTimIdx >= 0 && row[loadTimIdx] ? { loadTiming: row[loadTimIdx] } : {}),
        color: NODE_KIND_META[kind].defaultColor,
        customValues,
      },
    });
  }

  return { nodes, edges: [] };
}
