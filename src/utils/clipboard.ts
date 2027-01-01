import type { AppFlowNode, FlowBoard } from '../types/flowchart';
import { getNodeBoundingSize } from './laneSync';

export type Clip = Pick<FlowBoard, 'nodes' | 'edges'>;

export function pickSubgraph(board: FlowBoard, ids: string[]): Clip {
  const selected = new Set(ids);
  return structuredClone({
    nodes: board.nodes.filter(n => selected.has(n.id)),
    edges: board.edges.filter(e => selected.has(e.source) && selected.has(e.target)),
  });
}

export function cloneSubgraph(clip: Clip, center: { x: number; y: number }, existing: AppFlowNode[]) {
  const { nodes, edges } = structuredClone(clip);
  const ids = new Map(nodes.map(n => [n.id, 'node_' + crypto.randomUUID()]));
  let left = Infinity, top = Infinity, right = -Infinity, bottom = -Infinity;
  for (const n of nodes) {
    const { width, height } = getNodeBoundingSize(n);
    const { x, y } = n.position;
    left = Math.min(left, x);
    top = Math.min(top, y);
    right = Math.max(right, x + width);
    bottom = Math.max(bottom, y + height);
    n.id = ids.get(n.id)!;
    if (n.data.laneLinkedNodeIds) n.data.laneLinkedNodeIds = n.data.laneLinkedNodeIds.flatMap(id => ids.get(id) ?? []);
  }
  let dx = center.x - (left + right) / 2, dy = center.y - (top + bottom) / 2;
  while (nodes.some(n => existing.some(e => Math.abs(e.position.x - n.position.x - dx) <= 20 &&
    Math.abs(e.position.y - n.position.y - dy) <= 20))) {
    dx += 30;
    dy += 30;
  }
  for (const n of nodes) n.position = { x: n.position.x + dx, y: n.position.y + dy };
  for (const e of edges) {
    e.id = 'edge_' + crypto.randomUUID();
    e.source = ids.get(e.source)!;
    e.target = ids.get(e.target)!;
  }
  return { nodes, edges };
}
