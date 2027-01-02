import type { AppFlowNode, AppFlowEdge, FlowBoard, FlowNodeData } from '../types/flowchart';
import { formatLoadInfo, formatSaveInfo } from './saveInfo';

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

export function setFlags(nodes: AppFlowNode[], ids: Iterable<string>, patch: { branchCollapsed?: boolean; spoilerMasked?: boolean }) {
  const targets = new Set(ids);
  return nodes.map(n => {
    if (!targets.has(n.id) || n.data.kind === 'lane') return n;
    const data = { ...n.data };
    let changed = false;
    for (const key of ['branchCollapsed', 'spoilerMasked'] as const) {
      if (patch[key] === undefined || Boolean(data[key]) === patch[key]) continue;
      changed = true;
      if (patch[key]) data[key] = true;
      else delete data[key];
    }
    return changed ? { ...n, data } : n;
  });
}

export function expandOneStep(nodes: AppFlowNode[], edges: AppFlowEdge[], id: string) {
  const before = getHiddenNodeIds(nodes, edges);
  const opened = setFlags(nodes, [id], { branchCollapsed: false });
  const children = new Set(cardGraph(nodes, edges).get(id));
  const added = nodes.filter(n => children.has(n.id) && before.has(n.id) && !n.data.branchCollapsed);
  const folded = setFlags(opened, added.map(n => n.id), { branchCollapsed: true });
  const hidden = getHiddenNodeIds(folded, edges);
  // 起点のない循環で、展開元が隠れる場合は子を折りたたまない。
  if ([...hidden].some(child => !before.has(child))) return opened;
  return folded.map((n, i) => n !== opened[i] && !countHiddenAfter(folded, edges, n.id, hidden) ? opened[i] : n);
}

export function expandAll(nodes: AppFlowNode[], edges: AppFlowEdge[], id: string) {
  return setFlags(nodes, walk(cardGraph(nodes, edges), [id]), { branchCollapsed: false });
}

export function spoilExceptStart(nodes: AppFlowNode[], edges: AppFlowEdge[], { fold, mask }: { fold: boolean; mask: boolean }) {
  const starts = nodes.filter(n => n.data.kind === 'start');
  if (fold && !starts.length) return nodes;
  const next = cardGraph(nodes, edges);
  const folded = fold
    ? setFlags(nodes, starts.filter(n => next.get(n.id)?.length).map(n => n.id), { branchCollapsed: true })
    : nodes;
  const hidden = mask ? undefined : getHiddenNodeIds(folded, edges);
  const targets = folded.filter(n => n.data.kind !== 'start' && !hidden?.has(n.id));
  return setFlags(folded, targets.map(n => n.id), { spoilerMasked: true });
}

export function unmaskUpTo(nodes: AppFlowNode[], edges: AppFlowEdge[], id: string) {
  const previous = cardGraph(nodes, edges.map(e => ({ ...e, source: e.target, target: e.source })));
  const ancestors = walk(previous, [id]);
  const singleFold = setFlags(nodes, nodes.filter(n => n.id !== id).map(n => n.id), { branchCollapsed: false });
  const hidden = getHiddenNodeIds(setFlags(singleFold, [id], { branchCollapsed: true }), edges);
  return setFlags(nodes, [...ancestors].filter(key => !hidden.has(key)), { spoilerMasked: false });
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
    loadNumber: '', loadTiming: formatLoadInfo(data) ? '???' : '',
    customValues: {}, linkedBoardId: undefined, linkedNodeId: undefined,
    entityIds: [], externalRefs: [],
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
