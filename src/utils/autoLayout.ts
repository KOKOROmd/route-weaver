import type { AppFlowEdge, AppFlowNode } from '../types/flowchart';
import { hasLabel, labelAnchor, labelBlock, labelSize, placeLabel } from './edgeLabel';
import { computeLaneFitRect } from './laneSync';
import { getNodeDimensions } from './nodeDimensions';

export { getNodeDimensions };

/**
 * ノードの時間軸グループキーを抽出する。
 * 同じ時間軸を持つノード同士は同じキーになり、縦整列では同じ「行」、横整列では同じ「列」に配置される。
 */
export function extractTimeAxisKey(
  node: AppFlowNode,
  hasMultiplePhasesPerTime: boolean
): string | null {
  const t = (node.data.timeLabel ?? '').normalize('NFKC').trim().replace(/\s+/g, ' ');
  const p = (node.data.seasonOrPhase ?? '').normalize('NFKC').trim().replace(/\s+/g, ' ');

  if (t && p && hasMultiplePhasesPerTime) {
    return `tp:${p}__${t}`;
  }
  if (t) {
    return `t:${t}`;
  }
  if (p) {
    return `p:${p}`;
  }
  return null;
}

/**
 * 時間軸文字列（「春/夏/秋/冬」「第1話/第2話」「Turn 1/Turn 2」「残り3ターン」「朝/昼/夜」「10:00」など）を
 * 自然な時系列順に並べるためのヒューリスティックスコアを算出する。
 */
function parseChronoScore(timeLabel: string, seasonOrPhase: string): number {
  const combined = `${seasonOrPhase} ${timeLabel}`.normalize('NFKC').trim();
  if (!combined) return Number.POSITIVE_INFINITY;

  let score = 0;

  // 季節
  if (combined.includes('春')) score += 1000;
  else if (combined.includes('夏')) score += 2000;
  else if (combined.includes('秋')) score += 3000;
  else if (combined.includes('冬')) score += 4000;

  // 章・話数 (第1話, 2章, Ep.3 など)
  const epMatch = combined.match(/(?:第|Ep\.?|Episode\s*)(\d+)\s*(?:話|章|幕|回)?/i);
  if (epMatch) {
    score += Number(epMatch[1]) * 500;
  }

  // カウントダウン系 (残り3ターン > 残り2ターン > 残り1ターン)
  const remainMatch = combined.match(/残り\s*(\d+)/);
  if (remainMatch) {
    score += (100 - Number(remainMatch[1])) * 10;
  } else {
    // Turn / Round / 日目 / 時刻 / 一般数値
    const dayMatch = combined.match(/(\d+)\s*日目/);
    if (dayMatch) {
      score += Number(dayMatch[1]) * 50;
    }

    const turnMatch = combined.match(/(?:Turn|Round|T|ターン|ラウンド|ステップ)\s*(\d+)/i);
    if (turnMatch) {
      score += Number(turnMatch[1]) * 10;
    } else {
      const clockMatch = combined.match(/(\d{1,2}):(\d{2})/);
      if (clockMatch) {
        score += Number(clockMatch[1]) + Number(clockMatch[2]) / 60;
      } else {
        const genericNum = combined.match(/(\d+)/);
        if (genericNum) {
          score += Number(genericNum[1]) * 10;
        }
      }
    }
  }

  // 時間帯
  if (combined.includes('早朝') || combined.includes('夜明け')) score += 1;
  else if (combined.includes('朝') || combined.includes('午前')) score += 2;
  else if (combined.includes('昼') || combined.includes('正午')) score += 3;
  else if (combined.includes('午後')) score += 4;
  else if (combined.includes('夕')) score += 5;
  else if (combined.includes('深夜')) score += 7;
  else if (combined.includes('夜') && !combined.includes('夜明け')) score += 6;

  return score;
}

/**
 * グラフ内で startId から targetId へ到達可能か判定する（サイクル防止用）
 */
function canReach(
  startId: string,
  targetId: string,
  adj: Map<string, Set<string>>
): boolean {
  if (startId === targetId) return true;
  const visited = new Set<string>([startId]);
  const queue = [startId];
  while (queue.length > 0) {
    const curr = queue.shift()!;
    for (const nxt of adj.get(curr) ?? []) {
      if (nxt === targetId) return true;
      if (!visited.has(nxt)) {
        visited.add(nxt);
        queue.push(nxt);
      }
    }
  }
  return false;
}

