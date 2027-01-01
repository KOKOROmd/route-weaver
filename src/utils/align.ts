import type { AppFlowNode } from '../types/flowchart';
import { getNodeBoundingSize } from './laneSync';

export type AlignMode = 'left' | 'centerX' | 'right' | 'top' | 'centerY' | 'bottom' | 'distributeX' | 'distributeY';

export function alignNodes(nodes: AppFlowNode[], ids: string[], mode: AlignMode) {
  const selected = new Set(ids);
  const distribute = mode.startsWith('distribute');
  const axis = ['left', 'centerX', 'right', 'distributeX'].includes(mode) ? 'x' : 'y';
  const cards = nodes.filter(n => selected.has(n.id) && n.data.kind !== 'lane')
    .map(n => ({ id: n.id, start: n.position[axis], size: getNodeBoundingSize(n)[axis === 'x' ? 'width' : 'height'] }))
    .sort((a, b) => a.start - b.start);
  if (cards.length < (distribute ? 3 : 2)) return nodes;
  const min = cards[0].start;
  const max = Math.max(...cards.map(c => c.start + c.size));
  const last = cards[cards.length - 1];
  const gap = (last.start + last.size - min - cards.reduce((sum, c) => sum + c.size, 0)) / (cards.length - 1);
  let cursor = min;
  const changes = new Map<string, number>();
  for (const c of cards) {
    const pos = distribute ? (c === last ? c.start : cursor)
      : mode.startsWith('center') ? (min + max - c.size) / 2
      : mode === 'right' || mode === 'bottom' ? max - c.size : min;
    if (Math.abs(pos - c.start) > 1e-8) changes.set(c.id, pos);
    cursor += c.size + gap;
  }
  return changes.size ? nodes.map(n => changes.has(n.id)
    ? { ...n, position: { ...n.position, [axis]: changes.get(n.id)! } } : n) : nodes;
}
