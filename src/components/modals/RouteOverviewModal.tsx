import { ReactFlow, ReactFlowProvider } from '@xyflow/react';
import { layoutOverview } from '../../utils/overviewLayout';
import { applySpoilers } from '../../utils/spoiler';
import React, { useMemo } from 'react';
import { X, Network, ArrowRight, ExternalLink, MapPin, Clock } from 'lucide-react';
import { useFlowStore } from '../../store/useFlowStore';
import { ACCENT_COLORS } from '../../utils/colors';

interface RouteOverviewModalProps {
  onClose: () => void;
}

export const RouteOverviewModal: React.FC<RouteOverviewModalProps> = ({
  onClose,
}) => {
  const project = useFlowStore((s) =>
    s.projects.find((p) => p.id === s.activeProjectId) ?? s.projects[0]
  );
  const setActiveBoard = useFlowStore((s) => s.setActiveBoard);

  const [diagram, setDiagram] = React.useState(false);
  const boards = useMemo(() => project.boards.map(applySpoilers), [project.boards]);
  const graph = useMemo(() => layoutOverview(boards), [boards]);

  // 全ボード間のリンク関係を抽出
  const relations = useMemo(() => {
    const links: {
      fromBoardId: string;
      fromBoardName: string;
      fromNodeId: string;
      fromNodeTitle: string;
      toBoardId: string;
      toBoardName: string;
      toNodeId?: string;
      toNodeTitle?: string;
    }[] = [];


    for (const b of boards) {
      for (const n of b.nodes) {
        if (!n.data.linkedBoardId) continue;
        const targetB = boards.find((tb) => tb.id === n.data.linkedBoardId);
        if (!targetB) continue;
        const targetN = n.data.linkedNodeId
          ? targetB.nodes.find((tn) => tn.id === n.data.linkedNodeId)
          : undefined;
        links.push({
          fromBoardId: b.id,
          fromBoardName: b.name,
          fromNodeId: n.id,
          fromNodeTitle: n.data.title,
          toBoardId: targetB.id,
          toBoardName: targetB.name,
          toNodeId: targetN?.id,
          toNodeTitle: targetN?.data.title,
        });
      }
    }
    return links;
  }, [boards]);

  return (
    <div
      data-modal-open="true"
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="theme-surface flex max-h-[88vh] w-full max-w-4xl flex-col rounded-2xl border border-slate-700 bg-slate-900 shadow-2xl"
      >
        <div className="flex items-center justify-between border-b border-slate-800 px-5 py-3.5">
          <div className="flex items-center gap-2">
            <Network className="h-5 w-5 text-violet-400" />
            <div>
              <h2 className="text-base font-bold text-slate-50">
                全体ルート・話数 構造マップ
              </h2>
              <p className="text-xs text-slate-400">
                プロジェクト内の全フローチャート一覧と、ルート間の分岐・接続関係を一目で確認できます
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-slate-50"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex gap-2 px-5 pt-3 text-xs">
          {['リスト表示', '構造図表示'].map((label, i) => (
            <button key={label} aria-pressed={diagram === Boolean(i)} onClick={() => setDiagram(Boolean(i))}
              className="rounded border px-3 py-1 aria-pressed:bg-indigo-600 aria-pressed:text-white">{label}</button>
          ))}
        </div>
        {diagram ? <div className="h-[55vh]">
          <ReactFlowProvider>
            <ReactFlow {...graph} nodesDraggable={false} nodesConnectable={false} elementsSelectable={false}
              deleteKeyCode={null} fitView minZoom={0.05}
              onNodeClick={(_, n) => { setActiveBoard(n.id); onClose(); }} />
          </ReactFlowProvider>
        </div> : <div className="flex-1 overflow-y-auto p-5 space-y-6">
          {/* ボードカード一覧 */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {boards.map((b) => {
              const theme = ACCENT_COLORS[b.color] ?? ACCENT_COLORS.indigo;
              const cards = b.nodes.filter((n) => n.data.kind !== 'lane');
              const endings = cards.filter((n) => n.data.kind === 'ending');
              const outCount = relations.filter((r) => r.fromBoardId === b.id).length;
              const inCount = relations.filter((r) => r.toBoardId === b.id).length;

              return (
                <div
                  key={b.id}
                  onClick={() => {
                    setActiveBoard(b.id);
                    onClose();
                  }}
                  className={`cursor-pointer rounded-xl border p-3.5 transition hover:scale-[1.01] ${theme.bg} ${theme.border}`}
                >
                  <div className="flex items-center justify-between gap-2 mb-1.5">
                    <span
                      className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${theme.badgeBg} ${theme.badgeText}`}
                    >
                      {b.category}
                    </span>
                    {b.episodeOrScope && (
                      <span className="text-[10.5px] text-slate-400">
                        {b.episodeOrScope}
                      </span>
                    )}
                  </div>

                  <div className="text-sm font-bold text-slate-50 mb-1">{b.name}</div>
                  {b.description && (
                    <p className="line-clamp-2 text-[11px] text-slate-400 mb-2">
                      {b.description}
                    </p>
                  )}

                  {(b.defaultLocation || b.defaultTimeRange) && (
                    <div className="flex flex-wrap gap-1.5 mb-2.5 text-[10.5px]">
                      {b.defaultLocation && (
                        <span className="inline-flex items-center gap-1 text-emerald-300">
                          <MapPin className="h-3 w-3" />
                          {b.defaultLocation}
                        </span>
                      )}
                      {b.defaultTimeRange && (
                        <span className="inline-flex items-center gap-1 text-amber-200">
                          <Clock className="h-3 w-3" />
                          {b.defaultTimeRange}
                        </span>
                      )}
                    </div>
                  )}

                  <div className="flex items-center justify-between border-t border-slate-800 pt-2 text-[11px] text-slate-400">
                    <span>
                      {cards.length} シーン / {endings.length} END
                    </span>
                    <span className="text-violet-300">
                      流入 {inCount} / 遷移 {outCount}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>

          {/* ルート間の接続関係リスト */}
          <div className="space-y-2.5">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-300">
              ルート・話数間のジャンプ接続一覧 ({relations.length}件)
            </h3>

            {relations.length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-800 p-4 text-center text-xs text-slate-500">
                まだボード間のジャンプ接続がありません。各ノードの「別ルート・別話数へのジャンプ接続」から設定するとここに相関が表示されます。
              </div>
            ) : (
              <div className="space-y-2">
                {relations.map((rel, idx) => (
                  <div
                    key={`${rel.fromNodeId}_${idx}`}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-800 bg-slate-950/80 px-3.5 py-2.5 text-xs"
                  >
                    <button
                      type="button"
                      onClick={() => {
                        setActiveBoard(rel.fromBoardId, rel.fromNodeId);
                        onClose();
                      }}
                      className="inline-flex items-center gap-1.5 font-medium text-indigo-300 hover:underline"
                    >
                      <span>{rel.fromBoardName}</span>
                      <span className="text-slate-500">/</span>
                      <span className="text-slate-200">{rel.fromNodeTitle}</span>
                    </button>

                    <ArrowRight className="h-4 w-4 text-violet-400 shrink-0" />

                    <button
                      type="button"
                      onClick={() => {
                        setActiveBoard(rel.toBoardId, rel.toNodeId);
                        onClose();
                      }}
                      className="inline-flex items-center gap-1.5 font-medium text-emerald-300 hover:underline"
                    >
                      <span>{rel.toBoardName}</span>
                      {rel.toNodeTitle && (
                        <>
                          <span className="text-slate-500">/</span>
                          <span className="text-slate-200">{rel.toNodeTitle}</span>
                        </>
                      )}
                      <ExternalLink className="h-3 w-3 text-slate-400" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>}
      </div>
    </div>
  );
};
