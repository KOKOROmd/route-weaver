import { useState } from 'react';
import { AlertTriangle, CheckCircle2 } from 'lucide-react';
import { useFlowStore } from '../../store/useFlowStore';
import { checkBoard, filterOutline, type OutlineFilter } from '../../utils/boardCheck';
import { NODE_KIND_META, UI_THEMES } from '../../utils/colors';

export function BoardInspectPanel({ inspect }: { inspect: boolean }) {
  const project = useFlowStore((s) => s.getActiveProject());
  const board = useFlowStore((s) => s.getActiveBoard());
  const jump = useFlowStore((s) => s.setActiveBoard);
  const uiTheme = useFlowStore((s) => s.uiTheme);
  const isLight = UI_THEMES[uiTheme].isLight;
  const showInspectMarkers = useFlowStore((s) => s.ui.showInspectMarkers);
  const setUi = useFlowStore((s) => s.setUi);

  const [filter, setFilter] = useState<OutlineFilter>('all');
  const nodes = filterOutline(board, inspect ? 'all' : filter);
  const result = inspect ? checkBoard(project, board.id) : null;

  const totalIssues = result
    ? (!result.hasEntry ? 1 : 0) +
      result.unreachable.length +
      result.deadEnd.length +
      result.noDestination.length +
      result.singleBranch.length
    : 0;

  const rows = (ids?: string[]) =>
    nodes
      .filter((n) => !ids || ids.includes(n.id))
      .map((n) => (
        <button
          key={n.id}
          type="button"
          className="block w-full truncate rounded-lg px-2 py-1.5 text-left hover:bg-indigo-400/15 transition"
          onClick={() => jump(board.id, n.id)}
        >
          <span className="mr-1.5 opacity-75">
            {NODE_KIND_META[n.data.kind].label.split(' ')[0]}
          </span>
          <span className="font-medium">{n.data.title || '無題'}</span>
        </button>
      ));

  return (
    <div className="min-h-0 flex-1 overflow-y-auto p-3 text-xs space-y-2.5">
      {result ? (
        <>
          <div
            className={`rounded-xl border p-2.5 space-y-2 ${
              isLight
                ? 'border-slate-200 bg-slate-50'
                : 'border-slate-800 bg-slate-950/70'
            }`}
          >
            {totalIssues === 0 ? (
              <div className="flex items-center gap-1.5 font-semibold text-emerald-500">
                <CheckCircle2 className="h-4 w-4 shrink-0" />
                <span>構造上の問題は見つかりませんでした</span>
              </div>
            ) : (
              <div className="flex items-center gap-1.5 font-semibold text-amber-500">
                <AlertTriangle className="h-4 w-4 shrink-0" />
                <span>{totalIssues}件の確認ポイント（カード上に表示中）</span>
              </div>
            )}

            <label className="flex items-center justify-between gap-2 cursor-pointer text-[11px] opacity-90">
              <span>他タブでもカード上に警告を表示</span>
              <input
                type="checkbox"
                checked={showInspectMarkers}
                onChange={(e) => setUi({ showInspectMarkers: e.target.checked })}
              />
            </label>
          </div>

          {!result.hasEntry && (
            <div className="rounded-lg border border-amber-500/40 bg-amber-500/10 px-2.5 py-2 text-[11px] font-semibold text-amber-500">
              開始（Start）ノードまたは他ボードからの流入がありません
            </div>
          )}

          {(
            [
              ['到達不能', result.unreachable],
              ['行き止まり', result.deadEnd],
              ['遷移先未設定', result.noDestination],
              ['分岐の選択肢不足（1つ以下）', result.singleBranch],
            ] as const
          ).map(([label, ids]) => (
            <div key={label}>
              <h3
                className={`mt-2 flex items-center justify-between border-b pb-1 font-bold ${
                  isLight ? 'border-slate-200' : 'border-slate-800'
                }`}
              >
                <span>{label}</span>
                <span
                  className={
                    ids.length > 0
                      ? 'rounded-full bg-amber-500/20 px-1.5 py-0.2 text-[10.5px] text-amber-500'
                      : 'text-[10.5px] opacity-50'
                  }
                >
                  {ids.length}件
                </span>
              </h3>
              {ids.length > 0 && <div className="mt-1 space-y-0.5">{rows(ids)}</div>}
            </div>
          ))}

          {result.flagUsage.length > 0 && (
            <div>
              <h3
                className={`mt-3 border-b pb-1 font-bold ${
                  isLight ? 'border-slate-200' : 'border-slate-800'
                }`}
              >
                フラグ使用状況（{result.flagUsage.length}種）
              </h3>
              {result.flagUsage.map((f) => (
                <div key={f.fieldId} className="mt-2">
                  <div className="flex items-center justify-between px-1 text-[11px] font-semibold">
                    <span className="truncate">{f.fieldName}</span>
                    <span
                      className={
                        f.totalCount <= 1
                          ? 'shrink-0 rounded bg-amber-500/20 px-1.5 py-0.5 text-[10px] text-amber-400'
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
        </>
      ) : (
        <>
          <select
            aria-label="目次の絞り込み"
            className="theme-surface mb-2 w-full rounded-lg border border-slate-700 bg-slate-900 p-2 text-slate-100 outline-none"
            value={filter}
            onChange={(e) => setFilter(e.target.value as OutlineFilter)}
          >
            <option value="all">すべて ({nodes.length})</option>
            {Object.entries(NODE_KIND_META)
              .filter(([kind]) => kind !== 'lane')
              .map(([kind, meta]) => (
                <option key={kind} value={kind}>
                  {meta.label}
                </option>
              ))}
            <option value="save">セーブあり</option>
            <option value="load">ロードあり</option>
          </select>
          <div className="space-y-0.5">{rows()}</div>
        </>
      )}
    </div>
  );
}
