import type { FlowBoard, FlowNodeKind, FlowProject } from '../types/flowchart';
import { applySpoilers } from './spoiler';
import { formatLoadInfo, formatSaveInfo } from './saveInfo';

export type OutlineFilter = 'all' | FlowNodeKind | 'save' | 'load';

export function filterOutline(board: FlowBoard, filter: OutlineFilter) {
  return applySpoilers(board).nodes.filter(n => !n.hidden && n.data.kind !== 'lane' &&
    (filter === 'all' || filter === n.data.kind || (filter === 'save' && formatSaveInfo(n.data)) || (filter === 'load' && formatLoadInfo(n.data))))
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
  const unreachable: string[] = [], deadEnd: string[] = [], noDestination: string[] = [], singleBranch: string[] = [];
  for (const { id, data } of board.nodes) {
    if (!visible.has(id) || !next.has(id)) continue;
    if (hasEntry && !reached.has(id)) unreachable.push(id);
    const hasLinkedBoard = project.boards.some(b => b.id === data.linkedBoardId);
    if ((data.kind === 'branch' || data.kind === 'condition') && !hasLinkedBoard) {
      const outCount = next.get(id)?.size ?? 0;
      if (outCount <= 1) singleBranch.push(id);
    }
    if (hasLinkedBoard) continue;
    if (data.kind === 'portal') noDestination.push(id);
    else if (data.kind !== 'ending' && !next.get(id)?.size) deadEnd.push(id);
  }

  // フラグ（boolean カスタム項目）の使用状況サマリ（全ボード横断で1箇所しか登場しない孤立フラグを検出）
  const flagUsage: {
    fieldId: string;
    fieldName: string;
    boardNodeIds: string[];
    totalCount: number;
  }[] = [];
  for (const cf of project.customFields) {
    if (cf.type !== 'boolean') continue;
    let totalCount = 0;
    const boardNodeIds: string[] = [];
    for (const b of project.boards) {
      for (const n of b.nodes) {
        if (n.data.kind === 'lane') continue;
        if (n.data.customValues?.[cf.id] === true) {
          totalCount++;
          if (b.id === boardId && visible.has(n.id)) {
            boardNodeIds.push(n.id);
          }
        }
      }
    }
    if (boardNodeIds.length > 0) {
      flagUsage.push({
        fieldId: cf.id,
        fieldName: cf.name,
        boardNodeIds,
        totalCount,
      });
    }
  }

  return { hasEntry, unreachable, deadEnd, noDestination, singleBranch, flagUsage };
}
