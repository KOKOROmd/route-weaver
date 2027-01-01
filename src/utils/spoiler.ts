import type { AppFlowNode, AppFlowEdge, FlowBoard, FlowNodeData } from '../types/flowchart';
import { formatSaveInfo } from './saveInfo';

function cardGraph(nodes: AppFlowNode[], edges: AppFlowEdge[]) {
  const next = new Map<string, string[]>();
  for (const n of nodes) if (n.data.kind !== 'lane') next.set(n.id, []);
  for (const e of edges) if (next.has(e.target)) next.get(e.source)?.push(e.target);
  return next;
}

function walk(next: Map<string, string[]>, roots: string[], seen = new Set<string>(), stop?: Set<string>) {
  const stack = [...roots];
  while (stack.length) {
    const id = stack.pop()!;
    if (seen.has(id)) continue;
    seen.add(id);
    if (!stop?.has(id)) for (const child of next.get(id) ?? []) stack.push(child);
  }
  return seen;
}

export function getHiddenNodeIds(nodes: AppFlowNode[], edges: AppFlowEdge[]) {
  const folded = new Set(nodes.filter(n => n.data.kind !== 'lane' && n.data.branchCollapsed).map(n => n.id));
  if (!folded.size) return new Set<string>();
  const next = cardGraph(nodes, edges);
  const downstream = walk(next, [...folded].flatMap(id => next.get(id)!));
  const roots = nodes.filter(n => next.has(n.id) && (n.data.kind === 'start' || !downstream.has(n.id)));
  const visible = walk(next, roots.map(n => n.id), new Set(), folded);
  // 起点のない循環にも、展開できるカードをボード順に残す。
  const reachable = walk(next, [...folded].filter(id => visible.has(id)));
  for (const id of folded) {
    if (reachable.has(id)) continue;
    visible.add(id);
    walk(next, [id], reachable);
  }
  return new Set([...next.keys()].filter(id => !visible.has(id)));
}

export function countHiddenAfter(nodes: AppFlowNode[], edges: AppFlowEdge[], id: string, hidden: Set<string>) {
  const next = cardGraph(nodes, edges);
  return [...walk(next, next.get(id) ?? [])].filter(child => hidden.has(child)).length;
}

export function maskNodeData(data: FlowNodeData): FlowNodeData {
  return {
    ...data, title: '???',
    summary: data.summary ? '???' : '',
    location: data.location ? '???' : '',
    timeLabel: data.timeLabel ? '???' : '',
    seasonOrPhase: data.seasonOrPhase ? '???' : '',
    routeTag: data.routeTag ? '???' : '',
    saveNumber: '', saveTiming: formatSaveInfo(data) ? '???' : '',
    customValues: {}, linkedBoardId: undefined, linkedNodeId: undefined,
  };
}

export function applySpoilers(board: FlowBoard): FlowBoard {
  const hidden = getHiddenNodeIds(board.nodes, board.edges);
  return {
    ...board,
    nodes: board.nodes.filter(n => !hidden.has(n.id)).map(n =>
      n.data.kind !== 'lane' && n.data.spoilerMasked ? { ...n, data: maskNodeData(n.data) } : n),
    edges: board.edges.filter(e => !hidden.has(e.source) && !hidden.has(e.target)),
  };
}
