import type { FlowBoard, FlowNodeKind, FlowProject } from '../types/flowchart';
import { applySpoilers } from './spoiler';
import { formatSaveInfo } from './saveInfo';

export type OutlineFilter = 'all' | FlowNodeKind | 'save';

export function filterOutline(board: FlowBoard, filter: OutlineFilter) {
  return applySpoilers(board).nodes.filter(n => !n.hidden && n.data.kind !== 'lane' &&
    (filter === 'all' || filter === n.data.kind || (filter === 'save' && formatSaveInfo(n.data))))
    .sort((a, b) => a.position.y - b.position.y || a.position.x - b.position.x);
}

export function checkBoard(project: FlowProject, boardId: string) {
  const board = project.boards.find(b => b.id === boardId)!;
  const next = new Map(board.nodes.filter(n => !['lane', 'note'].includes(n.data.kind))
    .map(n => [n.id, new Set<string>()]));
  for (const e of board.edges) if (next.has(e.target)) next.get(e.source)?.add(e.target);
  const reached = new Set(board.nodes.filter(n => n.data.kind === 'start').map(n => n.id));
  for (const b of project.boards) {
    if (b.id === boardId) continue;
    for (const { data } of b.nodes) {
      if (data.linkedBoardId === boardId && data.linkedNodeId && next.has(data.linkedNodeId))
        reached.add(data.linkedNodeId);
    }
  }
  const hasEntry = reached.size > 0;
  for (const id of reached) for (const target of next.get(id) ?? []) reached.add(target);
  const visible = new Set(filterOutline(board, 'all').map(n => n.id));
  const unreachable: string[] = [], deadEnd: string[] = [], noDestination: string[] = [];
  for (const { id, data } of board.nodes) {
    if (!visible.has(id) || !next.has(id)) continue;
    if (hasEntry && !reached.has(id)) unreachable.push(id);
    if (project.boards.some(b => b.id === data.linkedBoardId)) continue;
    if (data.kind === 'portal') noDestination.push(id);
    else if (data.kind !== 'ending' && !next.get(id)?.size) deadEnd.push(id);
  }
  return { hasEntry, unreachable, deadEnd, noDestination };
}
