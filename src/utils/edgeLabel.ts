import type { AppFlowEdge, EdgeLabelPosition } from '../types/flowchart';

export function hasLabel(label: unknown) {
  return String(label ?? '').trim() !== '';
}

export function labelSize(text: string) {
  let longest = 0;
  let rows = 0;
  for (const line of text.split(/\r\n?|\n/)) {
    let width = 0;
    rows++;
    for (const char of line) {
      const advance = /[\u0000-\u007f\uff61-\uff9f]/.test(char) ? 7 : 11;
      if (width + advance > 162) {
        longest = 162;
        rows++;
        width = 0;
      }
      width += advance;
    }
    longest = Math.max(longest, width);
  }
  return { w: Math.min(180, longest + 18), h: rows * 15 + 6 };
}

type Line = Pick<AppFlowEdge, 'id' | 'source' | 'target'>;

export function labelBlock(edge: Line, edges: AppFlowEdge[]) {
  let w = 0, h = 0, center = 0;
  for (const e of edges) {
    if (e.source !== edge.source || e.target !== edge.target || !hasLabel(e.label)) continue;
    const size = labelSize(String(e.label));
    if (h) h += 4;
    if (e.id === edge.id) center = h + size.h / 2;
    w = Math.max(w, size.w);
    h += size.h;
  }
  return { w, h, dy: center - h / 2 };
}

export function lineShift(edge: Line, edges: AppFlowEdge[]) {
  const pair = edges.filter(e =>
    (e.source === edge.source && e.target === edge.target) ||
    (e.source === edge.target && e.target === edge.source));
  const n = pair.length;
  if (n < 2) return { shift: 0, step: 0 };
  const i = pair.findIndex(e => e.id === edge.id);
  const gap = Math.min(28, 56 / (n - 1));
  return { shift: (i - (n - 1) / 2) * gap, step: i * gap };
}

export type Anchor = 'target' | 'source' | null;

export function labelAnchor(
  edge: Pick<AppFlowEdge, 'source' | 'target'>,
  edges: AppFlowEdge[],
  position: EdgeLabelPosition = 'center'
): Anchor {
  if (position === 'center') return null;
  if (position === 'source') return 'source';
  if (position === 'target') return 'target';
  const merges = (target: string) => new Set(edges.filter(e => e.target === target && hasLabel(e.label)).map(e => e.source)).size >= 2;
  if (!merges(edge.target)) return 'target';
  return new Set(edges.filter(e => e.source === edge.source && hasLabel(e.label) && merges(e.target)).map(e => e.target)).size >= 2
    ? null : 'source';
}

function offsetFromSide(
  x: number,
  y: number,
  side: string,
  size: { w: number; h: number },
  pad: number
) {
  switch (side) {
    case 'top':
      return { labelX: x, labelY: y - pad - size.h / 2 };
    case 'bottom':
      return { labelX: x, labelY: y + pad + size.h / 2 };
    case 'left':
      return { labelX: x - pad - size.w / 2, labelY: y };
    case 'right':
      return { labelX: x + pad + size.w / 2, labelY: y };
    default:
      return { labelX: x, labelY: y };
  }
}

export function placeLabel({
  sx, sy, tx, ty, sourceSide, targetSide, anchor, size, sourceSize,
}: {
  sx: number; sy: number; tx: number; ty: number;
  sourceSide: string; targetSide: string; anchor: Anchor;
  size: { w: number; h: number };
  sourceSize: { width?: number; height?: number } | undefined;
}): { labelX: number; labelY: number; centerX?: number; centerY?: number } | null {
  if (!anchor) return null;
  // 両端の接続点の張り出しを戻し、ノードの左上同士で前後を判定する。
  const extent = sourceSide === 'right' ? sourceSize?.width : sourceSize?.height;
  const minGap = extent == null ? 40 : -extent - 14;
  if (sourceSide === 'bottom' && targetSide === 'top' && ty - sy > minGap) {
    const centerY = ty - sy > 40 ? (anchor === 'target' ? sy + 24 : ty - 24) : undefined;
    return anchor === 'target'
      ? { labelX: tx, labelY: ty - 18 - size.h / 2, centerY }
      : { labelX: sx, labelY: sy + 12 + size.h / 2, centerY };
  }
  if (sourceSide === 'right' && targetSide === 'left' && tx - sx > minGap) {
    const centerX = tx - sx > 40 ? (anchor === 'target' ? sx + 24 : tx - 24) : undefined;
    return anchor === 'target'
      ? { labelX: tx - 18 - size.w / 2, labelY: ty, centerX }
      : { labelX: sx + 12 + size.w / 2, labelY: sy, centerX };
  }
  // 逆向きや直角接続でも始点寄り・終点寄りを計算する
  return anchor === 'target'
    ? offsetFromSide(tx, ty, targetSide, size, 18)
    : offsetFromSide(sx, sy, sourceSide, size, 14);
}
