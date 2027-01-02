import { applySpoilers } from './spoiler';
import { toPng, toSvg } from 'html-to-image';
import { getNodesBounds, getViewportForBounds } from '@xyflow/react';
import type {
  AppDefaults,
  AppFlowEdge,
  AppFlowNode,
  FlowBoard,
  FlowProject,
} from '../types/flowchart';
import { ACCENT_COLORS, ENTITY_KIND_META, NODE_KIND_META, normalizeHex } from './colors';
import { formatLoadInfo, formatSaveInfo } from './saveInfo';
import {
  collectUsedFlowLegendEntries,
  type FlowLegendEntry,
} from '../components/canvas/FlowLegend';
import {
  createExportJsonString,
  embedProjectInPngDataUrl,
  embedProjectInSvgString,
  parseImportedProjectJson,
} from './imageEmbed';

export { createExportJsonString, parseImportedProjectJson };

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
  const entityMap = new Map((project.entities ?? []).map((e) => [e.id, e]));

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

    const linkedEntities = (n.data.entityIds ?? [])
      .map((eid) => entityMap.get(eid))
      .filter((e): e is NonNullable<typeof e> => Boolean(e));
    if (linkedEntities.length > 0) {
      lines.push(
        `- **登場要素（名簿）**: ${linkedEntities
          .map((e) => `${e.avatarEmoji ? `${e.avatarEmoji}` : ''}${e.name}`)
          .join('、')}`
      );
    }

    const saveNumber = n.data.saveNumber?.trim();
    const saveTiming = n.data.saveTiming?.trim();
    if (saveNumber) lines.push(`- **セーブ番号**: ${saveNumber.replace(/\r\n?|\n/g, ' ')}`);
    if (saveTiming) lines.push(`- **セーブタイミング**: ${saveTiming.replace(/\r\n?|\n/g, ' ')}`);

    const loadNumber = n.data.loadNumber?.trim();
    const loadTiming = n.data.loadTiming?.trim();
    if (loadNumber) lines.push(`- **ロード番号**: ${loadNumber.replace(/\r\n?|\n/g, ' ')}`);
    if (loadTiming) lines.push(`- **ロードタイミング**: ${loadTiming.replace(/\r\n?|\n/g, ' ')}`);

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

    const outEdges = board.edges.filter((e) => e.source === n.id);
    for (const oe of outEdges) {
      const targetTitle = nodeTitleMap.get(oe.target) ?? oe.target;
      const cond = oe.label ? `[${singleLine(String(oe.label))}] ` : '';
      lines.push(`- → 遷移: ${cond}**${singleLine(targetTitle)}**`);
    }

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