/**
 * 時間軸同期 ＆ 被り完全防止の自動整列（縦整列 TB / 横整列 LR）
 * - 時間軸が同じノード同士は同じグループ（超ノード）に束ね、TBなら同じ「行（Y座標）」、LRなら同じ「列（X座標）」に揃える。
 * - 各ノードの実測／推定サイズをもとに各行の最大高さ・各列の最大幅を動的に積算し、重なりを100%防ぐ。
 */
export function computeAutoLayout(
  nodes: AppFlowNode[],
  edges: AppFlowEdge[],
  direction: 'TB' | 'LR' = 'TB'
): AppFlowNode[] {
  const cardNodes = nodes.filter((n) => n.data.kind !== 'lane');
  if (cardNodes.length === 0) return nodes;

  // 同じ timeLabel が複数の異なる seasonOrPhase で使われているか確認（例: 春の1日目 と 夏の1日目）
  const phasesByTime = new Map<string, Set<string>>();
  for (const n of cardNodes) {
    const t = (n.data.timeLabel ?? '').normalize('NFKC').trim().replace(/\s+/g, ' ');
    const p = (n.data.seasonOrPhase ?? '').normalize('NFKC').trim().replace(/\s+/g, ' ');
    if (t && p) {
      if (!phasesByTime.has(t)) phasesByTime.set(t, new Set());
      phasesByTime.get(t)!.add(p);
    }
  }
  const hasMultiplePhasesPerTime = Array.from(phasesByTime.values()).some(
    (set) => set.size > 1
  );

  // 1. 時間軸が同じノードを同じグループID（Super-Node）にまとめる
  const nodeToGroup = new Map<string, string>();
  const groupMembers = new Map<string, AppFlowNode[]>();
  const timedGroupMeta = new Map<
    string,
    { score: number; origMainCoord: number; label: string }
  >();

  for (const n of cardNodes) {
    const timeKey = extractTimeAxisKey(n, hasMultiplePhasesPerTime);
    const groupId = timeKey ? `timegroup_${timeKey}` : `single_${n.id}`;
    nodeToGroup.set(n.id, groupId);
    if (!groupMembers.has(groupId)) {
      groupMembers.set(groupId, []);
    }
    groupMembers.get(groupId)!.push(n);

    if (timeKey) {
      const score = parseChronoScore(n.data.timeLabel, n.data.seasonOrPhase);
      const mainCoord = direction === 'TB' ? n.position.y : n.position.x;
      const prev = timedGroupMeta.get(groupId);
      if (!prev) {
        timedGroupMeta.set(groupId, {
          score,
          origMainCoord: mainCoord,
          label: timeKey,
        });
      } else {
        timedGroupMeta.set(groupId, {
          score: Math.min(prev.score, score),
          origMainCoord: Math.min(prev.origMainCoord, mainCoord),
          label: timeKey,
        });
      }
    }
  }

  const allGroupIds = Array.from(groupMembers.keys());
  const groupAdj = new Map<string, Set<string>>();
  for (const gid of allGroupIds) {
    groupAdj.set(gid, new Set());
  }

  // 2. 実際のエッジをグループ間のDAGエッジに変換（サイクルを作るエッジはスキップ）
  const cardIdSet = new Set(cardNodes.map((n) => n.id));
  const validEdges = edges.filter(
    (e) => cardIdSet.has(e.source) && cardIdSet.has(e.target) && e.source !== e.target
  );

  for (const e of validEdges) {
    const gSrc = nodeToGroup.get(e.source)!;
    const gTgt = nodeToGroup.get(e.target)!;
    if (gSrc === gTgt) continue; // 同一時間軸内の接続は同じ行/列内の横並び順で表現する
    if (!canReach(gTgt, gSrc, groupAdj)) {
      groupAdj.get(gSrc)!.add(gTgt);
    }
  }

  // 3. 時間軸グループ同士を時系列順にも順序付け（並列ルートや未接続ノードも同じ時間軸順になるように）
  const sortedTimedGroups = Array.from(timedGroupMeta.entries())
    .sort((a, b) => {
      if (a[1].score !== b[1].score) return a[1].score - b[1].score;
      return a[1].origMainCoord - b[1].origMainCoord;
    })
    .map(([gid]) => gid);

  for (let i = 0; i < sortedTimedGroups.length - 1; i++) {
    const earlier = sortedTimedGroups[i];
    const later = sortedTimedGroups[i + 1];
    if (!canReach(later, earlier, groupAdj)) {
      groupAdj.get(earlier)!.add(later);
    }
  }

  // 4. トポロジカル最長パスで各グループのランク（段）を決定
  const inDegree = new Map<string, number>();
  for (const gid of allGroupIds) inDegree.set(gid, 0);
  for (const [, targets] of groupAdj) {
    for (const t of targets) {
      inDegree.set(t, (inDegree.get(t) ?? 0) + 1);
    }
  }

  const groupRank = new Map<string, number>();
  const queue: string[] = [];
  for (const gid of allGroupIds) {
    if ((inDegree.get(gid) ?? 0) === 0) {
      groupRank.set(gid, 0);
      queue.push(gid);
    }
  }

  while (queue.length > 0) {
    const curr = queue.shift()!;
    const r = groupRank.get(curr) ?? 0;
    for (const nxt of groupAdj.get(curr) ?? []) {
      const nextRank = Math.max(groupRank.get(nxt) ?? 0, r + 1);
      groupRank.set(nxt, nextRank);
      const rem = (inDegree.get(nxt) ?? 1) - 1;
      inDegree.set(nxt, rem);
      if (rem === 0) {
        queue.push(nxt);
      }
    }
  }

  for (const gid of allGroupIds) {
    if (!groupRank.has(gid)) groupRank.set(gid, 0);
  }

  // 5. ランク（行 または 列）ごとにノードを集約
  const layers = new Map<number, AppFlowNode[]>();
  for (const [gid, members] of groupMembers) {
    const r = groupRank.get(gid) ?? 0;
    if (!layers.has(r)) layers.set(r, []);
    layers.get(r)!.push(...members);
  }

  const sortedRanks = Array.from(layers.keys()).sort((a, b) => a - b);

  // 6. 各レイヤー内の並び順を決定（同一時間内のエッジ u -> v があれば u を左/上に、さらに親ノードの座標重心で交差最小化）
  const dimsMap = new Map<string, { width: number; height: number }>();
  for (const n of cardNodes) {
    dimsMap.set(n.id, getNodeDimensions(n));
  }

  const assignedCrossCenter = new Map<string, number>();
  const incomingByNode = new Map<string, string[]>();
  for (const n of cardNodes) incomingByNode.set(n.id, []);
  for (const e of validEdges) {
    incomingByNode.get(e.target)!.push(e.source);
  }

  const START_X = 80;
  const START_Y = 80;
  let sourceSpan = 0;
  let targetSpan = 0;
  for (const edge of validEdges) {
    if (!hasLabel(edge.label)) continue;
    const size = labelBlock(edge, edges);
    const span = direction === 'TB' ? size.h : size.w;
    if (labelAnchor(edge, edges) === 'source') sourceSpan = Math.max(sourceSpan, 20 + span);
    else targetSpan = Math.max(targetSpan, 26 + span);
  }
  const MAIN_AXIS_GAP = Math.max(84, sourceSpan + targetSpan + 36);
  const CROSS_AXIS_GAP = 48; // 同一行・同一列内の隣り合うカード間の余白

  // まず各レイヤーのノード順序とレイヤー総幅（または総高さ）を計算
  const orderedLayers: AppFlowNode[][] = [];
  let maxLayerCrossSpan = 0;

  for (const rank of sortedRanks) {
    const layerNodes = [...layers.get(rank)!];
    const layerSet = new Set(layerNodes.map((n) => n.id));

    // 重心（親のXまたはY平均、なければ現在座標）を計算
    const desiredOrderScore = new Map<string, number>();
    for (const n of layerNodes) {
      const parentsWithPos = (incomingByNode.get(n.id) ?? []).filter((pid) =>
        assignedCrossCenter.has(pid)
      );
      if (parentsWithPos.length > 0) {
        const avg =
          parentsWithPos.reduce(
            (acc, pid) => acc + (assignedCrossCenter.get(pid) ?? 0),
            0
          ) / parentsWithPos.length;
        desiredOrderScore.set(n.id, avg);
      } else {
        desiredOrderScore.set(
          n.id,
          direction === 'TB' ? n.position.x : n.position.y
        );
      }
    }

    // 同一レイヤー内エッジ (u -> v) を尊重しつつ重心順にトポロジカルソート
    const intraInDeg = new Map<string, number>();
    const intraAdj = new Map<string, string[]>();
    for (const n of layerNodes) {
      intraInDeg.set(n.id, 0);
      intraAdj.set(n.id, []);
    }
    for (const e of validEdges) {
      if (layerSet.has(e.source) && layerSet.has(e.target)) {
        intraAdj.get(e.source)!.push(e.target);
        intraInDeg.set(e.target, (intraInDeg.get(e.target) ?? 0) + 1);
      }
    }

    const sortedLayer: AppFlowNode[] = [];
    const ready = layerNodes.filter((n) => (intraInDeg.get(n.id) ?? 0) === 0);
    const placed = new Set<string>();

    while (ready.length > 0) {
      ready.sort(
        (a, b) =>
          (desiredOrderScore.get(a.id) ?? 0) - (desiredOrderScore.get(b.id) ?? 0)
      );
      const pick = ready.shift()!;
      if (placed.has(pick.id)) continue;
      placed.add(pick.id);
      sortedLayer.push(pick);

      for (const nxtId of intraAdj.get(pick.id) ?? []) {
        const rem = (intraInDeg.get(nxtId) ?? 1) - 1;
        intraInDeg.set(nxtId, rem);
        if (rem === 0) {
          const nxtNode = layerNodes.find((x) => x.id === nxtId);
          if (nxtNode) ready.push(nxtNode);
        }
      }
    }

    // 万一同一時間内で双方向ループがあった場合の残りノードを追加
    for (const n of layerNodes) {
      if (!placed.has(n.id)) sortedLayer.push(n);
    }

    // 仮の横中心を記録して次レイヤーの交差削減に使う
    let cursor = 0;
    for (const n of sortedLayer) {
      const dim = dimsMap.get(n.id)!;
      const span = direction === 'TB' ? dim.width : dim.height;
      assignedCrossCenter.set(n.id, cursor + span / 2);
      cursor += span + CROSS_AXIS_GAP;
    }
    const totalSpan = Math.max(0, cursor - CROSS_AXIS_GAP);
    if (totalSpan > maxLayerCrossSpan) {
      maxLayerCrossSpan = totalSpan;
    }

    orderedLayers.push(sortedLayer);
  }

  // 7. 実サイズに基づいて絶対に重ならない最終 (x, y) 座標を割り当て
  const newPositions = new Map<string, { x: number; y: number }>();
  let mainCursor = direction === 'TB' ? START_Y : START_X;

  for (const layerNodes of orderedLayers) {
    const layerCrossSpan = layerNodes.reduce((sum, n, idx) => {
      const dim = dimsMap.get(n.id)!;
      const span = direction === 'TB' ? dim.width : dim.height;
      return sum + span + (idx > 0 ? CROSS_AXIS_GAP : 0);
    }, 0);

    // 最大幅（または最大高さ）の中央に揃えて美しく配置
    let crossCursor =
      (direction === 'TB' ? START_X : START_Y) +
      Math.max(0, (maxLayerCrossSpan - layerCrossSpan) / 2);

    let maxMainThickness = 0;

    for (const n of layerNodes) {
      const dim = dimsMap.get(n.id)!;
      if (direction === 'TB') {
        // 縦整列：同じレイヤー（同じ時間軸）のノードはすべて同じ Y 座標（同じ行）に揃う！
        newPositions.set(n.id, {
          x: Math.round(crossCursor),
          y: Math.round(mainCursor),
        });
        crossCursor += dim.width + CROSS_AXIS_GAP;
        if (dim.height > maxMainThickness) maxMainThickness = dim.height;
      } else {
        // 横整列：同じレイヤー（同じ時間軸）のノードはすべて同じ X 座標（同じ列）に揃う！
        newPositions.set(n.id, {
          x: Math.round(mainCursor),
          y: Math.round(crossCursor),
        });
        crossCursor += dim.height + CROSS_AXIS_GAP;
        if (dim.width > maxMainThickness) maxMainThickness = dim.width;
      }
    }

    mainCursor += maxMainThickness + MAIN_AXIS_GAP;
  }

  const result = nodes.map((n) => {
    const pos = newPositions.get(n.id);
    if (!pos) return n;
    return {
      ...n,
      position: pos,
    };
  });
  return resolveNodeOverlaps(result, edges);
}

