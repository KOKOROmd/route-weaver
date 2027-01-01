import { applySpoilers } from './spoiler';
import { toPng, toSvg } from 'html-to-image';
import { getNodesBounds, getViewportForBounds } from '@xyflow/react';
import type {
  AppFlowEdge,
  AppFlowNode,
  FlowBoard,
  FlowProject,
} from '../types/flowchart';
import { ACCENT_COLORS, NODE_KIND_META, normalizeHex } from './colors';
import { formatLoadInfo, formatSaveInfo } from './saveInfo';

function singleLine(text: string): string {
  return text.replace(/\r\n?|\n/g, ' ');
}

function sanitizeMermaidLabel(text: string): string {
  return text
    .replace(/"/g, '”')
    .replace(/\r\n?|\n/g, '<br/>')
    .trim();
}

function formatMermaidNode(safeId: string, node: AppFlowNode, label: string): string {
  const shape = node.data.shape;
  if (shape === 'rect') return `${safeId}["${label}"]`;
  if (shape === 'rounded') return `${safeId}("${label}")`;
  if (shape === 'stadium') return `${safeId}(["${label}"])`;
  if (shape === 'subroutine') return `${safeId}[["${label}"]]`;
  if (shape === 'hexagon') return `${safeId}{{"${label}"}}`;

  if (node.data.kind === 'branch' || node.data.kind === 'condition') {
    return `${safeId}{"${label}"}`;
  }
  if (node.data.kind === 'start' || node.data.kind === 'ending') {
    return `${safeId}(["${label}"])`;
  }
  if (node.data.kind === 'portal') {
    return `${safeId}[["${label}"]]`;
  }
  return `${safeId}["${label}"]`;
}

function formatMermaidEdgeArrow(edge: AppFlowEdge): string {
  const lineStyle = edge.data?.lineStyle ?? (edge.data?.dashed ? 'dashed' : 'solid');
  const arrowType = edge.data?.arrowType ?? 'arrow';
  if (lineStyle === 'dashed') {
    if (arrowType === 'both') return '<-.->';
    if (arrowType === 'none') return '-.-';
    return '-.->';
  }
  if (lineStyle === 'thick') {
    if (arrowType === 'both') return '<==>';
    if (arrowType === 'none') return '===';
    return '==>';
  }
  if (arrowType === 'both') return '<-->';
  if (arrowType === 'none') return '---';
  return '-->';
}

export function generateBoardMarkdown(
  project: FlowProject,
  board: FlowBoard,
  includeMermaid = true,
  spoilerSafe = false
): string {
  const lines: string[] = [];
  if (spoilerSafe) {
    board = applySpoilers(board);
    project = { ...project, boards: project.boards.map(applySpoilers) };
  }
  lines.push(`## ${singleLine(board.name)}`);
  lines.push('');

  const metaItems: string[] = [];
  if (board.category) metaItems.push(`- **分類**: ${board.category}`);
  if (board.episodeOrScope) metaItems.push(`- **対象範囲**: ${board.episodeOrScope}`);
  if (board.defaultLocation)
    metaItems.push(`- **${project.locationAxisLabel}**: ${board.defaultLocation}`);
  if (board.defaultTimeRange)
    metaItems.push(`- **${project.timeAxisLabel}範囲**: ${board.defaultTimeRange}`);
  if (board.description) metaItems.push(`- **概要**: ${board.description}`);

  if (metaItems.length > 0) {
    lines.push(...metaItems);
    lines.push('');
  }

  const cardNodes = [...board.nodes]
    .filter((n) => n.data.kind !== 'lane')
    .sort((a, b) =>
      Math.abs(a.position.y - b.position.y) > 60
        ? a.position.y - b.position.y
        : a.position.x - b.position.x
    );

  // Mermaid フローチャートブロック生成
  if (includeMermaid && cardNodes.length > 0) {
    lines.push('### フロー図 (Mermaid)');
    lines.push('');
    lines.push('```mermaid');
    lines.push('flowchart TD');

    const safeIdMap = new Map<string, string>();
    const nodeDefMap = new Map<string, string>();
    const styleLines: string[] = [];

    cardNodes.forEach((n, idx) => {
      const safeId = `N${idx + 1}`;
      safeIdMap.set(n.id, safeId);

      const info = formatSaveInfo(n.data);
      const loadInfo = formatLoadInfo(n.data);
      const subInfo = [
        n.data.location,
        n.data.timeLabel,
        info ? `セーブ: ${info}` : '',
        loadInfo ? `ロード: ${loadInfo}` : '',
      ]
        .filter(Boolean)
        .join(' / ');
      const fullLabel = subInfo
        ? `${sanitizeMermaidLabel(n.data.title)} (${sanitizeMermaidLabel(subInfo)})`
        : sanitizeMermaidLabel(n.data.title);

      nodeDefMap.set(n.id, formatMermaidNode(safeId, n, fullLabel));

      // カスタム色・枠線スタイルを Mermaid style 記法で出力
      const styleParts: string[] = [];
      const fill = normalizeHex(n.data.customColors?.fill);
      const stroke = normalizeHex(n.data.customColors?.stroke);
      const textColor = normalizeHex(n.data.customColors?.textColor);
      if (fill) styleParts.push(`fill:${fill}`);
      if (stroke) styleParts.push(`stroke:${stroke}`);
      if (textColor) styleParts.push(`color:${textColor}`);
      if (n.data.borderStyle === 'thick') styleParts.push('stroke-width:3px');
      if (n.data.borderStyle === 'dashed') styleParts.push('stroke-dasharray:5 5');
      if (styleParts.length > 0) {
        styleLines.push(`  style ${safeId} ${styleParts.join(',')}`);
      }
    });

    // レーンにリンクされたノードは subgraph で囲む
    const lanes = board.nodes.filter(
      (n) => n.data.kind === 'lane' && (n.data.laneLinkedNodeIds?.length ?? 0) > 0
    );
    const placedInSubgraph = new Set<string>();

    lanes.forEach((lane, lIdx) => {
      const memberIds = (lane.data.laneLinkedNodeIds ?? []).filter(
        (nid) => nodeDefMap.has(nid) && !placedInSubgraph.has(nid)
      );
      if (memberIds.length === 0) return;
      const sgId = `SG${lIdx + 1}`;
      lines.push(`  subgraph ${sgId}["${sanitizeMermaidLabel(lane.data.title || `枠 ${lIdx + 1}`)}"]`);
      for (const nid of memberIds) {
        placedInSubgraph.add(nid);
        lines.push(`    ${nodeDefMap.get(nid)}`);
      }
      lines.push('  end');
    });

    for (const n of cardNodes) {
      if (!placedInSubgraph.has(n.id)) {
        lines.push(`  ${nodeDefMap.get(n.id)}`);
      }
    }

    const linkStyleLines: string[] = [];
    let emittedEdgeIndex = 0;

    for (const e of board.edges) {
      const src = safeIdMap.get(e.source);
      const tgt = safeIdMap.get(e.target);
      if (!src || !tgt) continue;
      const arrow = formatMermaidEdgeArrow(e);
      const lbl = e.label ? sanitizeMermaidLabel(String(e.label)) : '';
      if (lbl) {
        lines.push(`  ${src} ${arrow}|"${lbl}"| ${tgt}`);
      } else {
        lines.push(`  ${src} ${arrow} ${tgt}`);
      }

      const edgeColor =
        normalizeHex(e.data?.customColor) ??
        (e.data?.color ? ACCENT_COLORS[e.data.color]?.hex : undefined);
      if (edgeColor) {
        linkStyleLines.push(`  linkStyle ${emittedEdgeIndex} stroke:${edgeColor}`);
      }
      emittedEdgeIndex++;
    }

    if (styleLines.length > 0) {
      lines.push(...styleLines);
    }
    if (linkStyleLines.length > 0) {
      lines.push(...linkStyleLines);
    }

    lines.push('```');
    lines.push('');
  }

  // シーン・ノード詳細リスト
  lines.push('### シーン・ノード詳細');
  lines.push('');

  const nodeTitleMap = new Map(board.nodes.map((n) => [n.id, n.data.title]));

  cardNodes.forEach((n, idx) => {
    const kindLabel = NODE_KIND_META[n.data.kind]?.label ?? n.data.kind;
    const tagPart = n.data.routeTag ? ` [${n.data.routeTag}]` : '';
    lines.push(`#### ${idx + 1}. ${singleLine(n.data.title)}${tagPart}（${kindLabel}）`);

    const attrs: string[] = [];
    if (n.data.location)
      attrs.push(`**${project.locationAxisLabel}**: ${n.data.location}`);
    if (n.data.timeLabel)
      attrs.push(`**${project.timeAxisLabel}**: ${n.data.timeLabel}`);
    if (n.data.seasonOrPhase)
      attrs.push(`**${project.phaseAxisLabel}**: ${n.data.seasonOrPhase}`);

    if (attrs.length > 0) {
      lines.push(`- ${attrs.join(' ｜ ')}`);
    }

    const saveNumber = n.data.saveNumber?.trim();
    const saveTiming = n.data.saveTiming?.trim();
    if (saveNumber) lines.push(`- **セーブ番号**: ${saveNumber.replace(/\r\n?|\n/g, ' ')}`);
    if (saveTiming) lines.push(`- **セーブタイミング**: ${saveTiming.replace(/\r\n?|\n/g, ' ')}`);

    const loadNumber = n.data.loadNumber?.trim();
    const loadTiming = n.data.loadTiming?.trim();
    if (loadNumber) lines.push(`- **ロード番号**: ${loadNumber.replace(/\r\n?|\n/g, ' ')}`);
    if (loadTiming) lines.push(`- **ロードタイミング**: ${loadTiming.replace(/\r\n?|\n/g, ' ')}`);

    // カスタム項目
    for (const cf of project.customFields) {
      const val = n.data.customValues?.[cf.id];
      if (val !== undefined && val !== '' && val !== false) {
        const display = typeof val === 'boolean' ? 'ON' : String(val);
        lines.push(`- **${cf.name}**: ${display}`);
      }
    }

    if (n.data.summary) {
      lines.push(`- **内容**: ${n.data.summary.replace(/\r?\n/g, ' ')}`);
    }

    // 接続先
    const outEdges = board.edges.filter((e) => e.source === n.id);
    for (const oe of outEdges) {
      const targetTitle = nodeTitleMap.get(oe.target) ?? oe.target;
      const cond = oe.label ? `[${singleLine(String(oe.label))}] ` : '';
      lines.push(`- → 遷移: ${cond}**${singleLine(targetTitle)}**`);
    }

    // 別ボードへのジャンプ接続
    if (n.data.linkedBoardId) {
      const linkedB = project.boards.find((b) => b.id === n.data.linkedBoardId);
      if (linkedB) {
        const linkedN = n.data.linkedNodeId
          ? linkedB.nodes.find((tn) => tn.id === n.data.linkedNodeId)
          : undefined;
        lines.push(
          `- ↪ **別ルート接続**: ${singleLine(linkedB.name)}${
            linkedN ? ` / ${singleLine(linkedN.data.title)}` : ''
          }`
        );
      }
    }

    lines.push('');
  });

  return lines.join('\n');
}

export function generateProjectMarkdown(
  project: FlowProject,
  scope: 'active' | 'all',
  includeMermaid = true,
  spoilerSafe = false
): string {
  const header: string[] = [
    `# ${project.name}`,
    '',
  ];
  if (project.subtitle) {
    header.push(`> ${project.subtitle}`, '');
  }

  const targetBoards =
    scope === 'active'
      ? project.boards.filter((b) => b.id === project.activeBoardId)
      : project.boards;

  const sections = targetBoards.map((b) =>
    generateBoardMarkdown(project, b, includeMermaid, spoilerSafe)
  );

  return [...header, ...sections.join('\n---\n\n').split('\n')].join('\n');
}

export function downloadTextFile(
  filename: string,
  content: string,
  mimeType = 'text/plain;charset=utf-8'
) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export function getImageLayout(nodes: AppFlowNode[]) {
  const bounds = getNodesBounds(nodes);
  const padding = 80;
  const imageWidth = Math.max(960, Math.min(4200, Math.round(bounds.width + padding * 2)));
  const imageHeight = Math.max(640, Math.min(4200, Math.round(bounds.height + padding * 2)));

  const viewport = getViewportForBounds(
    bounds,
    imageWidth,
    imageHeight,
    0.001,
    1.5,
    0.1
  );

  return { width: imageWidth, height: imageHeight, viewport, shrunk: viewport.zoom < 0.25 };
}

export async function exportBoardAsImage(
  canvasWrapperEl: HTMLElement,
  nodes: AppFlowNode[],
  filenameBase: string,
  format: 'png' | 'svg',
  backgroundColor = '#020617'
): Promise<void> {
  const viewportEl = canvasWrapperEl.querySelector(
    '.react-flow__viewport'
  ) as HTMLElement | null;
  if (!viewportEl || nodes.length === 0) {
    throw new Error('書き出し対象のノードが存在しません。');
  }

  const { width: imageWidth, height: imageHeight, viewport } = getImageLayout(nodes);
  const options = {
    backgroundColor,
    width: imageWidth,
    height: imageHeight,
    pixelRatio: format === 'png' ? 2 : 1,
    style: {
      width: `${imageWidth}px`,
      height: `${imageHeight}px`,
      transform: `translate(${viewport.x}px, ${viewport.y}px) scale(${viewport.zoom})`,
    },
  };

  const dataUrl =
    format === 'png'
      ? await toPng(viewportEl, options)
      : await toSvg(viewportEl, options);

  const a = document.createElement('a');
  a.href = dataUrl;
  a.download = `${filenameBase}.${format}`;
  a.click();
}