export function generateEntityRosterMarkdown(project: FlowProject): string {
  const entities = project.entities ?? [];
  if (entities.length === 0) return '';
  const lines: string[] = [];
  lines.push('## 登場キャラクター・要素名簿');
  lines.push('');

  for (const ent of entities) {
    const kindLabel = ENTITY_KIND_META[ent.kind]?.shortLabel ?? ent.kind;
    const rubyPart = ent.ruby ? `（${ent.ruby}）` : '';
    lines.push(
      `### ${ent.avatarEmoji ? `${ent.avatarEmoji} ` : ''}${ent.name}${rubyPart} [${kindLabel}]`
    );
    const attrs: string[] = [];
    if (ent.affiliation) attrs.push(`**所属**: ${ent.affiliation}`);
    if (ent.role) attrs.push(`**役割**: ${ent.role}`);
    if (attrs.length > 0) lines.push(`- ${attrs.join(' ｜ ')}`);
    if (ent.tagline) lines.push(`- **特徴**: ${ent.tagline}`);
    if (ent.tags.length > 0) lines.push(`- **タグ**: ${ent.tags.map((t) => `#${t}`).join(' ')}`);
    if (ent.bio) lines.push(`- **詳細**: ${ent.bio.replace(/\r?\n/g, ' ')}`);
    lines.push('');
  }
  return lines.join('\n');
}

export function generateProjectMarkdown(
  project: FlowProject,
  scope: 'active' | 'all',
  includeMermaid = true,
  spoilerSafe = false,
  includeRoster = true
): string {
  const header: string[] = [`# ${project.name}`, ''];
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

  if (includeRoster && (project.entities?.length ?? 0) > 0) {
    sections.push(generateEntityRosterMarkdown(project));
  }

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

function drawFlowLegendOnCanvas(
  ctx: CanvasRenderingContext2D,
  entries: FlowLegendEntry[],
  canvasWidth: number,
  canvasHeight: number,
  pixelRatio: number,
  isLight: boolean
) {
  if (entries.length === 0) return;
  const s = pixelRatio;
  const padX = 14 * s;
  const padY = 10 * s;
  const rowH = 20 * s;
  const headerH = 22 * s;
  const boxW = 196 * s;
  const boxH = headerH + entries.length * rowH + padY * 2;
  const margin = 20 * s;
  const x = canvasWidth - boxW - margin;
  const y = canvasHeight - boxH - margin;

  ctx.save();
  ctx.fillStyle = isLight ? 'rgba(255,255,255,0.94)' : 'rgba(15,23,42,0.92)';
  ctx.strokeStyle = isLight ? '#cbd5e1' : '#334155';
  ctx.lineWidth = 1.2 * s;
  ctx.beginPath();
  ctx.roundRect(x, y, boxW, boxH, 10 * s);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = isLight ? '#334155' : '#e2e8f0';
  ctx.font = `bold ${11 * s}px sans-serif`;
  ctx.textBaseline = 'middle';
  ctx.fillText('凡例', x + padX, y + padY + headerH / 2 - 2 * s);

  ctx.strokeStyle = isLight ? '#e2e8f0' : '#1e293b';
  ctx.beginPath();
  ctx.moveTo(x + padX, y + padY + headerH);
  ctx.lineTo(x + boxW - padX, y + padY + headerH);
  ctx.stroke();

  entries.forEach((entry, idx) => {
    const ry = y + padY + headerH + idx * rowH + rowH / 2 + 2 * s;
    const lx1 = x + padX;
    const lx2 = x + padX + 24 * s;

    ctx.save();
    if (entry.entryType === 'node' || entry.entryType === 'badge') {
      ctx.fillStyle =
        entry.entryType === 'badge' ? entry.colorHex : `${entry.colorHex}33`;
      ctx.strokeStyle = entry.colorHex;
      ctx.lineWidth = 1.8 * s;
      ctx.beginPath();
      ctx.roundRect(lx1, ry - 6 * s, 22 * s, 12 * s, 3 * s);
      ctx.fill();
      if (entry.entryType === 'node') ctx.stroke();
    } else {
      ctx.strokeStyle = entry.colorHex;
      ctx.lineWidth = (entry.lineStyle === 'thick' ? 3.2 : 2.0) * s;
      ctx.setLineDash(entry.lineStyle === 'dashed' ? [4 * s, 2.5 * s] : []);
      ctx.beginPath();
      ctx.moveTo(lx1, ry);
      ctx.lineTo(lx2, ry);
      ctx.stroke();
    }
    ctx.restore();

    ctx.fillStyle = isLight ? '#1e293b' : '#f1f5f9';
    ctx.font = `500 ${11 * s}px sans-serif`;
    ctx.fillText(entry.label, lx2 + 10 * s, ry);
  });

  ctx.restore();
}

function buildFlowLegendSvgSnippet(
  entries: FlowLegendEntry[],
  imageWidth: number,
  imageHeight: number,
  isLight: boolean
): string {
  if (entries.length === 0) return '';
  const padX = 14;
  const padY = 10;
  const rowH = 20;
  const headerH = 22;
  const boxW = 196;
  const boxH = headerH + entries.length * rowH + padY * 2;
  const x = imageWidth - boxW - 20;
  const y = imageHeight - boxH - 20;
  const bg = isLight ? 'rgba(255,255,255,0.94)' : 'rgba(15,23,42,0.92)';
  const border = isLight ? '#cbd5e1' : '#334155';
  const titleColor = isLight ? '#334155' : '#e2e8f0';
  const textColor = isLight ? '#1e293b' : '#f1f5f9';
  const esc = (s: string) =>
    s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

  const rows = entries
    .map((entry, idx) => {
      const ry = y + padY + headerH + idx * rowH + rowH / 2 + 2;
      const lx1 = x + padX;
      const lx2 = x + padX + 24;
      let sym = '';
      if (entry.entryType === 'node') {
        sym = `<rect x="${lx1}" y="${ry - 6}" width="22" height="12" rx="3" fill="${entry.colorHex}33" stroke="${entry.colorHex}" stroke-width="1.8" />`;
      } else if (entry.entryType === 'badge') {
        sym = `<rect x="${lx1}" y="${ry - 6}" width="22" height="12" rx="3" fill="${entry.colorHex}" />`;
      } else {
        const sw = entry.lineStyle === 'thick' ? 3.2 : 2.0;
        const dash = entry.lineStyle === 'dashed' ? ' stroke-dasharray="4 2.5"' : '';
        sym = `<line x1="${lx1}" y1="${ry}" x2="${lx2}" y2="${ry}" stroke="${entry.colorHex}" stroke-width="${sw}"${dash} />`;
      }
      return `${sym}<text x="${lx2 + 10}" y="${ry + 4}" font-size="11" font-family="sans-serif" fill="${textColor}">${esc(entry.label)}</text>`;
    })
    .join('');

  return `<g>
    <rect x="${x}" y="${y}" width="${boxW}" height="${boxH}" rx="10" fill="${bg}" stroke="${border}" stroke-width="1.2" />
    <text x="${x + padX}" y="${y + padY + 13}" font-size="11" font-weight="bold" font-family="sans-serif" fill="${titleColor}">凡例</text>
    ${rows}
  </g>`;
}

export async function exportBoardAsImage(
  canvasWrapperEl: HTMLElement,
  nodes: AppFlowNode[],
  filenameBase: string,
  format: 'png' | 'svg',
  backgroundColor = '#020617',
  optionsExtra?: {
    edges?: AppFlowEdge[];
    defaults?: Pick<AppDefaults, 'edgeLineStyle'>;
    includeLegend?: boolean;
    isLight?: boolean;
    embedProject?: FlowProject;
  }
): Promise<void> {
  const viewportEl = canvasWrapperEl.querySelector(
    '.react-flow__viewport'
  ) as HTMLElement | null;
  if (!viewportEl || nodes.length === 0) {
    throw new Error('書き出し対象のノードが存在しません。');
  }

  const { width: imageWidth, height: imageHeight, viewport } = getImageLayout(nodes);
  const pixelRatio = format === 'png' ? 2 : 1;
  const options = {
    backgroundColor,
    width: imageWidth,
    height: imageHeight,
    pixelRatio,
    style: {
      width: `${imageWidth}px`,
      height: `${imageHeight}px`,
      transform: `translate(${viewport.x}px, ${viewport.y}px) scale(${viewport.zoom})`,
    },
  };

  let dataUrl =
    format === 'png'
      ? await toPng(viewportEl, options)
      : await toSvg(viewportEl, options);

  const legendEntries =
    optionsExtra?.includeLegend !== false && optionsExtra?.edges
      ? collectUsedFlowLegendEntries(nodes, optionsExtra.edges, optionsExtra.defaults)
      : [];

  if (legendEntries.length > 0) {
    const isLight = Boolean(optionsExtra?.isLight);
    if (format === 'png') {
      dataUrl = await new Promise<string>((resolve) => {
        const img = new Image();
        img.onload = () => {
          const canvas = document.createElement('canvas');
          canvas.width = img.width;
          canvas.height = img.height;
          const ctx = canvas.getContext('2d');
          if (!ctx) {
            resolve(dataUrl);
            return;
          }
          ctx.drawImage(img, 0, 0);
          drawFlowLegendOnCanvas(
            ctx,
            legendEntries,
            canvas.width,
            canvas.height,
            pixelRatio,
            isLight
          );
          resolve(canvas.toDataURL('image/png'));
        };
        img.onerror = () => resolve(dataUrl);
        img.src = dataUrl;
      });
    } else if (format === 'svg' && dataUrl.startsWith('data:image/svg+xml')) {
      try {
        const commaIdx = dataUrl.indexOf(',');
        const header = dataUrl.slice(0, commaIdx + 1);
        const body = decodeURIComponent(dataUrl.slice(commaIdx + 1));
        const snippet = buildFlowLegendSvgSnippet(
          legendEntries,
          imageWidth,
          imageHeight,
          isLight
        );
        const updated = body.replace(/<\/svg>\s*$/i, `${snippet}</svg>`);
        dataUrl = header + encodeURIComponent(updated);
      } catch {
        // ignore
      }
    }
  }

  if (optionsExtra?.embedProject) {
    if (format === 'png') {
      dataUrl = embedProjectInPngDataUrl(dataUrl, optionsExtra.embedProject);
    } else if (format === 'svg' && dataUrl.startsWith('data:image/svg+xml')) {
      try {
        const commaIdx = dataUrl.indexOf(',');
        const header = dataUrl.slice(0, commaIdx + 1);
        const body = decodeURIComponent(dataUrl.slice(commaIdx + 1));
        const updated = embedProjectInSvgString(body, optionsExtra.embedProject);
        dataUrl = header + encodeURIComponent(updated);
      } catch {
        // ignore
      }
    }
  }

  const a = document.createElement('a');
  a.href = dataUrl;
  a.download = `${filenameBase}.${format}`;
  a.click();
}