type NodeMap = Map<string, AppFlowNode>;

export function resolveEdgeHandles(edge: AppFlowEdge, nodeMap: NodeMap, edges: AppFlowEdge[]) {
  const { sourceHandle, targetHandle } = edge;
  const src = nodeMap.get(edge.source);
  const tgt = nodeMap.get(edge.target);
  if (sourceHandle || targetHandle || !src || !tgt) return { sourceHandle, targetHandle };

  const dx = tgt.position.x - src.position.x;
  const dy = tgt.position.y - src.position.y;
  const horizontal = Math.abs(dx) > 90 && Math.abs(dx) > Math.abs(dy) * 1.15;
  if (edges.some(e => e.source === edge.target && e.target === edge.source)) {
    if (horizontal && dx < 0) return { sourceHandle: 'bottom', targetHandle: 'bottom' };
    if (!horizontal && dy < 0) return { sourceHandle: 'right', targetHandle: 'right' };
  }
  if (horizontal && dx > 0) {
    const outgoing = edges.filter(e => e.source === src.id);
    const bottom = src.position.y + getNodeDimensions(src).height;
    if (new Set(outgoing.map(e => e.target)).size < 2 || !outgoing.every(e => (nodeMap.get(e.target)?.position.y ?? -Infinity) > bottom)) {
      return { sourceHandle: 'right', targetHandle: 'left' };
    }
  }
  return { sourceHandle: 'bottom', targetHandle: 'top' };
}

