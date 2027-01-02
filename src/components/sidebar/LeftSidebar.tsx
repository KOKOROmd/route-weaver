import { BoardInspectPanel } from './BoardInspectPanel';
import { applySpoilers } from '../../utils/spoiler';
import { checkBoard } from '../../utils/boardCheck';
import React, { useEffect, useMemo, useState } from 'react';
import {
  FolderKanban,
  Plus,
  Copy,
  Trash2,
  ChevronUp,
  ChevronDown,
  Network,
  Grid2x2,
  FolderPlus,
  Upload,
  RotateCcw,
  ArrowUpRight,
  CornerLeftUp,
  UserPlus,
  CheckCircle2,
} from 'lucide-react';
import { useFlowStore } from '../../store/useFlowStore';
import { ACCENT_COLORS, ENTITY_KIND_META, UI_THEMES } from '../../utils/colors';
import { parseImportedProjectJson } from '../../utils/imageEmbed';
import type {
  AccentColor,
  FlowEntityKind,
  ProjectDomainPreset,
} from '../../types/flowchart';
import { CUSTOM_FIELD_PRESETS } from '../../data/presets';

interface LeftSidebarProps {
  onOpenOverview: () => void;
  onOpenMatrix: () => void;
}

export const LeftSidebar: React.FC<LeftSidebarProps> = ({
  onOpenOverview,
  onOpenMatrix,
}) => {
  const tab = useFlowStore((s) => s.leftSidebarTab);
  const setTab = useFlowStore((s) => s.setLeftSidebarTab);
  const uiTheme = useFlowStore((s) => s.uiTheme);
  const isLight = UI_THEMES[uiTheme].isLight;

  const projects = useFlowStore((s) => s.projects);
  const activeProjectId = useFlowStore((s) => s.activeProjectId);
  const saveFailed = useFlowStore((s) => s.saveFailed);
  const selectedNodeId = useFlowStore((s) => s.selectedNodeId);
  const selectedEntityId = useFlowStore((s) => s.selectedEntityId);
  const setSelectedEntityId = useFlowStore((s) => s.setSelectedEntityId);

  const project = useMemo(
    () => projects.find((p) => p.id === activeProjectId) ?? projects[0],
    [projects, activeProjectId]
  );
  const activeBoard = useMemo(
    () =>
      project.boards.find((b) => b.id === project.activeBoardId) ??
      project.boards[0],
    [project]
  );

  const switchProject = useFlowStore((s) => s.switchProject);
  const createProject = useFlowStore((s) => s.createProject);
  const resetSampleProject = useFlowStore((s) => s.resetSampleProject);
  const deleteProject = useFlowStore((s) => s.deleteProject);
  const importProjectJson = useFlowStore((s) => s.importProjectJson);

  const setActiveBoard = useFlowStore((s) => s.setActiveBoard);
  const addBoard = useFlowStore((s) => s.addBoard);
  const duplicateBoard = useFlowStore((s) => s.duplicateBoard);
  const deleteBoard = useFlowStore((s) => s.deleteBoard);
  const moveBoardOrder = useFlowStore((s) => s.moveBoardOrder);

  const createEntity = useFlowStore((s) => s.createEntity);
  const deleteEntity = useFlowStore((s) => s.deleteEntity);
  const toggleEntityOnNodes = useFlowStore((s) => s.toggleEntityOnNodes);

  const [showAddBoard, setShowAddBoard] = useState(false);
  const [newBoardName, setNewBoardName] = useState('');
  const [newBoardCat, setNewBoardCat] = useState('個別ルート');
  const [newBoardScope, setNewBoardScope] = useState('');
  const [newBoardColor, setNewBoardColor] = useState<AccentColor>('sky');

  const [rosterSearch, setRosterSearch] = useState('');
  const [newEntityKind, setNewEntityKind] = useState<FlowEntityKind>('character');

  const [showNewProjModal, setShowNewProjModal] = useState(false);
  const [newProjName, setNewProjName] = useState('');
  const [newProjPreset, setNewProjPreset] = useState<ProjectDomainPreset>('game');

  useEffect(() => {
    if (!showNewProjModal) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        setShowNewProjModal(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [showNewProjModal]);

  const groupedBoards = useMemo(() => {
    const groups: { category: string; items: typeof project.boards }[] = [];
    const map = new Map<string, typeof project.boards>();
    for (const b of project.boards) {
      const cat = b.category || '未分類';
      if (!map.has(cat)) {
        const arr: typeof project.boards = [];
        map.set(cat, arr);
        groups.push({ category: cat, items: arr });
      }
      map.get(cat)!.push(b);
    }
    return groups;
  }, [project.boards]);

  const incomingLinks = useMemo(() => {
    const results: {
      sourceBoardId: string;
      sourceBoardName: string;
      sourceNodeId: string;
      sourceNodeTitle: string;
    }[] = [];
    for (const b of project.boards) {
      if (b.id === project.activeBoardId) continue;
      for (const n of applySpoilers(b).nodes) {
        if (n.data.linkedBoardId === project.activeBoardId) {
          results.push({
            sourceBoardId: b.id,
            sourceBoardName: b.name,
            sourceNodeId: n.id,
            sourceNodeTitle: n.data.title,
          });
        }
      }
    }
    return results;
  }, [project.boards, project.activeBoardId]);

  const entities = project.entities ?? [];
  const inspectIssueCount = useMemo(() => {
    const res = checkBoard(project, activeBoard.id);
    return (
      (!res.hasEntry ? 1 : 0) +
      res.unreachable.length +
      res.deadEnd.length +
      res.noDestination.length +
      res.singleBranch.length
    );
  }, [project, activeBoard]);
  const usedEntityIdsOnActiveBoard = useMemo(() => {
    const s = new Set<string>();
    for (const n of activeBoard.nodes) {
      for (const eid of n.data.entityIds ?? []) {
        s.add(eid);
      }
    }
    return s;
  }, [activeBoard.nodes]);

  const selectedCardNode = useMemo(() => {
    if (!selectedNodeId) return null;
    const found = activeBoard.nodes.find((n) => n.id === selectedNodeId);
    return found && found.data.kind !== 'lane' && !found.data.spoilerMasked
      ? found
      : null;
  }, [activeBoard.nodes, selectedNodeId]);

  const filteredEntities = useMemo(() => {
    const q = rosterSearch.trim().toLowerCase();
    if (!q) return entities;
    return entities.filter((e) =>
      [e.name, e.ruby, e.role, e.affiliation, e.tagline, e.tags.join(' ')]
        .join(' ')
        .toLowerCase()
        .includes(q)
    );
  }, [entities, rosterSearch]);

  const handleImportJson = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const parsed = parseImportedProjectJson(String(reader.result));
      if (parsed) {
        importProjectJson(parsed);
        useFlowStore.getState().notify('JSONを読み込みました');
      } else {
        alert('有効なRouteWeaverプロジェクトJSONファイルではありません。');
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  return (
    <aside
      className={`flex h-full w-72 shrink-0 flex-col border-r select-none transition-colors ${
        isLight
          ? 'border-slate-200 bg-white/95 text-slate-800'
          : 'border-slate-800 bg-slate-900/95 text-slate-100'
      }`}
    >
      {/* アプリタイトル＆プロジェクト切替 */}
      <div
        className={`border-b p-3 space-y-2 ${
          isLight ? 'border-slate-200' : 'border-slate-800'
        }`}
      >
        <div className="flex items-center justify-between gap-1">
          <div className="flex items-center gap-2 min-w-0">
            <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-indigo-600 text-white shadow">
              <FolderKanban className="h-4 w-4" />
            </div>
            <div className="min-w-0">
              <h1 className="truncate text-sm font-bold tracking-tight leading-none">
                RouteWeaver
              </h1>
              <span className="text-[10px] text-slate-400">
                マルチルート＆時間軸フロー
              </span>
            </div>
          </div>

          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={onOpenMatrix}
              title="シーン台帳・分岐遷移マトリクス・名簿一覧を開く"
              className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[10.5px] font-semibold transition ${
                isLight
                  ? 'border-indigo-200 bg-indigo-50 text-indigo-700 hover:bg-indigo-100'
                  : 'border-indigo-500/40 bg-indigo-500/15 text-indigo-200 hover:bg-indigo-500/30'
              }`}
            >
              <Grid2x2 className="h-3 w-3" />
              台帳・表
            </button>
            <button
              type="button"
              onClick={() => setShowNewProjModal(true)}
              title="新規プロジェクト作成"
              className={`rounded-md p-1.5 transition ${
                isLight
                  ? 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                  : 'text-slate-300 hover:bg-slate-800 hover:text-white'
              }`}
            >
              <FolderPlus className="h-3.5 w-3.5" />
            </button>
            <label
              title="JSONプロジェクトを読み込む"
              className={`cursor-pointer rounded-md p-1.5 transition ${
                isLight
                  ? 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                  : 'text-slate-300 hover:bg-slate-800 hover:text-white'
              }`}
            >
              <Upload className="h-3.5 w-3.5" />
              <input
                type="file"
                accept=".json,application/json"
                onChange={handleImportJson}
                className="hidden"
              />
            </label>
          </div>
        </div>

        <div className="flex items-center gap-1">
          <select
            value={project.id}
            onChange={(e) => switchProject(e.target.value)}
            className={`w-full rounded-lg border px-2.5 py-1.5 text-xs font-medium outline-none focus:border-indigo-500 ${
              isLight
                ? 'border-slate-300 bg-slate-50 text-slate-900'
                : 'border-slate-700 bg-slate-950 text-slate-100'
            }`}
          >
            {projects.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
          {projects.length > 1 && (
            <button
              type="button"
              onClick={() => {
                if (confirm(`プロジェクト「${project.name}」を削除しますか？`)) {
                  deleteProject(project.id);
                }
              }}
              title="現在のプロジェクトを削除"
              className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-500/15 hover:text-rose-500 transition"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* 4タブ切替 */}
      <div
        className={`grid grid-cols-4 shrink-0 border-b px-1 text-[11px] ${
          isLight ? 'border-slate-200' : 'border-slate-800'
        }`}
      >
        {(['ルート一覧', '名簿', '目次', '点検'] as const).map((label) => (
          <button
            key={label}
            type="button"
            aria-pressed={tab === label}
            onClick={() => setTab(label)}
            className="inline-flex items-center justify-center gap-1 border-b-2 border-transparent py-2 text-center transition aria-pressed:border-indigo-500 aria-pressed:font-bold aria-pressed:text-indigo-500"
          >
            <span>{label === '名簿' ? `名簿(${entities.length})` : label}</span>
            {label === '点検' && inspectIssueCount > 0 && (
              <span
                title={`未解決の構造チェック項目が ${inspectIssueCount} 件あります`}
                className="rounded-full bg-amber-500 px-1.5 py-0.2 text-[9.5px] font-bold leading-tight text-slate-950"
              >
                {inspectIssueCount}
              </span>
            )}
          </button>
        ))}
      </div>

      {tab === '目次' || tab === '点検' ? (
        <BoardInspectPanel inspect={tab === '点検'} />
      ) : tab === '名簿' ? (
        /* ===== 名簿（プロジェクト共通キャラクター・場所・用語マスター）タブ ===== */
        <div className="flex flex-1 flex-col overflow-hidden p-3 space-y-2.5 text-xs">
          <div className="flex items-center gap-1">
            <select
              value={newEntityKind}
              onChange={(e) => setNewEntityKind(e.target.value as FlowEntityKind)}
              className={`rounded-lg border px-2 py-1.5 text-[11px] outline-none ${
                isLight
                  ? 'border-slate-300 bg-white text-slate-800'
                  : 'border-slate-700 bg-slate-950 text-slate-200'
              }`}
            >
              {(Object.keys(ENTITY_KIND_META) as FlowEntityKind[]).map((k) => (
                <option key={k} value={k}>
                  {ENTITY_KIND_META[k].shortLabel}
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={() => {
                const created = createEntity(newEntityKind);
                setSelectedEntityId(created.id);
              }}
              className="flex flex-1 items-center justify-center gap-1 rounded-lg bg-indigo-600 px-2.5 py-1.5 text-[11px] font-semibold text-white hover:bg-indigo-500 transition"
            >
              <UserPlus className="h-3.5 w-3.5" />
              名簿に新規登録
            </button>
          </div>

          <input
            type="text"
            value={rosterSearch}
            onChange={(e) => setRosterSearch(e.target.value)}
            placeholder="名前・所属・役割・タグで検索..."
            className={`w-full rounded-lg border px-2.5 py-1.5 text-xs outline-none ${
              isLight
                ? 'border-slate-300 bg-slate-50 text-slate-800'
                : 'border-slate-700 bg-slate-950 text-slate-100'
            }`}
          />

          <p className="text-[10.5px] leading-snug text-slate-400">
            クリックでプロフィール編集。<strong>カードやキャンバスへドラッグ＆ドロップ</strong>すると登場要素の紐づけや新規カード作成ができます。
          </p>

          <div className="flex-1 overflow-y-auto space-y-1.5 pr-0.5">
            {filteredEntities.length === 0 ? (
              <div className="py-6 text-center text-xs text-slate-500">
                登録された名簿要素がありません
              </div>
            ) : (
              filteredEntities.map((ent) => {
                const colorHex = ACCENT_COLORS[ent.color]?.hex ?? '#6366f1';
                const kindMeta = ENTITY_KIND_META[ent.kind];
                const isUsed = usedEntityIdsOnActiveBoard.has(ent.id);
                const isEditing = selectedEntityId === ent.id;
                const isAttachedToSelectedCard = Boolean(
                  selectedCardNode?.data.entityIds?.includes(ent.id)
                );

                return (
                  <div
                    key={ent.id}
                    draggable
                    onDragStart={(e) => {
                      e.dataTransfer.setData(
                        'application/routeweaver-entity-id',
                        ent.id
                      );
                      e.dataTransfer.effectAllowed = 'copyMove';
                    }}
                    onClick={() => setSelectedEntityId(ent.id)}
                    className={`group flex items-center gap-2 rounded-xl border p-2 cursor-grab active:cursor-grabbing transition ${
                      isEditing
                        ? isLight
                          ? 'border-indigo-400 bg-indigo-50'
                          : 'border-indigo-500 bg-indigo-950/50'
                        : isLight
                        ? 'border-slate-200 bg-white hover:border-indigo-300 hover:bg-indigo-50/40'
                        : 'border-slate-800 bg-slate-950/50 hover:border-indigo-500/50 hover:bg-slate-800/60'
                    }`}
                  >
                    <div
                      style={{ borderColor: colorHex }}
                      className="flex h-8 w-8 shrink-0 items-center justify-center overflow-hidden rounded-full border-2 bg-slate-800/40 text-sm font-bold"
                    >
                      {ent.avatarDataUrl ? (
                        <img
                          src={ent.avatarDataUrl}
                          alt={ent.name}
                          className="h-full w-full object-cover"
                        />
                      ) : (
                        ent.avatarEmoji || ent.name[0] || '?'
                      )}
                    </div>

                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1">
                        <span className="truncate text-xs font-bold">
                          {ent.name}
                        </span>
                        {isUsed && (
                          <CheckCircle2
                            className="h-3 w-3 shrink-0 text-emerald-500"
                            aria-label="現在のボードに登場中"
                          />
                        )}
                      </div>
                      <div className="truncate text-[10px] text-slate-400">
                        {kindMeta.shortLabel}
                        {ent.affiliation ? ` ・ ${ent.affiliation}` : ''}
                        {ent.role ? ` / ${ent.role}` : ''}
                      </div>
                    </div>

                    <div className="flex items-center gap-0.5 shrink-0">
                      {selectedCardNode && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            toggleEntityOnNodes(selectedCardNode.id, ent.id);
                          }}
                          title={
                            isAttachedToSelectedCard
                              ? `選択中シーン「${selectedCardNode.data.title}」から外す`
                              : `選択中シーン「${selectedCardNode.data.title}」に追加`
                          }
                          className={`rounded px-1.5 py-0.5 text-[10px] font-semibold transition ${
                            isAttachedToSelectedCard
                              ? 'bg-emerald-600 text-white'
                              : isLight
                              ? 'bg-slate-100 text-slate-700 hover:bg-indigo-600 hover:text-white'
                              : 'bg-slate-800 text-slate-300 hover:bg-indigo-600 hover:text-white'
                          }`}
                        >
                          {isAttachedToSelectedCard ? '参加中' : '+参加'}
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          if (
                            confirm(`「${ent.name}」を名簿および全シーンから削除しますか？`)
                          ) {
                            deleteEntity(ent.id);
                          }
                        }}
                        title="名簿から削除"
                        className="rounded p-1 text-slate-400 opacity-0 group-hover:opacity-100 hover:text-rose-400 transition"
                      >
                        <Trash2 className="h-3 w-3" />
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      ) : (
        /* ===== ルート一覧タブ ===== */
        <>
          <div
            className={`flex items-center gap-1.5 border-b px-3 py-2 ${
              isLight ? 'border-slate-200' : 'border-slate-800/80'
            }`}
          >
            <button
              type="button"
              onClick={() => setShowAddBoard((v) => !v)}
              className="flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-indigo-600 px-2.5 py-1.5 text-xs font-semibold text-white shadow-sm hover:bg-indigo-500 transition"
            >
              <Plus className="h-3.5 w-3.5" />
              ルート / 話数を追加
            </button>
            <button
              type="button"
              onClick={onOpenOverview}
              title="全ルート・話数の繋がりを俯瞰表示"
              className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition ${
                isLight
                  ? 'border-slate-300 bg-slate-100 text-slate-800 hover:bg-slate-200'
                  : 'border-slate-700 bg-slate-800/90 text-slate-200 hover:bg-slate-700'
              }`}
            >
              <Network className="h-3.5 w-3.5 text-violet-500" />
              全体図
            </button>
          </div>

          {showAddBoard && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!newBoardName.trim()) return;
                addBoard({
                  name: newBoardName,
                  category: newBoardCat,
                  episodeOrScope: newBoardScope,
                  color: newBoardColor,
                });
                setNewBoardName('');
                setNewBoardScope('');
                setShowAddBoard(false);
              }}
              className={`border-b p-3 space-y-2 ${
                isLight
                  ? 'border-slate-200 bg-slate-50'
                  : 'border-slate-800 bg-slate-950/80'
              }`}
            >
              <div className="text-[11px] font-semibold text-indigo-500">
                新規フローチャート（ルート・話数）
              </div>
              <input
                type="text"
                autoFocus
                required
                placeholder="例: 聖女ルート / 魔王編 / 第3話"
                value={newBoardName}
                onChange={(e) => setNewBoardName(e.target.value)}
                className={`w-full rounded-md border px-2.5 py-1.5 text-xs outline-none focus:border-indigo-500 ${
                  isLight
                    ? 'border-slate-300 bg-white text-slate-900'
                    : 'border-slate-700 bg-slate-900 text-white'
                }`}
              />
              <div className="grid grid-cols-2 gap-1.5">
                <input
                  type="text"
                  list="board-cat-presets"
                  placeholder="分類 (個別ルート等)"
                  value={newBoardCat}
                  onChange={(e) => setNewBoardCat(e.target.value)}
                  className={`rounded-md border px-2 py-1 text-xs outline-none focus:border-indigo-500 ${
                    isLight
                      ? 'border-slate-300 bg-white text-slate-800'
                      : 'border-slate-700 bg-slate-900 text-slate-200'
                  }`}
                />
                <datalist id="board-cat-presets">
                  <option value="共通ルート" />
                  <option value="個別ルート" />
                  <option value="話数別" />
                  <option value="サブイベント / 探索" />
                  <option value="アイデア・設定" />
                </datalist>
                <input
                  type="text"
                  placeholder="範囲 (第3話〜等)"
                  value={newBoardScope}
                  onChange={(e) => setNewBoardScope(e.target.value)}
                  className={`rounded-md border px-2 py-1 text-xs outline-none focus:border-indigo-500 ${
                    isLight
                      ? 'border-slate-300 bg-white text-slate-800'
                      : 'border-slate-700 bg-slate-900 text-slate-200'
                  }`}
                />
              </div>

              <div className="flex items-center justify-between pt-0.5">
                <div className="flex items-center gap-1">
                  {(Object.keys(ACCENT_COLORS) as AccentColor[]).map((c) => (
                    <button
                      key={c}
                      type="button"
                      onClick={() => setNewBoardColor(c)}
                      style={{ backgroundColor: ACCENT_COLORS[c].hex }}
                      className={`h-4 w-4 rounded-full transition-transform ${
                        newBoardColor === c
                          ? 'scale-125 ring-2 ring-indigo-500'
                          : 'opacity-65 hover:opacity-100'
                      }`}
                    />
                  ))}
                </div>
                <div className="flex gap-1">
                  <button
                    type="button"
                    onClick={() => setShowAddBoard(false)}
                    className="rounded px-2 py-1 text-[11px] text-slate-400 hover:text-slate-600"
                  >
                    閉じる
                  </button>
                  <button
                    type="submit"
                    className="rounded bg-indigo-600 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-indigo-500"
                  >
                    作成
                  </button>
                </div>
              </div>
            </form>
          )}

          {/* フローチャート一覧（カテゴリ別） */}
          <div className="flex-1 overflow-y-auto px-2.5 py-2 space-y-3">
            {groupedBoards.map((group) => (
              <div key={group.category} className="space-y-1">
                <div className="flex items-center justify-between px-1.5 text-[10.5px] font-bold uppercase tracking-wider text-slate-400">
                  <span>{group.category}</span>
                  <span>{group.items.length}</span>
                </div>

                {group.items.map((b) => {
                  const isActive = b.id === project.activeBoardId;
                  const cardCount = b.nodes.filter((n) => n.data.kind !== 'lane').length;
                  const theme = ACCENT_COLORS[b.color] ?? ACCENT_COLORS.indigo;

                  return (
                    <div
                      key={b.id}
                      onClick={() => setActiveBoard(b.id)}
                      className={`group flex cursor-pointer items-start justify-between gap-1.5 rounded-xl border px-2.5 py-2 transition ${
                        isActive
                          ? isLight
                            ? 'border-indigo-400 bg-indigo-50/90 shadow-xs'
                            : 'border-indigo-500/70 bg-indigo-950/50 shadow-sm'
                          : isLight
                          ? 'border-transparent hover:border-slate-200 hover:bg-slate-100/80'
                          : 'border-transparent hover:border-slate-800 hover:bg-slate-800/60'
                      }`}
                    >
                      <div className="flex items-start gap-2 min-w-0 flex-1">
                        <span
                          style={{ backgroundColor: theme.hex }}
                          className="mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full"
                        />
                        <div className="min-w-0 flex-1">
                          <div
                            className={`truncate text-xs font-semibold ${
                              isActive
                                ? isLight
                                  ? 'text-indigo-950'
                                  : 'text-white'
                                : isLight
                                ? 'text-slate-800'
                                : 'text-slate-200'
                            }`}
                          >
                            {b.name}
                          </div>
                          <div className="flex items-center gap-1.5 text-[10.5px] text-slate-400">
                            {b.episodeOrScope && (
                              <span className="truncate">{b.episodeOrScope}</span>
                            )}
                            <span>({cardCount}ノード)</span>
                          </div>
                        </div>
                      </div>

                      <div
                        onClick={(e) => e.stopPropagation()}
                        className="hidden group-hover:flex items-center gap-0.5 shrink-0"
                      >
                        <button
                          type="button"
                          onClick={() => moveBoardOrder(b.id, 'up')}
                          title="上へ移動"
                          className="rounded p-0.5 text-slate-400 hover:bg-slate-500/20 hover:text-indigo-500"
                        >
                          <ChevronUp className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => moveBoardOrder(b.id, 'down')}
                          title="下へ移動"
                          className="rounded p-0.5 text-slate-400 hover:bg-slate-500/20 hover:text-indigo-500"
                        >
                          <ChevronDown className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => duplicateBoard(b.id)}
                          title="このルートを複製して派生ルートを作成"
                          className="rounded p-0.5 text-slate-400 hover:bg-slate-500/20 hover:text-indigo-500"
                        >
                          <Copy className="h-3 w-3" />
                        </button>
                        {project.boards.length > 1 && (
                          <button
                            type="button"
                            onClick={() => {
                              if (confirm(`ボード「${b.name}」を削除しますか？`)) {
                                deleteBoard(b.id);
                              }
                            }}
                            title="削除"
                            className="rounded p-0.5 text-slate-400 hover:bg-rose-500/20 hover:text-rose-500"
                          >
                            <Trash2 className="h-3 w-3" />
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            ))}
          </div>

          {incomingLinks.length > 0 && (
            <div
              className={`border-t px-3 py-2.5 space-y-1.5 ${
                isLight
                  ? 'border-slate-200 bg-violet-50/50'
                  : 'border-slate-800 bg-slate-950/70'
              }`}
            >
              <div
                className={`flex items-center gap-1 text-[10.5px] font-semibold ${
                  isLight ? 'text-violet-700' : 'text-violet-300'
                }`}
              >
                <CornerLeftUp className="h-3 w-3" />
                <span>このルートへの流入・分岐元</span>
              </div>
              <div className="space-y-1 max-h-24 overflow-y-auto">
                {incomingLinks.map((link) => (
                  <button
                    key={`${link.sourceBoardId}_${link.sourceNodeId}`}
                    type="button"
                    onClick={() =>
                      setActiveBoard(link.sourceBoardId, link.sourceNodeId)
                    }
                    className={`flex w-full items-center justify-between gap-1 rounded-md border px-2 py-1 text-left text-[11px] transition ${
                      isLight
                        ? 'bg-white border-slate-200 text-slate-700 hover:border-violet-400'
                        : 'bg-slate-900 border-slate-800 text-slate-300 hover:border-violet-500/50 hover:text-white'
                    }`}
                  >
                    <span className="truncate">
                      {link.sourceBoardName} / {link.sourceNodeTitle}
                    </span>
                    <ArrowUpRight className="h-3 w-3 shrink-0 text-violet-500" />
                  </button>
                ))}
              </div>
            </div>
          )}
        </>
      )}

      {/* フッター：サンプル復元 */}
      <div
        className={`border-t px-3 py-2 flex items-center justify-between text-[11px] text-slate-400 ${
          isLight ? 'border-slate-200' : 'border-slate-800/80'
        }`}
      >
        {saveFailed ? (
          <span className="text-red-500">保存に失敗</span>
        ) : (
          <span>自動保存有効</span>
        )}
        <button
          type="button"
          onClick={() => {
            if (
              confirm(
                'サンプルプロジェクト（共通・聖女・勇者ルート例）を新しく追加しますか？'
              )
            ) {
              resetSampleProject();
            }
          }}
          className="inline-flex items-center gap-1 hover:text-indigo-500 transition"
        >
          <RotateCcw className="h-3 w-3" />
          サンプル追加
        </button>
      </div>

      {/* 新規プロジェクト作成モーダル */}
      {showNewProjModal && (
        <div
          data-modal-open="true"
          onClick={() => setShowNewProjModal(false)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4 text-slate-100"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="theme-surface text-slate-100 w-full max-w-md rounded-2xl border border-slate-700 bg-slate-900 p-5 shadow-2xl space-y-4"
          >
            <h2 className="text-base font-bold text-slate-50">
              新規プロジェクトを作成
            </h2>
            <div className="space-y-3">
              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1">
                  プロジェクト名
                </label>
                <input
                  type="text"
                  autoFocus
                  placeholder="例: 新作RPGシナリオ / クトゥルフ探索卓 / 第1期プロット"
                  value={newProjName}
                  onChange={(e) => setNewProjName(e.target.value)}
                  className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-50 outline-none focus:border-indigo-500"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1.5">
                  用途テンプレート（軸ラベルと初期カスタム項目を最適化）
                </label>
                <div className="grid grid-cols-1 gap-2">
                  {(Object.keys(CUSTOM_FIELD_PRESETS) as ProjectDomainPreset[]).map(
                    (key) => {
                      const preset = CUSTOM_FIELD_PRESETS[key];
                      const active = newProjPreset === key;
                      return (
                        <button
                          key={key}
                          type="button"
                          onClick={() => setNewProjPreset(key)}
                          className={`rounded-xl border px-3 py-2 text-left transition ${
                            active
                              ? 'border-indigo-500 bg-indigo-950/60 text-slate-50'
                              : 'border-slate-800 bg-slate-950/60 text-slate-300 hover:border-slate-700'
                          }`}
                        >
                          <div className="text-xs font-bold">{preset.label}</div>
                          <div className="text-[11px] text-slate-400 mt-0.5">
                            軸: {preset.locationAxisLabel} / {preset.timeAxisLabel} /{' '}
                            {preset.phaseAxisLabel}
                          </div>
                        </button>
                      );
                    }
                  )}
                </div>
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowNewProjModal(false)}
                className="rounded-lg px-3 py-1.5 text-xs text-slate-300 hover:bg-slate-800"
              >
                キャンセル
              </button>
              <button
                type="button"
                onClick={() => {
                  createProject(newProjName || '新規プロジェクト', newProjPreset);
                  setNewProjName('');
                  setShowNewProjModal(false);
                }}
                className="rounded-lg bg-indigo-600 px-4 py-1.5 text-xs font-semibold text-white hover:bg-indigo-500"
              >
                作成して開く
              </button>
            </div>
          </div>
        </div>
      )}
    </aside>
  );
};
