import type { AppFlowNode } from '../types/flowchart';
import { getNodeDimensions } from './nodeDimensions';

const LANE_MIN_WIDTH = 260;
const LANE_MIN_HEIGHT = 160;
const LANE_PAD_X = 28;
const LANE_PAD_BOTTOM = 28;
const LANE_HEADER_HEIGHT_BASE = 64;
const LANE_HEADER_HEIGHT_WITH_SUBTITLE = 80;

function estimateTextWidth(text: string, fontSize: number): number {
  let width = 0;
  for (const ch of text) {
    const isNarrow = /[\u0000-\u007f\uff61-\uff9f]/.test(ch);
    width += isNarrow ? fontSize * 0.58 : fontSize;
  }
  return width;
}

/**
 * 枠の幅・タイトル・サブタイトル・バッジ数からヘッダー折り返しを考慮した
 * 必要な上端オフセット（ヘッダー高さ＋余白）を算出する。
 */
export function computeLaneHeaderOffset(
  lane: AppFlowNode,
  laneWidth: number,
  linkedCount: number
): number {
  const hasSubtitle = Boolean(lane.data.laneSubtitle?.trim());
  const baseOffset = hasSubtitle
    ? LANE_HEADER_HEIGHT_WITH_SUBTITLE
    : LANE_HEADER_HEIGHT_BASE;

  const titleText = lane.data.title || '時間軸・ルート枠';
  const titleWidth = estimateTextWidth(titleText, 14);
  const subtitleWidth = hasSubtitle
    ? estimateTextWidth(lane.data.laneSubtitle!.trim(), 11)
    : 0;
  const leftWidth = 24 + Math.max(titleWidth, subtitleWidth);
  const leftHeight = hasSubtitle ? 38 : 22;

  const badgeWidths: number[] = [];
  if (linkedCount > 0) {
    const label =
      lane.data.laneAutoFit !== false
        ? `自動追従: ${linkedCount}`
        : `リンク: ${linkedCount}`;
    badgeWidths.push(estimateTextWidth(label, 11) + 30);
  }
  badgeWidths.push(estimateTextWidth('ノードリンク', 11) + 34);
  if (lane.data.location) {
    badgeWidths.push(estimateTextWidth(lane.data.location, 11) + 34);
  }
  const timeText = [lane.data.seasonOrPhase, lane.data.timeLabel]
    .filter(Boolean)
    .join(' / ');
  if (timeText) {
    badgeWidths.push(estimateTextWidth(timeText, 11) + 34);
  }

  const innerWidth = Math.max(180, laneWidth - 32);
  const rightTotalWidth =
    badgeWidths.reduce((sum, w) => sum + w, 0) +
    Math.max(0, badgeWidths.length - 1) * 6;

  if (leftWidth + rightTotalWidth + 8 <= innerWidth) {
    return baseOffset;
  }

  // 右側バッジ群が折り返す場合の行数を計算
  let badgeRows = 1;
  let rowWidth = 0;
  for (const bw of badgeWidths) {
    if (rowWidth > 0 && rowWidth + 6 + bw > innerWidth) {
      badgeRows++;
      rowWidth = bw;
    } else {
      rowWidth = rowWidth > 0 ? rowWidth + 6 + bw : bw;
    }
  }

  const badgesHeight = badgeRows * 24 + Math.max(0, badgeRows - 1) * 6;
  // py-2 (16) + タイトル部 + gap-2 (8) + バッジ部 + 下線/余白 (26)
  const wrappedOffset = Math.ceil(16 + leftHeight + 8 + badgesHeight + 26);
  return Math.max(baseOffset, wrappedOffset);
}

/**
 * 枠のサイズ計算用にノードの現在描画サイズを取得する。
 * React Flow の実測値（measured）があればそれを優先し、未計測時や
 * 最小化トグル直後のズレを防ぐためフォールバックする。
 */
export function getNodeBoundingSize(node: AppFlowNode): {
  width: number;
  height: number;
} {
  const mw = node.measured?.width;
  const mh = node.measured?.height;

  if (node.data.minimized) {
    if (mw && mw > 0 && mw <= 260 && mh && mh > 0 && mh <= 115) {
      return { width: mw, height: mh };
    }
    return getNodeDimensions(node);
  }

  if (mw && mw > 0 && mh && mh > 0) {
    return { width: mw, height: mh };
  }

  return getNodeDimensions(node);
}

/**
 * 枠（レーン）1つに対して、リンク対象ノード群をすべて内包する
 * 最適な位置・幅・高さを算出する。
 */