export function getEdgeLabelRect(edge: AppFlowEdge, nodeMap: NodeMap, edges: AppFlowEdge[]) {
  const src = nodeMap.get(edge.source);
  const tgt = nodeMap.get(edge.target);
  if (!src || !tgt || !hasLabel(edge.label)) return null;
  const handles = resolveEdgeHandles(edge, nodeMap, edges);
  const sourceSide = handles.sourceHandle || 'bottom';
  const targetSide = handles.targetHandle || 'top';
  const a = getNodeDimensions(src);
  const b = getNodeDimensions(tgt);
  const anchor = labelAnchor(edge, edges);
  if (!anchor) return null;
  const size = labelSize(String(edge.label));
  const block = labelBlock(edge, edges);
  const point = placeLabel({
    sx: src.position.x + (sourceSide === 'right' ? a.width + 7 : a.width / 2),
    sy: src.position.y + (sourceSide === 'bottom' ? a.height + 7 : a.height / 2),
    tx: tgt.position.x + (targetSide === 'left' ? -7 : b.width / 2),
    ty: tgt.position.y + (targetSide === 'top' ? -7 : b.height / 2),
    sourceSide, targetSide, anchor, size: block,
    sourceSize: a,
  });
  if (!point) return null;
  return {
    x: point.labelX - size.w / 2, y: point.labelY + block.dy - size.h / 2,
    ...size, ownerId: edge[anchor],
  };
}

