import type {
  AppFlowEdge,
  FlowBoard,
  FlowEntityProfile,
  FlowNodeKind,
  FlowProject,
} from '../types/flowchart';
import { matchesCardText } from './emphasis';
import { applySpoilers } from './spoiler';

export interface FlowSearchHit {
  type: 'node' | 'edge';
  boardId: string;
  boardName: string;
  id: string;
  title: string;
  subtitle: string;
}

export function matchesEdgeText(edge: AppFlowEdge, query: string): boolean {
  const q = query.trim().toLowerCase();
  if (!q) return false;
  const label = String(edge.label ?? '').toLowerCase();
  const cond = String(edge.data?.conditionText ?? '').toLowerCase();
  return label.includes(q) || cond.includes(q);
}

/**
 * 現在のボード内での検索・絞り込み一致アイテム（カードノード＋エッジ）を収集する
 */
export function collectBoardSearchMatches(
  rawBoard: FlowBoard,
  entityMap: Map<string, FlowEntityProfile>,
  searchQuery: string,
  filterRouteTag: string,
  filterLocation: string,
  filterKind: FlowNodeKind | ''
): FlowSearchHit[] {
  const hasQuery = searchQuery.trim() !== '';
  const hasFilter =
    hasQuery ||
    filterRouteTag.trim() !== '' ||
    filterLocation.trim() !== '' ||
    filterKind !== '';
  if (!hasFilter) return [];

  const board = applySpoilers(rawBoard);
  const hits: FlowSearchHit[] = [];
  const nodeTitleMap = new Map(
    board.nodes.map((n) => [n.id, n.data.title || '（無題）'])
  );

  for (const n of board.nodes) {
    if (n.data.kind === 'lane' || n.data.spoilerMasked) continue;
    if (hasQuery && !matchesCardText(n.data, searchQuery, entityMap)) continue;
    if (filterRouteTag && n.data.routeTag !== filterRouteTag) continue;
    if (filterLocation && n.data.location !== filterLocation) continue;
    if (filterKind && n.data.kind !== filterKind) continue;

    hits.push({
      type: 'node',
      boardId: board.id,
      boardName: board.name,
      id: n.id,
      title: n.data.title || '（無題）',
      subtitle: [n.data.location, n.data.timeLabel].filter(Boolean).join(' / '),
    });
  }

  // テキスト検索があるときはエッジラベルも検索対象に含める
  if (hasQuery && !filterRouteTag && !filterLocation && !filterKind) {
    for (const e of board.edges) {
      if (matchesEdgeText(e, searchQuery)) {
        const srcTitle = nodeTitleMap.get(e.source) ?? e.source;
        const tgtTitle = nodeTitleMap.get(e.target) ?? e.target;
        hits.push({
          type: 'edge',
          boardId: board.id,
          boardName: board.name,
          id: e.id,
          title: `線: ${String(e.label || '条件線')}`,
          subtitle: `${srcTitle} → ${tgtTitle}`,
        });
      }
    }
  }

  return hits;
}

/**
 * プロジェクト内の全ボードを横断してノード＆エッジラベルを検索する
 */
export function collectCrossBoardSearchMatches(
  project: FlowProject,
  searchQuery: string
): FlowSearchHit[] {
  const q = searchQuery.trim();
  if (!q) return [];
  const entityMap = new Map((project.entities ?? []).map((e) => [e.id, e]));
  const allHits: FlowSearchHit[] = [];

  for (const b of project.boards) {
    const boardHits = collectBoardSearchMatches(b, entityMap, q, '', '', '');
    allHits.push(...boardHits);
  }
  return allHits;
}
