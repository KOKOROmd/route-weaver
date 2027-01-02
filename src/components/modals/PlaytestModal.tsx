import React, { useMemo, useState } from 'react';
import {
  X,
  Play,
  RotateCcw,
  Undo2,
  ExternalLink,
  MapPin,
  Clock,
  Tag,
  Flag,
  Crosshair,
  AlertTriangle,
  Sparkles,
} from 'lucide-react';
import { useFlowStore } from '../../store/useFlowStore';
import { NODE_KIND_META } from '../../utils/colors';
import type { AppFlowNode, FlowBoard } from '../../types/flowchart';

interface PlaytestModalProps {
  onClose: () => void;
}

interface HistoryStep {
  boardId: string;
  nodeId: string;
  choiceLabel?: string;
}

export const PlaytestModal: React.FC<PlaytestModalProps> = ({ onClose }) => {
  const project = useFlowStore(
    (s) => s.projects.find((p) => p.id === s.activeProjectId) ?? s.projects[0]
  );
  const activeBoard = useMemo(
    () =>
      project.boards.find((b) => b.id === project.activeBoardId) ??
      project.boards[0],
    [project]
  );
  const setActiveBoard = useFlowStore((s) => s.setActiveBoard);

  // 開始候補（start ノード優先、なければ最初のカードノード）
  const initialStartNode = useMemo(() => {
    const cards = activeBoard.nodes.filter((n) => n.data.kind !== 'lane');
    return cards.find((n) => n.data.kind === 'start') ?? cards[0] ?? null;
  }, [activeBoard]);

  const startCandidates = useMemo(() => {
    const cards = activeBoard.nodes.filter((n) => n.data.kind !== 'lane');
    const starts = cards.filter((n) => n.data.kind === 'start');
    return starts.length > 0 ? starts : cards.slice(0, 8);
  }, [activeBoard]);

  const [history, setHistory] = useState<HistoryStep[]>(() =>
    initialStartNode
      ? [{ boardId: activeBoard.id, nodeId: initialStartNode.id }]
      : []
  );

  const currentStep = history[history.length - 1] ?? null;

  const currentBoard: FlowBoard | undefined = useMemo(
    () => project.boards.find((b) => b.id === currentStep?.boardId),
    [project.boards, currentStep]
  );

  const currentNode: AppFlowNode | undefined = useMemo(
    () => currentBoard?.nodes.find((n) => n.id === currentStep?.nodeId),
    [currentBoard, currentStep]
  );

  // これまでの通過ノードからフラグ・カスタム項目を集計
  const collectedState = useMemo(() => {
    const values = new Map<string, string | number | boolean>();
    for (const step of history) {
      const b = project.boards.find((board) => board.id === step.boardId);
      const n = b?.nodes.find((node) => node.id === step.nodeId);
      if (!n) continue;
      for (const cf of project.customFields) {
        const val = n.data.customValues?.[cf.id];
        if (val !== undefined && val !== '' && val !== false) {
          values.set(cf.id, val);
        }
      }
    }
    return project.customFields
      .filter((cf) => values.has(cf.id))
      .map((cf) => ({ field: cf, value: values.get(cf.id)! }));
  }, [history, project]);

  // 現在のノードからの選択肢（同一ボードのエッジ＋別ボードへのジャンプ）
  const choices = useMemo(() => {
    if (!currentBoard || !currentNode) return [];
    const outEdges = currentBoard.edges.filter((e) => e.source === currentNode.id);
    const items: {
      key: string;
      label: string;
      targetTitle: string;
      boardId: string;
      nodeId: string;
      isPortal: boolean;
      boardName?: string;
    }[] = [];

    for (const edge of outEdges) {
      const target = currentBoard.nodes.find((n) => n.id === edge.target);
      if (!target || target.data.kind === 'lane') continue;
      const edgeText = edge.label ? String(edge.label).trim() : '';
      items.push({
        key: edge.id,
        label: edgeText || target.data.title || '次へ進む',
        targetTitle: target.data.title || '無題',
        boardId: currentBoard.id,
        nodeId: target.id,
        isPortal: false,
      });
    }

    if (currentNode.data.linkedBoardId) {
      const linkedB = project.boards.find((b) => b.id === currentNode.data.linkedBoardId);
      if (linkedB) {
        const linkedCards = linkedB.nodes.filter((n) => n.data.kind !== 'lane');
        const targetNode =
          (currentNode.data.linkedNodeId
            ? linkedCards.find((n) => n.id === currentNode.data.linkedNodeId)
            : undefined) ??
          linkedCards.find((n) => n.data.kind === 'start') ??
          linkedCards[0];
        if (targetNode) {
          items.push({
            key: `portal_${linkedB.id}_${targetNode.id}`,
            label: `${linkedB.name} へ進む`,
            targetTitle: targetNode.data.title || '無題',
            boardId: linkedB.id,
            nodeId: targetNode.id,
            isPortal: true,
            boardName: linkedB.name,
          });
        }
      }
    }

    return items;
  }, [currentBoard, currentNode, project.boards]);

  const handleChoose = (choice: (typeof choices)[number]) => {
    setHistory((prev) => [
      ...prev,
      {
        boardId: choice.boardId,
        nodeId: choice.nodeId,
        choiceLabel: choice.label,
      },
    ]);
  };

  const handleStepBack = () => {
    setHistory((prev) => (prev.length > 1 ? prev.slice(0, -1) : prev));
  };

  const handleRestart = (startNodeId?: string) => {
    const id = startNodeId ?? initialStartNode?.id;
    if (!id) return;
    setHistory([{ boardId: activeBoard.id, nodeId: id }]);
  };

  const handleJumpToCanvas = () => {
    if (!currentStep) return;
    setActiveBoard(currentStep.boardId, currentStep.nodeId);
    onClose();
  };

  const kindMeta = currentNode ? NODE_KIND_META[currentNode.data.kind] : null;
  const isEnding = currentNode?.data.kind === 'ending';

  return (
    <div
      data-modal-open="true"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="簡易テストプレイ"
        onClick={(e) => e.stopPropagation()}
        className="theme-surface flex max-h-[90vh] w-full max-w-3xl flex-col rounded-2xl border border-slate-700 bg-slate-900 text-slate-100 shadow-2xl"
      >
        {/* ヘッダー */}
        <div className="flex items-center justify-between border-b border-slate-800 px-5 py-3.5">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-600/20 text-emerald-400">
              <Play className="h-4 w-4" />
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-50">
                簡易テストプレイ（ルート辿りプレビュー）
              </h2>
              <p className="text-xs text-slate-400">
                選択肢をクリックして分岐・別ルート遷移・フラグ回収の流れを確認できます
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

        {/* コントロールバー */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 bg-slate-950/60 px-5 py-2 text-xs">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={history.length <= 1}
              onClick={handleStepBack}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-800 px-2.5 py-1 font-medium text-slate-200 hover:bg-slate-700 disabled:opacity-40 transition"
            >
              <Undo2 className="h-3.5 w-3.5" />
              1つ戻る
            </button>
            <button
              type="button"
              onClick={() => handleRestart()}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-800 px-2.5 py-1 font-medium text-slate-200 hover:bg-slate-700 transition"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              最初から
            </button>
            {startCandidates.length > 1 && (
              <select
                value={history[0]?.nodeId ?? ''}
                onChange={(e) => handleRestart(e.target.value)}
                className="rounded-lg border border-slate-700 bg-slate-900 px-2 py-1 text-xs text-slate-200 outline-none"
                title="開始地点を切り替え"
              >
                {startCandidates.map((n) => (
                  <option key={n.id} value={n.id}>
                    開始: {n.data.title || '無題'}
                  </option>
                ))}
              </select>
            )}
          </div>

          <div className="flex items-center gap-2">
            <span className="text-[11px] text-slate-400">
              ステップ {history.length}
            </span>
            {currentStep && (
              <button
                type="button"
                onClick={handleJumpToCanvas}
                className="inline-flex items-center gap-1 rounded-lg border border-indigo-500/40 bg-indigo-950/50 px-2.5 py-1 font-medium text-indigo-200 hover:bg-indigo-900/60 transition"
              >
                <Crosshair className="h-3.5 w-3.5" />
                キャンバスで開く
              </button>
            )}
          </div>
        </div>

        {/* メインコンテンツ */}
        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          {!currentNode || !currentBoard ? (
            <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-6 text-center text-sm text-slate-400">
              テストプレイできるノードがありません。キャンバスにノードを追加してください。
            </div>
          ) : (
            <>
              {/* 現在のシーンカード */}
              <div className="rounded-2xl border border-slate-700/80 bg-slate-950/80 p-5 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="rounded-md bg-indigo-950 px-2 py-0.5 text-[11px] font-semibold text-indigo-300">
                      {currentBoard.name}
                    </span>
                    {kindMeta && (
                      <span className="rounded-md bg-slate-800 px-2 py-0.5 text-[11px] font-semibold text-slate-200">
                        {kindMeta.label}
                      </span>
                    )}
                    {currentNode.data.routeTag && (
                      <span className="inline-flex items-center gap-1 rounded-md bg-violet-950/70 px-2 py-0.5 text-[11px] text-violet-200">
                        <Tag className="h-3 w-3" />
                        {currentNode.data.routeTag}
                      </span>
                    )}
                  </div>
                </div>

                <h3 className="text-lg font-bold text-slate-50">
                  {currentNode.data.title || '無題のシーン'}
                </h3>

                {(currentNode.data.location ||
                  currentNode.data.timeLabel ||
                  currentNode.data.seasonOrPhase) && (
                  <div className="flex flex-wrap gap-2 text-xs text-slate-300">
                    {currentNode.data.location && (
                      <span className="inline-flex items-center gap-1 rounded-lg bg-slate-800/80 px-2.5 py-1">
                        <MapPin className="h-3.5 w-3.5 text-emerald-400" />
                        {currentNode.data.location}
                      </span>
                    )}
                    {(currentNode.data.timeLabel || currentNode.data.seasonOrPhase) && (
                      <span className="inline-flex items-center gap-1 rounded-lg bg-slate-800/80 px-2.5 py-1">
                        <Clock className="h-3.5 w-3.5 text-sky-400" />
                        {[currentNode.data.seasonOrPhase, currentNode.data.timeLabel]
                          .filter(Boolean)
                          .join(' / ')}
                      </span>
                    )}
                  </div>
                )}

                {currentNode.data.summary ? (
                  <div className="whitespace-pre-wrap rounded-xl border border-slate-800 bg-slate-900/80 p-3.5 text-sm leading-relaxed text-slate-200">
                    {currentNode.data.summary}
                  </div>
                ) : (
                  <p className="text-xs italic text-slate-500">（内容メモ未入力）</p>
                )}

                {/* このシーンのカスタム項目 */}
                {project.customFields.some((cf) => {
                  const v = currentNode.data.customValues?.[cf.id];
                  return v !== undefined && v !== '' && v !== false;
                }) && (
                  <div className="flex flex-wrap gap-1.5 pt-1">
                    {project.customFields.map((cf) => {
                      const v = currentNode.data.customValues?.[cf.id];
                      if (v === undefined || v === '' || v === false) return null;
                      return (
                        <span
                          key={cf.id}
                          className="inline-flex items-center gap-1 rounded-md border border-amber-500/30 bg-amber-950/40 px-2 py-0.5 text-[11px] text-amber-200"
                        >
                          <Sparkles className="h-3 w-3" />
                          {cf.name}: {typeof v === 'boolean' ? 'ON' : String(v)}
                        </span>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* 選択肢・遷移先 */}
              <div className="space-y-2">
                <div className="text-xs font-bold text-slate-300">
                  {choices.length > 0
                    ? `次の展開を選択（${choices.length}件）`
                    : isEnding
                    ? 'エンディング到達'
                    : '遷移先がありません'}
                </div>

                {choices.length > 0 ? (
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                    {choices.map((c) => (
                      <button
                        key={c.key}
                        type="button"
                        onClick={() => handleChoose(c)}
                        className={`flex flex-col items-start gap-0.5 rounded-xl border p-3 text-left transition ${
                          c.isPortal
                            ? 'border-violet-500/50 bg-violet-950/40 hover:bg-violet-900/50 text-violet-100'
                            : 'border-slate-700 bg-slate-800/80 hover:border-indigo-500 hover:bg-slate-800 text-slate-100'
                        }`}
                      >
                        <div className="flex w-full items-center justify-between gap-2 text-xs font-bold">
                          <span className="truncate">{c.label}</span>
                          {c.isPortal && <ExternalLink className="h-3.5 w-3.5 shrink-0 text-violet-300" />}
                        </div>
                        {c.label !== c.targetTitle && (
                          <span className="truncate text-[11px] text-slate-400">
                            → {c.boardName ? `${c.boardName} / ` : ''}
                            {c.targetTitle}
                          </span>
                        )}
                      </button>
                    ))}
                  </div>
                ) : isEnding ? (
                  <div className="flex items-center gap-2 rounded-xl border border-rose-500/40 bg-rose-950/40 p-3.5 text-xs text-rose-200">
                    <Flag className="h-4 w-4 shrink-0 text-rose-400" />
                    <span>
                      エンディング「{currentNode.data.title}」に到達しました。「1つ戻る」や「最初から」で別ルートを確認できます。
                    </span>
                  </div>
                ) : (
                  <div className="flex items-center gap-2 rounded-xl border border-amber-500/40 bg-amber-950/40 p-3.5 text-xs text-amber-200">
                    <AlertTriangle className="h-4 w-4 shrink-0 text-amber-400" />
                    <span>
                      このノードは結末（エンディング）ではありませんが、次の接続先がありません（行き止まり）。
                    </span>
                  </div>
                )}
              </div>

              {/* 通過済みフラグ・ステート ＆ 履歴 */}
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-3 space-y-2">
                  <div className="text-[11px] font-bold text-slate-400">
                    通過中に獲得したフラグ・項目 ({collectedState.length})
                  </div>
                  {collectedState.length === 0 ? (
                    <div className="text-[11px] text-slate-500">まだありません</div>
                  ) : (
                    <div className="flex flex-wrap gap-1.5">
                      {collectedState.map(({ field, value }) => (
                        <span
                          key={field.id}
                          className="rounded-md bg-slate-800 px-2 py-0.5 text-[11px] text-slate-200"
                        >
                          {field.name}: {typeof value === 'boolean' ? 'ON' : String(value)}
                        </span>
                      ))}
                    </div>
                  )}
                </div>

                <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-3 space-y-2">
                  <div className="text-[11px] font-bold text-slate-400">
                    辿ったルート履歴 ({history.length})
                  </div>
                  <div className="max-h-28 overflow-y-auto space-y-1 text-[11px]">
                    {history.map((step, idx) => {
                      const b = project.boards.find((x) => x.id === step.boardId);
                      const n = b?.nodes.find((x) => x.id === step.nodeId);
                      return (
                        <button
                          key={`${step.nodeId}_${idx}`}
                          type="button"
                          onClick={() => setHistory((prev) => prev.slice(0, idx + 1))}
                          className={`flex w-full items-center gap-1.5 rounded px-1.5 py-0.5 text-left hover:bg-slate-800 ${
                            idx === history.length - 1
                              ? 'font-bold text-emerald-300'
                              : 'text-slate-400'
                          }`}
                        >
                          <span className="shrink-0 opacity-60">{idx + 1}.</span>
                          <span className="truncate">{n?.data.title || '無題'}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
