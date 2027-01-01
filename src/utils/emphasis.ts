import type { AppFlowEdge, FlowNodeData } from '../types/flowchart';
import { maskNodeData } from './spoiler';
import { formatLoadInfo, formatSaveInfo } from './saveInfo';

type Filters = {
  searchQuery: string;
  filterRouteTag: string;
  filterLocation: string;
  saveFocus: boolean;
  loadFocus: boolean;
};

export function cardEmphasis(
  data: FlowNodeData,
  { searchQuery, filterRouteTag, filterLocation, saveFocus, loadFocus }: Filters
) {
  const view = data.spoilerMasked ? maskNodeData(data) : data;
  const hasActiveFilter =
    searchQuery.trim() !== '' ||
    filterRouteTag.trim() !== '' ||
    filterLocation.trim() !== '';

  let matchesFilter = !view.spoilerMasked;
  if (searchQuery.trim()) {
    const q = searchQuery.toLowerCase();
    const customText = Object.values(view.customValues ?? {})
      .map(String)
      .join(' ')
      .toLowerCase();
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
    ]
      .join(' ')
      .toLowerCase();
    if (!haystack.includes(q)) matchesFilter = false;
  }
  if (filterRouteTag && view.routeTag !== filterRouteTag) {
    matchesFilter = false;
  }
  if (filterLocation && view.location !== filterLocation) {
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

export function isCardDimmed(data: FlowNodeData, filters: Filters) {
  return cardEmphasis(data, filters).dimmed;
}

export function getPath(edges: AppFlowEdge[], nodeId: string, mode: 'direct' | 'all') {
  const nodeIds = new Set([nodeId]);
  const edgeIds = new Set<string>();
  for (const from of ['source', 'target'] as const) {
    const to = from === 'source' ? 'target' : 'source';
    const links = new Map<string, AppFlowEdge[]>();
    for (const edge of edges) {
      const list = links.get(edge[from]) ?? [];
      list.push(edge);
      links.set(edge[from], list);
    }
    const visited = new Set([nodeId]);
    for (const id of visited) {
      for (const edge of links.get(id) ?? []) {
        edgeIds.add(edge.id);
        nodeIds.add(edge[to]);
        if (mode === 'all') visited.add(edge[to]);
      }
    }
  }
  return { nodeIds, edgeIds };
}
