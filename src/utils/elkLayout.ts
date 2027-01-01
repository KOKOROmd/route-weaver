import type { ElkExtendedEdge, ElkNode } from 'elkjs';
import type { AppFlowEdge, AppFlowNode } from '../types/flowchart';
import { getNodeDimensions } from './nodeDimensions';
import { resolveNodeOverlaps } from './autoLayout';

let elkPromise: Promise<InstanceType<typeof import('elkjs/lib/elk.bundled.js').default>> | null =
  null;

async function getElk() {
  if (!elkPromise) {
    elkPromise = import('elkjs/lib/elk.bundled.js').then(({ default: ELK }) => new ELK());
  }
  return elkPromise;
}

/**
 * ELK (Eclipse Layout Kernel) の layered アルゴリズムを用いて、
 * グループ枠（リンク済みレーン）の階層を保ったまま交差最小化レイアウトを計算する。
 */
export async function computeElkLayout(
  nodes: AppFlowNode[],
  edges: AppFlowEdge[],
  direction: 'TB' | 'LR' = 'TB'
): Promise<AppFlowNode[]> {
  const cardNodes = nodes.filter((n) => n.data.kind !== 'lane');
  if (cardNodes.length === 0) return nodes;

  const cardMap = new Map(cardNodes.map((n) => [n.id, n]));
  const elkDirection = direction === 'TB' ? 'DOWN' : 'RIGHT';

  // 自動追従ONのリンク済みレーンを抽出（各カードは最初の1つの枠にのみ所属させる）
  const assignedToLane = new Set<string>();
  const laneGroups: { lane: AppFlowNode; memberIds: string[] }[] = [];

  for (const n of nodes) {
    if (n.data.kind !== 'lane') continue;
    if (n.data.laneAutoFit === false) continue;
    const rawIds = n.data.laneLinkedNodeIds ?? [];
    const memberIds: string[] = [];
    for (const id of rawIds) {
      if (cardMap.has(id) && !assignedToLane.has(id)) {
        assignedToLane.add(id);
        memberIds.push(id);
      }
    }
    if (memberIds.length > 0) {
      laneGroups.push({ lane: n, memberIds });
    }
  }

  const toElkCard = (n: AppFlowNode): ElkNode => {
    const dim = getNodeDimensions(n);
    return {
      id: n.id,
      width: Math.round(dim.width),
      height: Math.round(dim.height),
    };
  };

  const rootChildren: ElkNode[] = [];

  for (const { lane, memberIds } of laneGroups) {
    rootChildren.push({
      id: lane.id,
      layoutOptions: {
        'elk.algorithm': 'layered',
        'elk.direction': elkDirection,
        'elk.padding': '[top=68,left=28,bottom=28,right=28]',
        'elk.spacing.nodeNode': '48',
        'elk.layered.spacing.nodeNodeBetweenLayers': '76',
        'elk.layered.crossingMinimization.strategy': 'LAYER_SWEEP',
      },
      children: memberIds.map((id) => toElkCard(cardMap.get(id)!)),
    });
  }

  for (const n of cardNodes) {
    if (!assignedToLane.has(n.id)) {
      rootChildren.push(toElkCard(n));
    }
  }

  const elkEdges: ElkExtendedEdge[] = edges
    .filter((e) => cardMap.has(e.source) && cardMap.has(e.target) && e.source !== e.target)
    .map((e) => ({
      id: e.id,
      sources: [e.source],
      targets: [e.target],
    }));

  const graph: ElkNode = {
    id: 'root',
    layoutOptions: {
      'elk.algorithm': 'layered',
      'elk.direction': elkDirection,
      'elk.hierarchyHandling': 'INCLUDE_CHILDREN',
      'elk.edgeRouting': 'ORTHOGONAL',
      'elk.spacing.nodeNode': '52',
      'elk.spacing.componentComponent': '84',
      'elk.layered.spacing.nodeNodeBetweenLayers': '88',
      'elk.layered.crossingMinimization.strategy': 'LAYER_SWEEP',
      'elk.layered.nodePlacement.strategy': 'BRANDES_KOEPF',
      'elk.layered.considerModelOrder.strategy': 'NODES_AND_EDGES',
    },
    children: rootChildren,
    edges: elkEdges,
  };

  const elk = await getElk();
  const layouted = await elk.layout(graph);

  const posMap = new Map<string, { x: number; y: number }>();
  const collectPositions = (node: ElkNode, offsetX: number, offsetY: number) => {
    for (const child of node.children ?? []) {
      const absX = offsetX + (child.x ?? 0);
      const absY = offsetY + (child.y ?? 0);
      if (cardMap.has(child.id)) {
        posMap.set(child.id, {
          x: Math.round(absX + 60),
          y: Math.round(absY + 60),
        });
      }
      if (child.children && child.children.length > 0) {
        collectPositions(child, absX, absY);
      }
    }
  };
  collectPositions(layouted, 0, 0);

  const updated = nodes.map((n) => {
    const pos = posMap.get(n.id);
    return pos ? { ...n, position: pos } : n;
  });

  return resolveNodeOverlaps(updated, edges);
}
