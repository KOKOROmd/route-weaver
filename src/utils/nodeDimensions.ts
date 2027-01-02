import type { AppFlowNode } from '../types/flowchart';
import { formatLoadInfo, formatSaveInfo } from './saveInfo';

/**
 * ノードの実際の描画サイズ（または内容からの安全な推定サイズ）を取得する。
 * 最小表示（minimized）と通常表示の両方に対応し、重なり判定の基準にする。
 */
export function getNodeDimensions(node: AppFlowNode): { width: number; height: number } {
  const { data } = node;
  if (data.kind === 'lane') {
    if (data.laneCollapsed) {
      return { width: 260, height: 84 };
    }
    return {
      width: data.laneWidth ?? (Number(node.style?.width) || 760),
      height: data.laneHeight ?? (Number(node.style?.height) || 280),
    };
  }

  const hasSave = formatSaveInfo(data) !== '';
  const hasLoad = formatLoadInfo(data) !== '';
  const extraInfoCount = (hasSave ? 1 : 0) + (hasLoad ? 1 : 0);
  if (data.minimized) {
    const mw = node.measured?.width;
    const mh = node.measured?.height;
    return {
      width: mw && mw <= 260 ? mw : 240,
      height: mh && mh <= 110 + extraInfoCount * 20 ? mh : 68 + extraInfoCount * 20,
    };
  }

  // 通常表示の高さ推定（テキスト量・場所/時間バー・カスタム項目・リンクボタンを考慮）
  let estHeight = 112; // ヘッダー + タイトル + 下部クイックバー
  estHeight += (data.title.split(/\r\n?|\n/).length - 1) * 19;
  if (hasSave) estHeight += 30;
  if (hasLoad) estHeight += 30;
  if (data.location || data.timeLabel || data.seasonOrPhase) {
    estHeight += 34;
  }
  if (data.summary) {
    const lines = Math.min(3, Math.ceil(data.summary.length / 22));
    estHeight += lines * 20 + 8;
  }
  const nonEmptyCustomCount = Object.values(data.customValues ?? {}).filter(
    (v) => v !== undefined && v !== '' && v !== false
  ).length;
  if (nonEmptyCustomCount > 0) {
    estHeight += Math.ceil(nonEmptyCustomCount / 2) * 24 + 8;
  }
  if ((data.entityIds?.length ?? 0) > 0) {
    estHeight += Math.ceil((data.entityIds?.length ?? 0) / 3) * 24 + 6;
  }
  if (data.linkedBoardId) {
    estHeight += 40;
  }

  return {
    width: Math.max(node.measured?.width ?? 0, 296),
    height: Math.max(node.measured?.height ?? 0, estHeight),
  };
}

export function findFreePosition(
  center: { x: number; y: number },
  size: { width: number; height: number },
  nodes: AppFlowNode[],
) {
  let x = center.x - size.width / 2;
  let y = center.y - size.height / 2;
  while (nodes.some(n => Math.abs(n.position.x - x) <= 20 && Math.abs(n.position.y - y) <= 20)) {
    x += 30;
    y += 30;
  }
  return { x, y };
}
