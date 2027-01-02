import { useLayoutEffect, useRef } from 'react';
import { useReactFlow } from '@xyflow/react';
import { useFlowStore } from '../../store/useFlowStore';
import { useDismiss } from '../common/useDismiss';
import { NODE_KIND_META } from '../../utils/colors';

export type MenuTarget = { x: number; y: number; type: 'pane' | 'node' | 'edge' | 'selection'; id: string };

export function ContextMenu({ menu, selected, close }: {
  menu: MenuTarget; selected: string[]; close: () => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  useDismiss(ref, close);
  useLayoutEffect(() => {
    const el = ref.current!;
    el.style.left = Math.max(0, Math.min(menu.x, window.innerWidth - el.offsetWidth)) + 'px';
    el.style.top = Math.max(0, Math.min(menu.y, window.innerHeight - el.offsetHeight)) + 'px';
  }, [menu, selected]);
  const { screenToFlowPosition, fitView } = useReactFlow();
  const { type, id } = menu;
  const s = useFlowStore.getState();
  const activeBoard = s.getActiveBoard();
  const node = activeBoard.nodes.find(n => n.id === id);
  const edge = type === 'edge' ? activeBoard.edges.find(e => e.id === id) : undefined;
  const hasEdgeLabelOffset = Boolean(edge?.data?.labelOffsetX || edge?.data?.labelOffsetY);
  const lane = type === 'node' && node?.data.kind === 'lane';
  const ids = type === 'selection' ? selected : id;
  const pos = () => screenToFlowPosition({ x: menu.x, y: menu.y });
  const item = (label: string, run: () => void) => (
    <button key={label} className="block w-full rounded px-3 py-2 text-left hover:bg-slate-800"
      onClick={() => { close(); run(); }}>{label}</button>
  );
  return (
    <div ref={ref} className="theme-surface fixed z-50 max-h-screen max-w-full overflow-auto rounded-lg border border-slate-700 bg-slate-900 p-1 text-xs text-slate-100 shadow-xl"
      onContextMenu={e => e.preventDefault()}>
      {(type === 'pane' || lane) && <>
        {(['scene', 'branch', 'condition', 'note'] as const).map(kind =>
          item(NODE_KIND_META[kind].label.split(' ')[0] + 'を追加', () => s.addNode(kind, pos())))}
        {s.clipboard && item('貼り付け', () => s.pasteClipboard(pos()))}
        {item('全体表示', () => fitView({ padding: 0.12, minZoom: 0.05 }))}
      </>}
      {type === 'node' && node && !lane && <>
        {!node.data.spoilerMasked && !node.data.branchCollapsed && <>
          {item('下へ追加', () => s.addConnectedChild(id, 'down'))}
          {item('分岐追加', () => s.addBranchPair(id, 'down'))}
        </>}
        {item('接続開始', () => s.startConnectFromNode(id))}
      </>}
      {(type === 'node' || type === 'selection') && <>
        {type === 'selection' && item('枠で囲む', () => s.wrapInLane(selected))}
        {item('複製', () => s.duplicateNode(ids))}
        {item('コピー', () => s.copyNodes(typeof ids === 'string' ? [ids] : ids))}
        {type === 'selection' && item('選択解除', () => s.clearAllSelection())}
        {item('削除', () => s.deleteNode(ids))}
      </>}
      {type === 'edge' && <>
        {item('ラベル編集', () => useFlowStore.setState({ editingEdgeId: id }))}
        {hasEdgeLabelOffset && item('ラベル位置をリセット', () => s.updateEdgeProps(id, { labelOffsetX: 0, labelOffsetY: 0 }))}
        {item('中間にノード挿入', () => s.insertNodeOnEdge(id))}
        {item('向き反転', () => s.reverseEdge(id))}
        {item('削除', () => s.deleteEdge(id))}
      </>}
    </div>
  );
}
