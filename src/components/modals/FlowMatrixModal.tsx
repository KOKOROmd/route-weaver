import React, { useMemo, useState } from 'react';
import { X, Table2, Grid2x2, Users, ArrowUpRight } from 'lucide-react';
import { useFlowStore } from '../../store/useFlowStore';
import {
  ACCENT_COLORS,
  ENTITY_KIND_META,
  NODE_KIND_META,
  UI_THEMES,
} from '../../utils/colors';
import { applySpoilers } from '../../utils/spoiler';
import { formatLoadInfo, formatSaveInfo } from '../../utils/saveInfo';

interface FlowMatrixModalProps {
  onClose: () => void;
}

export const FlowMatrixModal: React.FC<FlowMatrixModalProps> = ({ onClose }) => {
  const uiTheme = useFlowStore((s) => s.uiTheme);
  const isLight = UI_THEMES[uiTheme].isLight;

  const project = useFlowStore(
    (s) => s.projects.find((p) => p.id === s.activeProjectId) ?? s.projects[0]
  );
  const rawBoard = useMemo(
    () =>
      project.boards.find((b) => b.id === project.activeBoardId) ??
      project.boards[0],
    [project]
  );
  const board = useMemo(() => applySpoilers(rawBoard), [rawBoard]);

  const setActiveBoard = useFlowStore((s) => s.setActiveBoard);
  const requestFocusEdge = useFlowStore((s) => s.requestFocusEdge);
  const connectNodesDirect = useFlowStore((s) => s.connectNodesDirect);
  const setSelectedEntityId = useFlowStore((s) => s.setSelectedEntityId);

  const [tab, setTab] = useState<'ledger' | 'matrix' | 'roster'>('ledger');

  const entities = project.entities ?? [];
  const entityMap = useMemo(
    () => new Map(entities.map((e) => [e.id, e])),
    [entities]
  );

  const cardNodes = useMemo(
    () => board.nodes.filter((n) => n.data.kind !== 'lane'),
    [board.nodes]
  );

  // 遷移マトリクス検索用 (sourceId::targetId -> エッジ一覧)
  const cellMap = useMemo(() => {
    type CellEntry = { edgeId: string; label: string; colorHex: string };
    const map = new Map<string, CellEntry[]>();
    const push = (key: string, entry: CellEntry) => {
      const list = map.get(key);
      if (list) list.push(entry);
      else map.set(key, [entry]);
    };

    for (const edge of board.edges) {
      const colorHex =
        edge.data?.customColor ??
        (edge.data?.color ? ACCENT_COLORS[edge.data.color]?.hex : undefined) ??
        '#6366f1';
      const label = String(edge.label || '').trim() || '遷移';
      push(`${edge.source}::${edge.target}`, {
        edgeId: edge.id,
        label,
        colorHex,
      });
      if (edge.data?.arrowType === 'both') {
        push(`${edge.target}::${edge.source}`, {
          edgeId: edge.id,
          label: `⇄ ${label}`,
          colorHex,
        });
      }
    }
    return map;
  }, [board.edges]);

  // 各名簿エンティティが全ボードで登場しているシーン一覧
  const entityAppearances = useMemo(() => {
    const map = new Map<
      string,
      { boardId: string; boardName: string; nodeId: string; nodeTitle: string }[]
    >();
    for (const b of project.boards.map(applySpoilers)) {
      for (const n of b.nodes) {
        if (n.data.kind === 'lane' || n.data.spoilerMasked) continue;
        for (const eid of n.data.entityIds ?? []) {
          const arr = map.get(eid) ?? [];
          arr.push({
            boardId: b.id,
            boardName: b.name,
            nodeId: n.id,
            nodeTitle: n.data.title || '無題',
          });
          map.set(eid, arr);
        }
      }
    }
    return map;
  }, [project.boards]);

  return (
    <div
      data-modal-open="true"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="theme-surface flex max-h-[90vh] w-full max-w-5xl flex-col rounded-2xl border border-slate-700 bg-slate-900 text-slate-100 shadow-2xl"
      >
        <div className="flex items-center justify-between border-b border-slate-800 px-5 py-3.5">
          <div>
            <h2 className="text-base font-bold text-slate-50">
              シーン台帳・分岐マトリクス ＆ 登場名簿一覧
            </h2>
            <p className="text-xs text-slate-400">
              現在のボード「{board.name}」のシーン・フラグ台帳と分岐遷移表、プロジェクト共通の登録名簿を俯瞰できます
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-slate-50"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* タブ */}
        <div className="flex border-b border-slate-800 px-5 text-xs font-semibold">
          <button
            type="button"
            onClick={() => setTab('ledger')}
            className={`inline-flex items-center gap-1.5 border-b-2 px-4 py-2.5 transition ${
              tab === 'ledger'
                ? 'border-indigo-500 text-indigo-400'
                : 'border-transparent text-slate-400 hover:text-slate-200'
            }`}
          >
            <Table2 className="h-3.5 w-3.5" />
            シーン・フラグ台帳 ({cardNodes.length}件)
          </button>
          <button
            type="button"
            onClick={() => setTab('matrix')}
            className={`inline-flex items-center gap-1.5 border-b-2 px-4 py-2.5 transition ${
              tab === 'matrix'
                ? 'border-indigo-500 text-indigo-400'
                : 'border-transparent text-slate-400 hover:text-slate-200'
            }`}
          >
            <Grid2x2 className="h-3.5 w-3.5" />
            分岐遷移マトリクス ({cardNodes.length}×{cardNodes.length})
          </button>
          <button
            type="button"
            onClick={() => setTab('roster')}
            className={`inline-flex items-center gap-1.5 border-b-2 px-4 py-2.5 transition ${
              tab === 'roster'
                ? 'border-indigo-500 text-indigo-400'
                : 'border-transparent text-slate-400 hover:text-slate-200'
            }`}
          >
            <Users className="h-3.5 w-3.5" />
            登場名簿一覧 ({entities.length}件)
          </button>
        </div>

        <div className="flex-1 overflow-auto p-5 text-xs">
          {tab === 'ledger' && (
            cardNodes.length === 0 ? (
              <div className="p-8 text-center text-slate-500">
                現在のボードにシーンカードがありません。
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full border-collapse text-left">
                  <thead>
                    <tr className="border-b border-slate-800 bg-slate-950/80 text-[11px] text-slate-400">
                      <th className="p-2 font-bold">シーン名</th>
                      <th className="p-2 font-bold">種別</th>
                      <th className="p-2 font-bold">{project.locationAxisLabel}</th>
                      <th className="p-2 font-bold">{project.timeAxisLabel}</th>
                      <th className="p-2 font-bold">登場名簿</th>
                      <th className="p-2 font-bold">SAVE / LOAD</th>
                      {project.customFields.map((cf) => (
                        <th key={cf.id} className="p-2 font-bold">
                          {cf.name}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {cardNodes.map((n) => {
                      const d = n.data;
                      const saveStr = formatSaveInfo(d);
                      const loadStr = formatLoadInfo(d);
                      const ents = (d.entityIds ?? [])
                        .map((eid) => entityMap.get(eid))
                        .filter((e): e is NonNullable<typeof e> => Boolean(e));
                      return (
                        <tr
                          key={n.id}
                          onClick={() => {
                            setActiveBoard(board.id, n.id);
                            onClose();
                          }}
                          className="cursor-pointer border-b border-slate-800/70 hover:bg-indigo-500/10 transition"
                        >
                          <td className="p-2 font-bold text-slate-100 max-w-[200px] truncate">
                            {d.title || '（無題）'}
                          </td>
                          <td className="p-2 whitespace-nowrap text-slate-300">
                            {NODE_KIND_META[d.kind].label.split(' ')[0]}
                          </td>
                          <td className="p-2 text-emerald-300 max-w-[140px] truncate">
                            {d.location || '—'}
                          </td>
                          <td className="p-2 text-amber-300 max-w-[140px] truncate">
                            {[d.seasonOrPhase, d.timeLabel].filter(Boolean).join(' / ') || '—'}
                          </td>
                          <td className="p-2 max-w-[160px] truncate text-slate-300">
                            {ents.map((e) => `${e.avatarEmoji ?? ''}${e.name}`).join(', ') || '—'}
                          </td>
                          <td className="p-2 whitespace-nowrap text-[10.5px]">
                            {saveStr && (
                              <span className="mr-1 rounded bg-rose-600 px-1.5 py-0.5 font-bold text-white">
                                SV: {saveStr}
                              </span>
                            )}
                            {loadStr && (
                              <span className="rounded bg-sky-600 px-1.5 py-0.5 font-bold text-white">
                                LD: {loadStr}
                              </span>
                            )}
                            {!saveStr && !loadStr && <span className="text-slate-500">—</span>}
                          </td>
                          {project.customFields.map((cf) => {
                            const v = d.customValues?.[cf.id];
                            const disp =
                              v === undefined || v === '' || v === false
                                ? '—'
                                : typeof v === 'boolean'
                                ? 'ON'
                                : String(v);
                            return (
                              <td key={cf.id} className="p-2 max-w-[140px] truncate text-slate-300">
                                {disp}
                              </td>
                            );
                          })}
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )
          )}

          {tab === 'matrix' && (
            cardNodes.length === 0 ? (
              <div className="p-8 text-center text-slate-500">
                現在のボードにシーンカードがありません。
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full border-collapse text-left">
                  <thead>
                    <tr>
                      <th className="sticky left-0 z-10 border border-slate-800 bg-slate-950 p-2 text-[11px] text-slate-400">
                        分岐元 ＼ 遷移先
                      </th>
                      {cardNodes.map((col) => (
                        <th
                          key={col.id}
                          className="min-w-[115px] border border-slate-800 bg-slate-950/90 p-2 text-[11px] font-bold"
                        >
                          <div className="truncate max-w-[130px]">
                            {col.data.title || '（無題）'}
                          </div>
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {cardNodes.map((row) => (
                      <tr key={row.id}>
                        <th className="sticky left-0 z-10 border border-slate-800 bg-slate-950/95 p-2 text-[11px] font-bold">
                          <div className="truncate max-w-[140px]">
                            {row.data.title || '（無題）'}
                          </div>
                        </th>
                        {cardNodes.map((col) => {
                          if (row.id === col.id) {
                            return (
                              <td
                                key={col.id}
                                className="border border-slate-800/80 bg-slate-950/40 p-2 text-center text-slate-500"
                              >
                                —
                              </td>
                            );
                          }
                          const cells = cellMap.get(`${row.id}::${col.id}`) ?? [];
                          return (
                            <td
                              key={col.id}
                              className={`group/cell border border-slate-800/80 p-1.5 align-top transition ${
                                cells.length === 0 ? 'hover:bg-slate-800/60' : ''
                              }`}
                            >
                              {cells.length > 0 ? (
                                <div className="flex flex-col gap-1">
                                  {cells.map((cell) => (
                                    <button
                                      key={cell.edgeId}
                                      type="button"
                                      onClick={() => {
                                        requestFocusEdge(board.id, cell.edgeId);
                                        onClose();
                                      }}
                                      style={{
                                        borderColor: cell.colorHex,
                                        color: isLight ? '#1e293b' : '#e2e8f0',
                                      }}
                                      className="inline-block max-w-[136px] truncate rounded border bg-slate-950/80 px-1.5 py-0.5 text-left text-[10.5px] font-semibold hover:bg-slate-800 transition cursor-pointer"
                                      title={`${cell.label}（クリックで接続線へ移動）`}
                                    >
                                      {cell.label}
                                    </button>
                                  ))}
                                </div>
                              ) : !row.data.spoilerMasked && !col.data.spoilerMasked ? (
                                <button
                                  type="button"
                                  onClick={() => {
                                    const newEdgeId = connectNodesDirect(row.id, col.id);
                                    if (newEdgeId) {
                                      requestFocusEdge(board.id, newEdgeId);
                                      onClose();
                                    }
                                  }}
                                  title={`${row.data.title} → ${col.data.title} の接続線を新規作成`}
                                  className="flex w-full items-center justify-center rounded py-1 text-[10.5px] text-slate-600 group-hover/cell:bg-indigo-500/20 group-hover/cell:text-indigo-200 transition cursor-pointer"
                                >
                                  <span className="group-hover/cell:hidden">・</span>
                                  <span className="hidden font-semibold group-hover/cell:inline">
                                    + 接続
                                  </span>
                                </button>
                              ) : null}
                            </td>
                          );
                        })}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )
          )}

          {tab === 'roster' && (
            entities.length === 0 ? (
              <div className="p-8 text-center text-slate-500">
                まだ名簿に登録されたキャラクター・要素がありません。左パネルの「名簿」タブから追加できます。
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                {entities.map((ent) => {
                  const colorHex = ACCENT_COLORS[ent.color]?.hex ?? '#6366f1';
                  const scenes = entityAppearances.get(ent.id) ?? [];
                  return (
                    <div
                      key={ent.id}
                      className="rounded-xl border border-slate-800 bg-slate-950/70 p-3.5 space-y-2"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <div
                            style={{ borderColor: colorHex }}
                            className="flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-full border-2 bg-slate-900 text-lg font-bold"
                          >
                            {ent.avatarDataUrl ? (
                              <img
                                src={ent.avatarDataUrl}
                                alt={ent.name}
                                className="h-full w-full object-cover"
                              />
                            ) : (
                              ent.avatarEmoji || ent.name[0]
                            )}
                          </div>
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5">
                              <span className="truncate text-sm font-bold text-slate-50">
                                {ent.name}
                              </span>
                              <span className="rounded bg-slate-800 px-1.5 py-0.5 text-[10px] text-slate-300">
                                {ENTITY_KIND_META[ent.kind].shortLabel}
                              </span>
                            </div>
                            <div className="truncate text-[11px] text-slate-400">
                              {[ent.affiliation, ent.role].filter(Boolean).join(' / ')}
                            </div>
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={() => {
                            setSelectedEntityId(ent.id);
                            onClose();
                          }}
                          className="inline-flex items-center gap-1 rounded-lg border border-indigo-500/40 bg-indigo-500/15 px-2 py-1 text-[11px] font-semibold text-indigo-300 hover:bg-indigo-500 hover:text-white transition shrink-0"
                        >
                          編集
                          <ArrowUpRight className="h-3 w-3" />
                        </button>
                      </div>

                      {ent.tagline && (
                        <div className="text-[11.5px] font-medium text-indigo-200">
                          「{ent.tagline}」
                        </div>
                      )}
                      {ent.bio && (
                        <p className="line-clamp-2 text-[11px] leading-relaxed text-slate-300">
                          {ent.bio}
                        </p>
                      )}

                      {scenes.length > 0 && (
                        <div className="border-t border-slate-800 pt-2 space-y-1">
                          <div className="text-[10px] font-semibold text-slate-400">
                            登場シーン ({scenes.length}件)
                          </div>
                          <div className="flex flex-wrap gap-1">
                            {scenes.slice(0, 8).map((sc) => (
                              <button
                                key={`${sc.boardId}_${sc.nodeId}`}
                                type="button"
                                onClick={() => {
                                  setActiveBoard(sc.boardId, sc.nodeId);
                                  onClose();
                                }}
                                className="rounded border border-slate-700 bg-slate-900 px-2 py-0.5 text-[10.5px] text-slate-200 hover:border-indigo-400 transition truncate max-w-[180px]"
                              >
                                {sc.nodeTitle}
                              </button>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )
          )}
        </div>
      </div>
    </div>
  );
};
