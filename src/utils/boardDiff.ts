import type { AppFlowEdge, AppFlowNode, FlowBoard } from '../types/flowchart';
import { applySpoilers } from './spoiler';

export type DiffStatus = 'added' | 'changed' | 'removed' | 'unchanged';

export interface FlowBoardDiffResult {
  nodeStatusMap: Map<string, 'added' | 'changed' | 'unchanged'>;
  edgeStatusMap: Map<string, DiffStatus>;
  removedGhostEdges: AppFlowEdge[];
  counts: {
    addedNodes: number;
    changedNodes: number;
    removedNodes: number;
    addedEdges: number;
    changedEdges: number;
    removedEdges: number;
  };
}

function normalizeNodeKey(node: AppFlowNode): string {
  const title = (node.data.title ?? '').normalize('NFKC').trim().toLowerCase();
  return `${node.data.kind}::${title}`;
}

function isNodeContentChanged(base: AppFlowNode, cur: AppFlowNode): boolean {
  const a = base.data;
  const b = cur.data;
  return (
    a.kind !== b.kind ||
    a.title !== b.title ||
    a.summary !== b.summary ||
    a.location !== b.location ||
    a.timeLabel !== b.timeLabel ||
    a.seasonOrPhase !== b.seasonOrPhase ||
    a.routeTag !== b.routeTag ||
    (a.saveNumber ?? '') !== (b.saveNumber ?? '') ||
    (a.loadNumber ?? '') !== (b.loadNumber ?? '') ||
    (a.linkedBoardId ?? '') !== (b.linkedBoardId ?? '') ||
    JSON.stringify(a.customValues ?? {}) !== JSON.stringify(b.customValues ?? {})
  );
}

/**
 * 基準ボード（baseBoard）と現在のボード（currentBoard）のノード・接続線の差分を算出する。
 * ID一致に加え、複製されたボード間（ノードIDが振り直されたボード）でもタイトル・種別ベースで自動対応付けを行う。
 */
export function computeFlowBoardDiff(
  rawBaseBoard: FlowBoard,
  rawCurrentBoard: FlowBoard
): FlowBoardDiffResult {
  const baseBoard = applySpoilers(rawBaseBoard);
  const currentBoard = applySpoilers(rawCurrentBoard);

  const baseCards = baseBoard.nodes.filter((n) => n.data.kind !== 'lane');
  const curCards = currentBoard.nodes.filter((n) => n.data.kind !== 'lane');

  const baseById = new Map(baseCards.map((n) => [n.id, n]));
  const baseBucketsByKey = new Map<string, AppFlowNode[]>();
  for (const n of baseCards) {
    if (n.data.spoilerMasked) continue;
    const key = normalizeNodeKey(n);
    const arr = baseBucketsByKey.get(key) ?? [];
    arr.push(n);
    baseBucketsByKey.set(key, arr);
  }

  // curNodeId <-> baseNodeId の双方向マッピングを構築
  const curToBaseId = new Map<string, string>();
  const baseToCurId = new Map<string, string>();

  // 1. 直接 ID 一致を優先
  for (const cur of curCards) {
    if (baseById.has(cur.id)) {
      curToBaseId.set(cur.id, cur.id);
      baseToCurId.set(cur.id, cur.id);
    }
  }

  // 2. 複製ボード向け：未対応同士を (kind + title) で順番に対応付け
  for (const cur of curCards) {
    if (curToBaseId.has(cur.id) || cur.data.spoilerMasked) continue;
    const key = normalizeNodeKey(cur);
    const candidates = baseBucketsByKey.get(key);
    if (!candidates) continue;
    const available = candidates.find((b) => !baseToCurId.has(b.id));
    if (available) {
      curToBaseId.set(cur.id, available.id);
      baseToCurId.set(available.id, cur.id);
    }
  }

  const nodeStatusMap = new Map<string, 'added' | 'changed' | 'unchanged'>();
  let addedNodes = 0;
  let changedNodes = 0;

  for (const cur of curCards) {
    const baseId = curToBaseId.get(cur.id);
    if (!baseId) {
      nodeStatusMap.set(cur.id, 'added');
      addedNodes++;
    } else {
      const baseNode = baseById.get(baseId)!;
      if (isNodeContentChanged(baseNode, cur)) {
        nodeStatusMap.set(cur.id, 'changed');
        changedNodes++;
      } else {
        nodeStatusMap.set(cur.id, 'unchanged');
      }
    }
  }

  const removedNodes = baseCards.filter((b) => !baseToCurId.has(b.id)).length;

  // エッジ比較（対応付けされた baseId ペアで比較）
  const baseEdgesByPair = new Map<string, AppFlowEdge[]>();
  for (const e of baseBoard.edges) {
    const key = `${e.source}-->${e.target}`;
    const list = baseEdgesByPair.get(key) ?? [];
    list.push(e);
    baseEdgesByPair.set(key, list);
  }

  const edgeStatusMap = new Map<string, DiffStatus>();
  const matchedBaseEdgeIds = new Set<string>();
  let addedEdges = 0;
  let changedEdges = 0;

  for (const e of currentBoard.edges) {
    const bSrc = curToBaseId.get(e.source);
    const bTgt = curToBaseId.get(e.target);
    if (!bSrc || !bTgt) {
      edgeStatusMap.set(e.id, 'added');
      addedEdges++;
      continue;
    }

    const candidates = (baseEdgesByPair.get(`${bSrc}-->${bTgt}`) ?? []).filter(
      (be) => !matchedBaseEdgeIds.has(be.id)
    );
    if (candidates.length === 0) {
      edgeStatusMap.set(e.id, 'added');
      addedEdges++;
      continue;
    }

    // ラベル完全一致があれば優先マッチ
    const exact = candidates.find(
      (be) => String(be.label ?? '') === String(e.label ?? '')
    );
    const matched = exact ?? candidates[0];
    matchedBaseEdgeIds.add(matched.id);

    const isEdgeDifferent =
      String(matched.label ?? '') !== String(e.label ?? '') ||
      (matched.data?.lineStyle ?? 'solid') !== (e.data?.lineStyle ?? 'solid') ||
      (matched.data?.arrowType ?? 'arrow') !== (e.data?.arrowType ?? 'arrow');

    if (isEdgeDifferent) {
      edgeStatusMap.set(e.id, 'changed');
      changedEdges++;
    } else {
      edgeStatusMap.set(e.id, 'unchanged');
    }
  }

  const removedGhostEdges: AppFlowEdge[] = [];
  let removedEdges = 0;

  for (const be of baseBoard.edges) {
    if (matchedBaseEdgeIds.has(be.id)) continue;
    removedEdges++;
    const curSrc = baseToCurId.get(be.source);
    const curTgt = baseToCurId.get(be.target);
    if (curSrc && curTgt && curSrc !== curTgt) {
      removedGhostEdges.push({
        ...be,
        id: `diff_removed_${be.id}`,
        source: curSrc,
        target: curTgt,
        selectable: false,
        focusable: false,
        label: be.label,
        data: {
          ...(be.data ?? {}),
          lineStyle: 'dashed',
          dashed: true,
        },
      });
    }
  }

  return {
    nodeStatusMap,
    edgeStatusMap,
    removedGhostEdges,
    counts: {
      addedNodes,
      changedNodes,
      removedNodes,
      addedEdges,
      changedEdges,
      removedEdges,
    },
  };
}
