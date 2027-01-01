import { useState } from 'react';
import { useFlowStore } from '../../store/useFlowStore';
import { checkBoard, filterOutline, type OutlineFilter } from '../../utils/boardCheck';
import { NODE_KIND_META } from '../../utils/colors';

export function BoardInspectPanel({ inspect }: { inspect: boolean }) {
  const project = useFlowStore(s => s.getActiveProject());
  const board = useFlowStore(s => s.getActiveBoard());
  const jump = useFlowStore(s => s.setActiveBoard);
  const [filter, setFilter] = useState<OutlineFilter>('all');
  const nodes = filterOutline(board, inspect ? 'all' : filter);
  const result = inspect && checkBoard(project, board.id);
  const rows = (ids?: string[]) => nodes.filter(n => !ids || ids.includes(n.id)).map(n => (
    <button key={n.id} className="block w-full truncate rounded px-2 py-2 text-left hover:bg-indigo-400/15"
      onClick={() => jump(board.id, n.id)}>
      <span className="mr-2 opacity-75">{NODE_KIND_META[n.data.kind].label.split(' ')[0]}</span>
      {n.data.title || '無題'}
    </button>
  ));
  return (
    <div className="min-h-0 flex-1 overflow-y-auto p-3 text-xs">
      {result ? <>
        {!result.hasEntry && <p>開始ノードがありません</p>}
        {([
          ['到達不能', result.unreachable],
          ['行き止まり', result.deadEnd],
          ['遷移先未設定', result.noDestination],
          ['分岐の選択肢不足（1つ以下）', result.singleBranch],
        ] as const)
          .map(([label, ids]) => <div key={label}>
            <h3 className="mt-3 border-b pb-1 font-bold">{label}（{ids.length}件）</h3>
            {rows(ids)}
          </div>)}
        {result.flagUsage.length > 0 && (
          <div>
            <h3 className="mt-3 border-b pb-1 font-bold">
              フラグ使用状況（{result.flagUsage.length}種）
            </h3>
            {result.flagUsage.map((f) => (
              <div key={f.fieldId} className="mt-2">
                <div className="flex items-center justify-between px-1 text-[11px] font-semibold">
                  <span className="truncate">{f.fieldName}</span>
                  <span
                    className={
                      f.totalCount <= 1
                        ? 'shrink-0 rounded bg-amber-500/20 px-1.5 py-0.5 text-[10px] text-amber-300'
                        : 'shrink-0 opacity-70'
                    }
                    title={
                      f.totalCount <= 1
                        ? '全ボードで1箇所のみON（未回収の可能性があります）'
                        : `全ボードで${f.totalCount}箇所で使用`
                    }
                  >
                    {f.totalCount <= 1 ? '1箇所のみ' : `${f.totalCount}箇所`}
                  </span>
                </div>
                {rows(f.boardNodeIds)}
              </div>
            ))}
          </div>
        )}
      </> : <>
        <select aria-label="目次の絞り込み" className="theme-surface mb-2 w-full rounded border bg-slate-900 p-2 text-slate-100"
          value={filter} onChange={e => setFilter(e.target.value as OutlineFilter)}>
          <option value="all">すべて</option>
          {Object.entries(NODE_KIND_META).filter(([kind]) => kind !== 'lane').map(([kind, meta]) =>
            <option key={kind} value={kind}>{meta.label}</option>)}
          <option value="save">セーブあり</option>
          <option value="load">ロードあり</option>
        </select>
        {rows()}
      </>}
    </div>
  );
}
