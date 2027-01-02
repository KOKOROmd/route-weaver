import type { AppFlowEdge, FlowEntityProfile, FlowNodeData, FlowNodeKind } from '../types/flowchart';
import { maskNodeData } from './spoiler';
import { formatLoadInfo, formatSaveInfo } from './saveInfo';

export type CardFilterOptions = {
  searchQuery: string;
  filterRouteTag: string;
  filterLocation: string;
  filterKind?: FlowNodeKind | '';
  saveFocus: boolean;
  loadFocus: boolean;
  entityMap?: Map<string, FlowEntityProfile>;
};

export function matchesCardText(
  view: FlowNodeData,
  query: string,
  entityMap?: Map<string, FlowEntityProfile>
): boolean {
  const q = query.trim().toLowerCase();
  if (!q) return true;
  const customText = Object.values(view.customValues ?? {})
    .map(String)
    .join(' ');
  const entityText = (view.entityIds ?? [])
    .map((eid) => {
      const ent = entityMap?.get(eid);
      return ent ? [ent.name, ent.ruby, ent.role, ent.affiliation, ...(ent.tags ?? [])].join(' ') : '';
    })
    .join(' ');

  const haystack = [
    view.title,
    view.summary,
    view.location,
    view.timeLabel,
    view.saveNumber,
    view.saveTiming,
    view.loadNumber,
    view.loadTiming,
    view.seasonOrPhase,
    view.routeTag,
    customText,
    entityText,
  ]
    .join(' ')
    .toLowerCase();

  return haystack.includes(q);
}

export function cardEmphasis(
  data: FlowNodeData,
  {
    searchQuery,
    filterRouteTag,
    filterLocation,
    filterKind = '',
    saveFocus,
    loadFocus,
    entityMap,
  }: CardFilterOptions
) {
  const view = data.spoilerMasked ? maskNodeData(data) : data;
  const hasActiveFilter =
    searchQuery.trim() !== '' ||
    filterRouteTag.trim() !== '' ||
    filterLocation.trim() !== '' ||
    filterKind !== '';

  let matchesFilter = !view.spoilerMasked;
  if (searchQuery.trim() && !matchesCardText(view, searchQuery, entityMap)) {
    matchesFilter = false;
  }
  if (filterRouteTag && view.routeTag !== filterRouteTag) {
    matchesFilter = false;
  }
  if (filterLocation && view.location !== filterLocation) {
    matchesFilter = false;
  }
  if (filterKind && view.kind !== filterKind) {
    matchesFilter = false;
  }

  const focusActive = saveFocus || loadFocus;
  const matchesFocus =
    (saveFocus && Boolean(formatSaveInfo(view))) ||
    (loadFocus && Boolean(formatLoadInfo(view)));

  return {
    dimmed: (hasActiveFilter && !matchesFilter) || (focusActive && !matchesFocus),
    highlighted: hasActiveFilter && matchesFilter,
  };
}

export function isCardDimmed(data: FlowNodeData, filters: CardFilterOptions) {
  return cardEmphasis(data, filters).dimmed;
}

export type TraceDepthMode = 'direct' | 'hop2' | 'all';

export function getPath(edges: AppFlowEdge[], nodeId: string, mode: TraceDepthMode) {
  const nodeIds = new Set([nodeId]);
  const edgeIds = new Set<string>();
  const maxDepth = mode === 'all' ? Number.POSITIVE_INFINITY : mode === 'hop2' ? 2 : 1;

  for (const from of ['source', 'target'] as const) {
    const to = from === 'source' ? 'target' : 'source';
    const links = new Map<string, AppFlowEdge[]>();
    for (const edge of edges) {
      const list = links.get(edge[from]) ?? [];
      list.push(edge);
      links.set(edge[from], list);
    }
    const depthMap = new Map<string, number>([[nodeId, 0]]);
    const queue: string[] = [nodeId];
    while (queue.length > 0) {
      const id = queue.shift()!;
      const curDepth = depthMap.get(id) ?? 0;
      if (curDepth >= maxDepth) continue;
      for (const edge of links.get(id) ?? []) {
        edgeIds.add(edge.id);
        const nextId = edge[to];
        nodeIds.add(nextId);
        if (!depthMap.has(nextId)) {
          depthMap.set(nextId, curDepth + 1);
          queue.push(nextId);
        }
      }
    }
  }
  return { nodeIds, edgeIds };
}