/**
 * 現在の自由配置を保ったまま、ノード同士およびリンク済み枠（レーン）同士・
 * 枠と枠外ノードの重なり（被り）を解消する関数
 */
export function resolveNodeOverlaps(
  nodes: AppFlowNode[],
  edges: AppFlowEdge[] = [],
  padding = 36
): AppFlowNode[] {
  const cardNodes = nodes.filter((n) => n.data.kind !== 'lane');
  if (cardNodes.length <= 1) return nodes;

  const bodies = cardNodes.map(n => ({ ...n, position: { ...n.position } }));
  const nodeMap = new Map(bodies.map(n => [n.id, n]));
  const sizes = bodies.map(getNodeDimensions);

  // 自動追従ONのリンク済み枠（レーン）を抽出
  const linkedLanes = nodes
    .filter(
      (n) =>
        n.data.kind === 'lane' &&
        n.data.laneAutoFit !== false &&
        (n.data.laneLinkedNodeIds?.length ?? 0) > 0
    )
    .map((lane) => {
      const seen = new Set<string>();
      const memberIds: string[] = [];
      for (const id of lane.data.laneLinkedNodeIds ?? []) {
        if (!seen.has(id) && nodeMap.has(id)) {
          seen.add(id);
          memberIds.push(id);
        }
      }
      return { lane, memberIds, memberSet: new Set(memberIds) };
    })
    .filter((entry) => entry.memberIds.length > 0);

  const linkedCardIds = new Set<string>();
  for (const entry of linkedLanes) {
    for (const id of entry.memberIds) linkedCardIds.add(id);
  }

  const hasSharedMember = (a: Set<string>, b: Set<string>) => {
    for (const id of a) {
      if (b.has(id)) return true;
    }
    return false;
  };

  for (let iter = 0; iter < 300; iter++) {
    const boxes = bodies.map(({ id, position }, i) => ({
      id, position, ...position, w: sizes[i].width, h: sizes[i].height,
    }));
    const byId = new Map(boxes.map(box => [box.id, box]));
    const edgeLabelEntries: {
      edge: AppFlowEdge;
      rect: NonNullable<ReturnType<typeof getEdgeLabelRect>>;
    }[] = [];

    for (const edge of edges) {
      const rect = getEdgeLabelRect(edge, nodeMap, edges);
      if (!rect) continue;
      edgeLabelEntries.push({ edge, rect });
      const box = byId.get(rect.ownerId)!;
      const right = Math.max(box.x + box.w, rect.x + rect.w);
      const bottom = Math.max(box.y + box.h, rect.y + rect.h);
      box.x = Math.min(box.x, rect.x);
      box.y = Math.min(box.y, rect.y);
      box.w = right - box.x;
      box.h = bottom - box.y;
    }
    let moved = false;

    // 1. カードノード同士の重なり解消
    for (let i = 0; i < boxes.length; i++) {
      for (let j = i + 1; j < boxes.length; j++) {
        const a = boxes[i];
        const b = boxes[j];

        const acx = a.x + a.w / 2;
        const acy = a.y + a.h / 2;
        const bcx = b.x + b.w / 2;
        const bcy = b.y + b.h / 2;

        let dx = bcx - acx;
        let dy = bcy - acy;

        // 完全に同座標で重なっている場合の決定論的オフセット
        if (Math.abs(dx) < 0.5 && Math.abs(dy) < 0.5) {
          dx = (j - i) * 4;
          dy = 1;
        }

        const reqHalfW = (a.w + b.w) / 2 + padding;
        const reqHalfH = (a.h + b.h) / 2 + padding;

        const overlapX = reqHalfW - Math.abs(dx);
        const overlapY = reqHalfH - Math.abs(dy);

        if (overlapX > 0 && overlapY > 0) {
          moved = true;
          // ほぼ同じ行（Y差が小さい）なら横方向に押し広げ、同じ列（X差が小さい）なら縦方向に押し広げて整列感を維持
          if (overlapX <= overlapY || Math.abs(a.position.y - b.position.y) < 24) {
            const push = overlapX / 2 + 0.5;
            const sign = dx >= 0 ? 1 : -1;
            a.x -= sign * push;
            b.x += sign * push;
            a.position.x -= sign * push;
            b.position.x += sign * push;
          } else {
            const push = overlapY / 2 + 0.5;
            const sign = dy >= 0 ? 1 : -1;
            a.y -= sign * push;
            b.y += sign * push;
            a.position.y -= sign * push;
            b.position.y += sign * push;
          }
        }
      }
    }

    // 2. リンク済み枠同士、およびリンク済み枠と枠外カードの重なり解消
    if (linkedLanes.length > 0) {
      interface GroupBox {
        kind: 'lane' | 'card';
        memberIds: string[];
        memberSet: Set<string>;
        x: number;
        y: number;
        w: number;
        h: number;
      }

      const entities: GroupBox[] = [];

      for (const entry of linkedLanes) {
        const members = entry.memberIds.map((id) => nodeMap.get(id)!);
        const rect = computeLaneFitRect(entry.lane, members);
        if (!rect) continue;

        let x = rect.x;
        let y = rect.y;
        let right = rect.x + rect.width;
        let bottom = rect.y + rect.height;

        // 枠内外をつなぐエッジのラベルが枠の外側に飛び出す場合も衝突領域に含める
        for (const { edge, rect: labelRect } of edgeLabelEntries) {
          if (!entry.memberSet.has(labelRect.ownerId)) continue;
          const otherId = labelRect.ownerId === edge.source ? edge.target : edge.source;
          if (entry.memberSet.has(otherId)) continue;
          x = Math.min(x, labelRect.x);
          y = Math.min(y, labelRect.y);
          right = Math.max(right, labelRect.x + labelRect.w);
          bottom = Math.max(bottom, labelRect.y + labelRect.h);
        }

        entities.push({
          kind: 'lane',
          memberIds: entry.memberIds,
          memberSet: entry.memberSet,
          x,
          y,
          w: right - x,
          h: bottom - y,
        });
      }

      for (const box of boxes) {
        if (linkedCardIds.has(box.id)) continue;
        entities.push({
          kind: 'card',
          memberIds: [box.id],
          memberSet: new Set([box.id]),
          x: box.x,
          y: box.y,
          w: box.w,
          h: box.h,
        });
      }

      for (let i = 0; i < entities.length; i++) {
        for (let j = i + 1; j < entities.length; j++) {
          const a = entities[i];
          const b = entities[j];
          // 枠外カード同士は上のステップで処理済み
          if (a.kind === 'card' && b.kind === 'card') continue;
          // 同じカードを共有する枠同士は引き離せないためスキップ
          if (hasSharedMember(a.memberSet, b.memberSet)) continue;

          const acx = a.x + a.w / 2;
          const acy = a.y + a.h / 2;
          const bcx = b.x + b.w / 2;
          const bcy = b.y + b.h / 2;

          let dx = bcx - acx;
          let dy = bcy - acy;

          if (Math.abs(dx) < 0.5 && Math.abs(dy) < 0.5) {
            dx = (j - i) * 4;
            dy = 1;
          }

          const reqHalfW = (a.w + b.w) / 2 + padding;
          const reqHalfH = (a.h + b.h) / 2 + padding;

          const overlapX = reqHalfW - Math.abs(dx);
          const overlapY = reqHalfH - Math.abs(dy);

          if (overlapX > 0 && overlapY > 0) {
            moved = true;
            if (overlapX <= overlapY) {
              const push = overlapX / 2 + 0.5;
              const sign = dx >= 0 ? 1 : -1;
              a.x -= sign * push;
              b.x += sign * push;
              for (const id of a.memberIds) nodeMap.get(id)!.position.x -= sign * push;
              for (const id of b.memberIds) nodeMap.get(id)!.position.x += sign * push;
            } else {
              const push = overlapY / 2 + 0.5;
              const sign = dy >= 0 ? 1 : -1;
              a.y -= sign * push;
              b.y += sign * push;
              for (const id of a.memberIds) nodeMap.get(id)!.position.y -= sign * push;
              for (const id of b.memberIds) nodeMap.get(id)!.position.y += sign * push;
            }
          }
        }
      }
    }

    if (!moved) {
      if (iter === 0) return nodes;
      break;
    }
  }

  // 左上座標が極端なマイナスに行かないようシフト補正（リンク済み枠の左端・上端も考慮）
  let minX = Math.min(...bodies.map((b) => b.position.x));
  let minY = Math.min(...bodies.map((b) => b.position.y));
  for (const entry of linkedLanes) {
    const members = entry.memberIds.map((id) => nodeMap.get(id)!);
    const rect = computeLaneFitRect(entry.lane, members);
    if (rect) {
      minX = Math.min(minX, rect.x);
      minY = Math.min(minY, rect.y);
    }
  }
  const shiftX = minX < 40 ? 40 - minX : 0;
  const shiftY = minY < 40 ? 40 - minY : 0;

  const posMap = new Map(
    bodies.map((b) => [
      b.id,
      { x: Math.round(b.position.x + shiftX), y: Math.round(b.position.y + shiftY) },
    ])
  );

  return nodes.map((n) => {
    const pos = posMap.get(n.id);
    return pos ? { ...n, position: pos } : n;
  });
}
