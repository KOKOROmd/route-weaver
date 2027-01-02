import type { AppFlowNode } from '../types/flowchart';
import { getNodeDimensions } from './nodeDimensions';

export interface SmartGuideLine {
  orientation: 'vertical' | 'horizontal';
  pos: number;
  from: number;
  to: number;
}

export interface SmartSnapResult {
  position: { x: number; y: number };
  guides: SmartGuideLine[];
}

const GRID_SIZE = 15;
const SNAP_THRESHOLD = 7;

export function snapToGridValue(v: number): number {
  return Math.round(v / GRID_SIZE) * GRID_SIZE;
}

/**
 * 単一カードノードのドラッグ中、他の可視カードの左端・中央・右端 / 上端・中央・下端と
 * 閾値以内に近づいたら吸着座標とスマートガイド線を返す。ヒットしない軸は15pxグリッドへ丸める。
 */
export function computeSmartGuides(
  movingNode: AppFlowNode,
  candidatePos: { x: number; y: number },
  allNodes: AppFlowNode[],
  disableSmartSnap = false
): SmartSnapResult {
  if (disableSmartSnap) {
    return {
      position: {
        x: Math.round(candidatePos.x),
        y: Math.round(candidatePos.y),
      },
      guides: [],
    };
  }

  if (movingNode.data.kind === 'lane') {
    return {
      position: {
        x: snapToGridValue(candidatePos.x),
        y: snapToGridValue(candidatePos.y),
      },
      guides: [],
    };
  }

  const movingSize = {
    width: movingNode.measured?.width ?? getNodeDimensions(movingNode).width,
    height: movingNode.measured?.height ?? getNodeDimensions(movingNode).height,
  };

  const peers = allNodes.filter(
    (n) =>
      n.id !== movingNode.id &&
      !n.hidden &&
      !n.selected &&
      n.data.kind !== 'lane'
  );

  if (peers.length === 0) {
    return {
      position: {
        x: snapToGridValue(candidatePos.x),
        y: snapToGridValue(candidatePos.y),
      },
      guides: [],
    };
  }

  const movingAnchorsX = [
    { offset: 0, kind: 'start' as const },
    { offset: movingSize.width / 2, kind: 'center' as const },
    { offset: movingSize.width, kind: 'end' as const },
  ];
  const movingAnchorsY = [
    { offset: 0, kind: 'start' as const },
    { offset: movingSize.height / 2, kind: 'center' as const },
    { offset: movingSize.height, kind: 'end' as const },
  ];

  let bestDiffX: number | null = null;
  let bestGuideX: number | null = null;
  let bestDiffY: number | null = null;
  let bestGuideY: number | null = null;

  const peerBoxes = peers.map((p) => {
    const dim = getNodeDimensions(p);
    const w = p.measured?.width ?? dim.width;
    const h = p.measured?.height ?? dim.height;
    return {
      x: p.position.x,
      y: p.position.y,
      w,
      h,
      anchorsX: {
        start: p.position.x,
        center: p.position.x + w / 2,
        end: p.position.x + w,
      },
      anchorsY: {
        start: p.position.y,
        center: p.position.y + h / 2,
        end: p.position.y + h,
      },
    };
  });

  for (const peer of peerBoxes) {
    for (const ma of movingAnchorsX) {
      const targetVal = peer.anchorsX[ma.kind];
      const currentVal = candidatePos.x + ma.offset;
      const diff = targetVal - currentVal;
      if (
        Math.abs(diff) <= SNAP_THRESHOLD &&
        (bestDiffX === null || Math.abs(diff) < Math.abs(bestDiffX))
      ) {
        bestDiffX = diff;
        bestGuideX = targetVal;
      }
    }

    for (const ma of movingAnchorsY) {
      const targetVal = peer.anchorsY[ma.kind];
      const currentVal = candidatePos.y + ma.offset;
      const diff = targetVal - currentVal;
      if (
        Math.abs(diff) <= SNAP_THRESHOLD &&
        (bestDiffY === null || Math.abs(diff) < Math.abs(bestDiffY))
      ) {
        bestDiffY = diff;
        bestGuideY = targetVal;
      }
    }
  }

  const finalX =
    bestDiffX !== null
      ? Math.round(candidatePos.x + bestDiffX)
      : snapToGridValue(candidatePos.x);
  const finalY =
    bestDiffY !== null
      ? Math.round(candidatePos.y + bestDiffY)
      : snapToGridValue(candidatePos.y);

  const guides: SmartGuideLine[] = [];

  if (bestGuideX !== null && bestDiffX !== null) {
    let minY = finalY;
    let maxY = finalY + movingSize.height;
    for (const peer of peerBoxes) {
      if (
        Math.abs(peer.anchorsX.start - bestGuideX) <= 1.5 ||
        Math.abs(peer.anchorsX.center - bestGuideX) <= 1.5 ||
        Math.abs(peer.anchorsX.end - bestGuideX) <= 1.5
      ) {
        minY = Math.min(minY, peer.y);
        maxY = Math.max(maxY, peer.y + peer.h);
      }
    }
    guides.push({
      orientation: 'vertical',
      pos: bestGuideX,
      from: minY - 24,
      to: maxY + 24,
    });
  }

  if (bestGuideY !== null && bestDiffY !== null) {
    let minX = finalX;
    let maxX = finalX + movingSize.width;
    for (const peer of peerBoxes) {
      if (
        Math.abs(peer.anchorsY.start - bestGuideY) <= 1.5 ||
        Math.abs(peer.anchorsY.center - bestGuideY) <= 1.5 ||
        Math.abs(peer.anchorsY.end - bestGuideY) <= 1.5
      ) {
        minX = Math.min(minX, peer.x);
        maxX = Math.max(maxX, peer.x + peer.w);
      }
    }
    guides.push({
      orientation: 'horizontal',
      pos: bestGuideY,
      from: minX - 24,
      to: maxX + 24,
    });
  }

  return {
    position: { x: finalX, y: finalY },
    guides,
  };
}
