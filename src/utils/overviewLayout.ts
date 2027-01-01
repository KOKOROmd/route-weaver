import { MarkerType, Position, type Edge, type Node } from '@xyflow/react';
import type { FlowBoard } from '../types/flowchart';

export function layoutOverview(boards: FlowBoard[]) {
  const links = new Map(boards.map(b => [b.id, new Map<string, number>()]));
  const incoming = new Set<string>();
  for (const b of boards) {
    const out = links.get(b.id)!;
    for (const n of b.nodes) {
      const to = n.data.linkedBoardId;
      if (!to || n.hidden || to === b.id || !links.has(to)) continue;
      out.set(to, (out.get(to) ?? 0) + 1);
      incoming.add(to);
    }
  }
  const depth = new Map(boards.filter(b => !incoming.has(b.id)).map(b => [b.id, 0]));
  for (const [id, d] of depth) {
    for (const to of links.get(id)!.keys()) if (!depth.has(to)) depth.set(to, d + 1);
  }
  const rest = Math.max(-1, ...depth.values()) + 1;
  const rows = new Map<number, number>();
  const nodes: Node[] = boards.map(b => {
    const column = depth.get(b.id) ?? rest;
    const row = rows.get(column) ?? 0;
    rows.set(column, row + 1);
    return { id: b.id, data: { label: b.name }, position: { x: column * 270, y: row * 115 },
      sourcePosition: Position.Right, targetPosition: Position.Left,
      style: { maxHeight: 96, overflow: 'hidden', overflowWrap: 'anywhere', cursor: 'pointer' } };
  });
  const edges: Edge[] = [];
  for (const [source, out] of links) for (const [target, count] of out) {
    edges.push({ id: String(edges.length), source, target, label: count > 1 ? String(count) : undefined,
      markerEnd: { type: MarkerType.ArrowClosed } });
  }
  return { nodes, edges };
}