export function computeLaneFitRect(
  lane: AppFlowNode,
  linkedNodes: AppFlowNode[]
): { x: number; y: number; width: number; height: number } | null {
  if (linkedNodes.length === 0) return null;

  let minX = Number.POSITIVE_INFINITY;
  let minY = Number.POSITIVE_INFINITY;
  let maxX = Number.NEGATIVE_INFINITY;
  let maxY = Number.NEGATIVE_INFINITY;

  for (const n of linkedNodes) {
    const { width, height } = getNodeBoundingSize(n);
    if (n.position.x < minX) minX = n.position.x;
    if (n.position.y < minY) minY = n.position.y;
    if (n.position.x + width > maxX) maxX = n.position.x + width;
    if (n.position.y + height > maxY) maxY = n.position.y + height;
  }

  const width = Math.max(
    LANE_MIN_WIDTH,
    Math.round(maxX - minX + LANE_PAD_X * 2)
  );
  const headerOffset = computeLaneHeaderOffset(lane, width, linkedNodes.length);

  const x = Math.round(minX - LANE_PAD_X);
  const y = Math.round(minY - headerOffset);
  const height = Math.max(
    LANE_MIN_HEIGHT,
    Math.round(maxY - minY + headerOffset + LANE_PAD_BOTTOM)
  );

  return { x, y, width, height };
}

/**
 * ボード内のすべてのリンク済み枠（自動追従ON）の位置とサイズを
 * リンク対象ノードに合わせて同期する。
 * 変更がない場合は元の配列をそのまま返す。
 */
export function syncLinkedLanes(
  nodes: AppFlowNode[],
  options?: { forceLaneId?: string }
): AppFlowNode[] {
  const cardNodeMap = new Map<string, AppFlowNode>();
  for (const n of nodes) {
    if (n.data.kind !== 'lane') {
      cardNodeMap.set(n.id, n);
    }
  }

  let changed = false;

  const nextNodes = nodes.map((node) => {
    if (node.data.kind !== 'lane' || node.data.laneCollapsed) return node;

    const rawIds = node.data.laneLinkedNodeIds;
    if (!rawIds || rawIds.length === 0) return node;

    // 存在しないノードIDを除外してクリーンアップ
    const validIds: string[] = [];
    const linkedNodes: AppFlowNode[] = [];
    const seen = new Set<string>();
    for (const id of rawIds) {
      if (seen.has(id)) continue;
      seen.add(id);
      const target = cardNodeMap.get(id);
      if (target) {
        validIds.push(id);
        linkedNodes.push(target);
      }
    }

    const idsCleaned = validIds.length !== rawIds.length;
    const shouldAutoFit =
      options?.forceLaneId === node.id || node.data.laneAutoFit !== false;

    if (!shouldAutoFit || linkedNodes.length === 0) {
      if (!idsCleaned) return node;
      changed = true;
      return {
        ...node,
        data: {
          ...node.data,
          laneLinkedNodeIds: validIds,
        },
      };
    }

    const rect = computeLaneFitRect(node, linkedNodes);
    if (!rect) return node;

    const currentW =
      node.data.laneWidth ??
      (typeof node.style?.width === 'number' ? node.style.width : undefined);
    const currentH =
      node.data.laneHeight ??
      (typeof node.style?.height === 'number' ? node.style.height : undefined);

    const posChanged =
      Math.round(node.position.x) !== rect.x ||
      Math.round(node.position.y) !== rect.y;
    const sizeChanged = currentW !== rect.width || currentH !== rect.height;

    if (!posChanged && !sizeChanged && !idsCleaned) {
      return node;
    }

    changed = true;
    return {
      ...node,
      position: { x: rect.x, y: rect.y },
      style: {
        ...node.style,
        width: rect.width,
        height: rect.height,
      },
      data: {
        ...node.data,
        laneWidth: rect.width,
        laneHeight: rect.height,
        ...(idsCleaned ? { laneLinkedNodeIds: validIds } : {}),
      },
    };
  });

  return changed ? nextNodes : nodes;
}

/**
 * 指定された枠（レーン）の現在の矩形領域内に中心点が入っている
 * カードノードのID一覧を返す（一括取り込み用）。
 */
export function findNodeIdsInsideLane(
  lane: AppFlowNode,
  nodes: AppFlowNode[]
): string[] {
  const laneW =
    lane.measured?.width ??
    lane.data.laneWidth ??
    (typeof lane.style?.width === 'number' ? lane.style.width : 760);
  const laneH =
    lane.measured?.height ??
    lane.data.laneHeight ??
    (typeof lane.style?.height === 'number' ? lane.style.height : 280);

  const left = lane.position.x;
  const top = lane.position.y;
  const right = left + laneW;
  const bottom = top + laneH;

  const result: string[] = [];
  for (const n of nodes) {
    if (n.data.kind === 'lane') continue;
    const { width, height } = getNodeBoundingSize(n);
    const cx = n.position.x + width / 2;
    const cy = n.position.y + height / 2;
    if (cx >= left && cx <= right && cy >= top && cy <= bottom) {
      result.push(n.id);
    }
  }
  return result;
}
