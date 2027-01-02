import { applySpoilers, expandAll, expandOneStep, unmaskUpTo } from '../../utils/spoiler';
import { BulkInspector } from './BulkInspector';
import React, { useMemo, useState } from 'react';
import {
  MapPin,
  Clock,
  Sparkles,
  Tag,
  ExternalLink,
  Copy,
  Trash2,
  SlidersHorizontal,
  GitBranch,
  Layers,
  Info,
  Link2,
  Unlink,
  Minimize2,
  Maximize2,
  Plus,
  Scan,
  RefreshCw,
  Users,
  ImagePlus,
  X,
} from 'lucide-react';
import { useFlowStore } from '../../store/useFlowStore';
import {
  ACCENT_COLORS,
  EDGE_CURVE_STYLE_META,
  ENTITY_KIND_META,
  MERMAID_COLOR_PRESETS,
  NODE_KIND_META,
  NODE_SHAPE_META,
  UI_THEMES,
  hasCustomColors,
  normalizeHex,
} from '../../utils/colors';
import type {
  AccentColor,
  EdgeArrowType,
  EdgeCurveStyle,
  EdgeLabelPosition,
  EdgeLabelStyle,
  EdgeLineStyle,
  ExternalModuleRef,
  FlowEntityKind,
  FlowNodeKind,
  NodeBorderStyle,
  NodeShape,
} from '../../types/flowchart';

const EMOJI_SUGGESTIONS = [
  '🧭', '⚔️', '🌙', '✨', '🛡️', '👑', '🔮', '📖', '🎭', '🔥',
  '❄️', '🌿', '🏛️', '🏰', '📍', '💎', '👤', '🗝️', '🏫', '🏠',
];

function resizeAvatarFile(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const size = 160;
        const canvas = document.createElement('canvas');
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Canvas context unavailable'));
          return;
        }
        const minSide = Math.min(img.width, img.height);
        const sx = (img.width - minSide) / 2;
        const sy = (img.height - minSide) / 2;
        ctx.drawImage(img, sx, sy, minSide, minSide, 0, 0, size, size);
        resolve(canvas.toDataURL('image/jpeg', 0.82));
      };
      img.onerror = () => reject(new Error('画像の読み込みに失敗しました'));
      img.src = String(reader.result);
    };
    reader.onerror = () => reject(new Error('ファイルの読み込みに失敗しました'));
    reader.readAsDataURL(file);
  });
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  const closed = useFlowStore(s => s.ui.closedSections);
  const setUi = useFlowStore(s => s.setUi);
  const open = !closed.includes(title);
  return (
    <details open={open} className="space-y-2">
      <summary className="cursor-pointer font-bold" onClick={e => {
        e.preventDefault();
        setUi({ closedSections: open ? [...closed, title] : closed.filter(t => t !== title) });
      }}>{title}</summary>
      {children}
    </details>
  );
}

interface RightInspectorProps {
  onOpenCustomFields: () => void;
  onOpenDefaultsSettings: () => void;
}

const EDGE_QUICK_LABELS = [
  '選択肢A',
  '選択肢B',
  '成功',
  '失敗',
  '条件達成',
  '条件未達',
  '次のターンへ',
];

const TIME_QUICK_CHIPS = [
  'Turn 1',
  'Turn 2',
  'Turn 3',
  '1日目 朝',
  '1日目 昼',
  '1日目 夜',
];

const PHASE_QUICK_CHIPS = ['春', '夏', '秋', '冬', '第1話', '第2話', '第3話', '探索'];

export const RightInspector: React.FC<RightInspectorProps> = ({
  onOpenCustomFields,
  onOpenDefaultsSettings,
}) => {
  const uiTheme = useFlowStore((s) => s.uiTheme);
  const defaults = useFlowStore((s) => s.defaults);
  const isLight = UI_THEMES[uiTheme].isLight;

  const project = useFlowStore((s) =>
    s.projects.find((p) => p.id === s.activeProjectId) ?? s.projects[0]
  );
  const board = useMemo(
    () =>
      project.boards.find((b) => b.id === project.activeBoardId) ??
      project.boards[0],
    [project]
  );

  const selectedNodeId = useFlowStore((s) => s.selectedNodeId);
  const selectedEdgeId = useFlowStore((s) => s.selectedEdgeId);
  const selectedEntityId = useFlowStore((s) => s.selectedEntityId);
  const setSelectedEntityId = useFlowStore((s) => s.setSelectedEntityId);

  const createEntity = useFlowStore((s) => s.createEntity);
  const updateEntity = useFlowStore((s) => s.updateEntity);
  const deleteEntity = useFlowStore((s) => s.deleteEntity);
  const toggleEntityOnNodes = useFlowStore((s) => s.toggleEntityOnNodes);
  const updateNodeData = useFlowStore((s) => s.updateNodeData);
  const toggleNodeMinimized = useFlowStore((s) => s.toggleNodeMinimized);
  const duplicateNode = useFlowStore((s) => s.duplicateNode);
  const deleteNode = useFlowStore((s) => s.deleteNode);
  const connectNodesDirect = useFlowStore((s) => s.connectNodesDirect);
  const startConnectFromNode = useFlowStore((s) => s.startConnectFromNode);
  const disconnectAllNodeEdges = useFlowStore((s) => s.disconnectAllNodeEdges);
  const updateEdgeProps = useFlowStore((s) => s.updateEdgeProps);
  const deleteEdge = useFlowStore((s) => s.deleteEdge);
  const updateBoardMeta = useFlowStore((s) => s.updateBoardMeta);
  const setActiveBoard = useFlowStore((s) => s.setActiveBoard);
  const setSelectedNodeId = useFlowStore((s) => s.setSelectedNodeId);
  const laneLinkTargetLaneId = useFlowStore((s) => s.laneLinkTargetLaneId);
  const startLaneLinkMode = useFlowStore((s) => s.startLaneLinkMode);
  const toggleNodeInLane = useFlowStore((s) => s.toggleNodeInLane);
  const setLaneLinkedNodes = useFlowStore((s) => s.setLaneLinkedNodes);
  const linkNodesInsideLane = useFlowStore((s) => s.linkNodesInsideLane);
  const autoLinkLaneByAttributes = useFlowStore((s) => s.autoLinkLaneByAttributes);
  const fitLaneToLinkedNodes = useFlowStore((s) => s.fitLaneToLinkedNodes);
  const setLaneAutoFit = useFlowStore((s) => s.setLaneAutoFit);
  const toggleLaneCollapsed = useFlowStore((s) => s.toggleLaneCollapsed);

  const [chosenTargetId, setQuickConnectTargetId] = useState('');
  const [quickConnectLabel, setQuickConnectLabel] = useState('');
  const [quickLaneNodeId, setQuickLaneNodeId] = useState('');
  const [entityTagInput, setEntityTagInput] = useState('');
  const [newEntityNameQuick, setNewEntityNameQuick] = useState('');
  const [extRefModule, setExtRefModule] = useState<ExternalModuleRef['module']>('ecomap');
  const [extRefLabel, setExtRefLabel] = useState('');

  const setSpoiler = useFlowStore(s => s.setSpoiler);
  const applySpoilerChange = useFlowStore(s => s.applySpoilerChange);
  const boards = useMemo(() => project.boards.map(applySpoilers), [project.boards]);
  const visibleBoard = boards.find(b => b.id === board.id)!;
  const selectedNodes = visibleBoard.nodes.filter(n => n.selected);
  const selectedEdges = visibleBoard.edges.filter(e => e.selected);
  const selectedNodeIdSet = useMemo(() => new Set(selectedNodes.map(n => n.id)), [selectedNodes]);
  const containedEdges = useMemo(
    () =>
      selectedNodes.length >= 2
        ? visibleBoard.edges.filter(
            (e) => selectedNodeIdSet.has(e.source) && selectedNodeIdSet.has(e.target)
          )
        : [],
    [selectedNodes.length, visibleBoard.edges, selectedNodeIdSet]
  );
  const selectedNode = selectedNodes[0] ?? visibleBoard.nodes.find(n => n.id === selectedNodeId);

  const selectedEdge = useMemo(
    () => selectedEdges[0] ?? visibleBoard.edges.find((e) => e.id === selectedEdgeId) ?? null,
    [selectedEdges, visibleBoard.edges, selectedEdgeId]
  );

  // プロジェクト全体で使われている「場所」「ルートタグ」「季節/話数」を自動サジェスト用に収集
  const suggestions = useMemo(() => {
    const locations = new Set<string>();
    const routes = new Set<string>();
    const phases = new Set<string>();

    for (const b of boards) {
      if (b.defaultLocation) locations.add(b.defaultLocation);
      for (const n of b.nodes) {
        if (n.data.spoilerMasked) continue;
        if (n.data.location) locations.add(n.data.location);
        if (n.data.routeTag) routes.add(n.data.routeTag);
        if (n.data.seasonOrPhase) phases.add(n.data.seasonOrPhase);
      }
    }
    return {
      locations: Array.from(locations),
      routes: Array.from(routes),
      phases: Array.from(phases),
    };
  }, [boards]);

  const panelClass = isLight
    ? 'border-slate-200 bg-white/95 text-slate-800'
    : 'border-slate-800 bg-slate-900/95 text-slate-100';

  const headerBorderClass = isLight ? 'border-slate-200' : 'border-slate-800';

  const inputClass = isLight
    ? 'border-slate-300 bg-white text-slate-900 focus:border-indigo-500'
    : 'border-slate-700 bg-slate-950 text-white focus:border-indigo-500';

  const subBoxClass = isLight
    ? 'border-slate-200 bg-slate-50/90'
    : 'border-slate-800 bg-slate-950/60';

  const labelTextClass = isLight ? 'text-slate-600' : 'text-slate-300';

  const allLanes = useMemo(
    () => visibleBoard.nodes.filter((n) => n.data.kind === 'lane'),
    [visibleBoard.nodes]
  );

  if (
    selectedNodes.length >= 2 ||
    selectedEdges.length >= 2 ||
    (selectedNodes.length >= 1 && selectedEdges.length >= 1)
  ) {
    return (
      <BulkInspector
        nodes={selectedNodes}
        edges={selectedEdges}
        containedEdges={containedEdges}
        allLanes={allLanes}
        project={project}
        activeBoardId={board.id}
        isLight={isLight}
        panelClass={panelClass}
        inputClass={inputClass}
        subBoxClass={subBoxClass}
        labelTextClass={labelTextClass}
        headerBorderClass={headerBorderClass}
        onOpenCustomFields={onOpenCustomFields}
        onOpenDefaultsSettings={onOpenDefaultsSettings}
      />
    );
  }

  // 0) 名簿エンティティ（登場人物・場所・要素マスター）選択時の編集パネル
  const selectedEntity = selectedEntityId
    ? (project.entities ?? []).find((e) => e.id === selectedEntityId) ?? null
    : null;
  if (selectedEntity && !selectedNode && !selectedEdge) {
    const appearingScenes: { boardId: string; boardName: string; nodeId: string; title: string }[] = [];
    for (const b of boards) {
      for (const n of b.nodes) {
        if (n.data.kind !== 'lane' && !n.data.spoilerMasked && n.data.entityIds?.includes(selectedEntity.id)) {
          appearingScenes.push({
            boardId: b.id,
            boardName: b.name,
            nodeId: n.id,
            title: n.data.title || '無題',
          });
        }
      }
    }

    const handleAvatarUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0];
      if (!file) return;
      try {
        const dataUrl = await resizeAvatarFile(file);
        updateEntity(selectedEntity.id, { avatarDataUrl: dataUrl });
      } catch (err) {
        alert(err instanceof Error ? err.message : '画像の処理に失敗しました');
      }
      e.target.value = '';
    };

    const handleAddEntityTag = () => {
      const clean = entityTagInput.trim().replace(/^#/, '');
      if (!clean) return;
      if (!selectedEntity.tags.includes(clean)) {
        updateEntity(selectedEntity.id, { tags: [...selectedEntity.tags, clean] });
      }
      setEntityTagInput('');
    };

    return (
      <aside className={`flex h-full w-80 shrink-0 flex-col border-l transition-colors ${panelClass}`}>
        <div className={`flex items-center justify-between border-b px-3.5 py-2.5 ${headerBorderClass}`}>
          <div className="flex items-center gap-1.5">
            <Users className="h-4 w-4 text-indigo-500" />
            <span className="text-xs font-bold">名簿キャラクター・要素設定</span>
          </div>
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => {
                if (confirm(`「${selectedEntity.name}」を名簿から削除しますか？`)) {
                  deleteEntity(selectedEntity.id);
                }
              }}
              title="名簿から削除"
              className="rounded-md p-1.5 text-rose-500 hover:bg-rose-500/15 transition"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setSelectedEntityId(null)}
              title="閉じる"
              className="rounded-md p-1.5 text-slate-400 hover:bg-slate-500/15 transition"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-3.5 space-y-3.5 text-xs">
          {/* アバター画像・絵文字・カラー */}
          <div className={`rounded-xl border p-3 space-y-2.5 ${subBoxClass}`}>
            <div className="flex items-center gap-3">
              <div
                style={{ borderColor: ACCENT_COLORS[selectedEntity.color]?.hex }}
                className="flex h-14 w-14 shrink-0 items-center justify-center overflow-hidden rounded-full border-2 bg-slate-800/40 text-2xl font-bold"
              >
                {selectedEntity.avatarDataUrl ? (
                  <img
                    src={selectedEntity.avatarDataUrl}
                    alt={selectedEntity.name}
                    className="h-full w-full object-cover"
                  />
                ) : (
                  selectedEntity.avatarEmoji || selectedEntity.name[0] || '?'
                )}
              </div>
              <div className="flex-1 space-y-1.5">
                <div className="flex items-center gap-1.5">
                  <label className="cursor-pointer inline-flex items-center gap-1 rounded-lg bg-indigo-600 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-indigo-500 transition">
                    <ImagePlus className="h-3 w-3" />
                    画像設定
                    <input type="file" accept="image/*" onChange={handleAvatarUpload} className="hidden" />
                  </label>
                  {selectedEntity.avatarDataUrl && (
                    <button
                      type="button"
                      onClick={() => updateEntity(selectedEntity.id, { avatarDataUrl: undefined })}
                      className="rounded-lg border border-rose-500/40 px-2 py-1 text-[11px] text-rose-400 hover:bg-rose-500/10"
                    >
                      解除
                    </button>
                  )}
                </div>
                <div className="flex flex-wrap gap-1">
                  {EMOJI_SUGGESTIONS.slice(0, 10).map((em) => (
                    <button
                      key={em}
                      type="button"
                      onClick={() =>
                        updateEntity(selectedEntity.id, {
                          avatarEmoji: em,
                          avatarDataUrl: undefined,
                        })
                      }
                      className="rounded px-1 py-0.5 text-xs hover:bg-indigo-500/20"
                    >
                      {em}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="flex items-center justify-between gap-2 pt-1">
              <select
                value={selectedEntity.kind}
                onChange={(e) =>
                  updateEntity(selectedEntity.id, {
                    kind: e.target.value as FlowEntityKind,
                  })
                }
                className={`rounded-lg border px-2 py-1 text-[11px] outline-none ${inputClass}`}
              >
                {(Object.keys(ENTITY_KIND_META) as FlowEntityKind[]).map((k) => (
                  <option key={k} value={k}>
                    {ENTITY_KIND_META[k].label}
                  </option>
                ))}
              </select>
              <div className="flex items-center gap-1">
                {(Object.keys(ACCENT_COLORS) as AccentColor[]).map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => updateEntity(selectedEntity.id, { color: c })}
                    style={{ backgroundColor: ACCENT_COLORS[c].hex }}
                    className={`h-4 w-4 rounded-full transition ${
                      selectedEntity.color === c
                        ? 'scale-115 ring-2 ring-indigo-500'
                        : 'opacity-65 hover:opacity-100'
                    }`}
                  />
                ))}
              </div>
            </div>
          </div>

          <div className="space-y-2.5">
            <div>
              <label className={`block text-[11px] font-semibold mb-1 ${labelTextClass}`}>
                名前 / 名称
              </label>
              <input
                type="text"
                value={selectedEntity.name}
                onChange={(e) => updateEntity(selectedEntity.id, { name: e.target.value })}
                className={`w-full rounded-lg border px-2.5 py-1.5 font-semibold outline-none ${inputClass}`}
              />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className={`block text-[11px] font-semibold mb-1 ${labelTextClass}`}>
                  ふりがな / 通称
                </label>
                <input
                  type="text"
                  value={selectedEntity.ruby}
                  onChange={(e) => updateEntity(selectedEntity.id, { ruby: e.target.value })}
                  className={`w-full rounded-lg border px-2 py-1.5 outline-none ${inputClass}`}
                />
              </div>
              <div>
                <label className={`block text-[11px] font-semibold mb-1 ${labelTextClass}`}>
                  所属 / 陣営
                </label>
                <input
                  type="text"
                  value={selectedEntity.affiliation}
                  onChange={(e) =>
                    updateEntity(selectedEntity.id, { affiliation: e.target.value })
                  }
                  className={`w-full rounded-lg border px-2 py-1.5 outline-none ${inputClass}`}
                />
              </div>
            </div>
            <div>
              <label className={`block text-[11px] font-semibold mb-1 ${labelTextClass}`}>
                役割 / 立場
              </label>
              <input
                type="text"
                value={selectedEntity.role}
                onChange={(e) => updateEntity(selectedEntity.id, { role: e.target.value })}
                className={`w-full rounded-lg border px-2.5 py-1.5 outline-none ${inputClass}`}
              />
            </div>
            <div>
              <label className={`block text-[11px] font-semibold mb-1 ${labelTextClass}`}>
                一言キャッチコピー・特徴
              </label>
              <input
                type="text"
                value={selectedEntity.tagline}
                onChange={(e) => updateEntity(selectedEntity.id, { tagline: e.target.value })}
                className={`w-full rounded-lg border px-2.5 py-1.5 outline-none ${inputClass}`}
              />
            </div>
            <div>
              <label className={`block text-[11px] font-semibold mb-1 ${labelTextClass}`}>
                詳細設定・メモ
              </label>
              <textarea
                rows={4}
                value={selectedEntity.bio}
                onChange={(e) => updateEntity(selectedEntity.id, { bio: e.target.value })}
                className={`w-full rounded-lg border px-2.5 py-1.5 outline-none resize-y ${inputClass}`}
              />
            </div>

            {/* タグ */}
            <div className="space-y-1">
              <label className={`block text-[11px] font-semibold ${labelTextClass}`}>タグ</label>
              <div className="flex flex-wrap gap-1">
                {selectedEntity.tags.map((t) => (
                  <span
                    key={t}
                    className="inline-flex items-center gap-1 rounded-full bg-indigo-500/20 px-2 py-0.5 text-[10.5px] font-medium text-indigo-300"
                  >
                    #{t}
                    <button
                      type="button"
                      onClick={() =>
                        updateEntity(selectedEntity.id, {
                          tags: selectedEntity.tags.filter((x) => x !== t),
                        })
                      }
                    >
                      <X className="h-2.5 w-2.5" />
                    </button>
                  </span>
                ))}
              </div>
              <div className="flex gap-1">
                <input
                  type="text"
                  value={entityTagInput}
                  onChange={(e) => setEntityTagInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && !e.nativeEvent.isComposing) {
                      e.preventDefault();
                      handleAddEntityTag();
                    }
                  }}
                  placeholder="タグを入力してEnter..."
                  className={`flex-1 rounded-lg border px-2 py-1 text-[11px] outline-none ${inputClass}`}
                />
                <button
                  type="button"
                  onClick={handleAddEntityTag}
                  className="rounded-lg bg-indigo-600 px-2 py-1 text-white hover:bg-indigo-500"
                >
                  <Plus className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          </div>

          {/* 登場シーン一覧 */}
          <div className={`rounded-xl border p-3 space-y-2 ${subBoxClass}`}>
            <div className="text-[11px] font-bold">
              登場しているシーン ({appearingScenes.length}件)
            </div>
            {appearingScenes.length === 0 ? (
              <p className="text-[10.5px] text-slate-400">
                まだシーンに紐づけられていません。左パネルの名簿からカードへドラッグ＆ドロップするか、シーン編集画面で追加できます。
              </p>
            ) : (
              <div className="space-y-1 max-h-40 overflow-y-auto">
                {appearingScenes.map((sc) => (
                  <button
                    key={`${sc.boardId}_${sc.nodeId}`}
                    type="button"
                    onClick={() => setActiveBoard(sc.boardId, sc.nodeId)}
                    className={`flex w-full items-center justify-between gap-1.5 rounded-lg border px-2 py-1 text-left text-[11px] transition ${
                      isLight
                        ? 'border-slate-200 bg-white hover:border-indigo-400'
                        : 'border-slate-800 bg-slate-900 hover:border-indigo-500'
                    }`}
                  >
                    <span className="truncate font-medium">{sc.title}</span>
                    <span className="shrink-0 text-[10px] text-indigo-400">
                      {sc.boardName}
                    </span>
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      </aside>
    );
  }

  // 1) ノード選択時の編集パネル
  if (selectedNode) {
    const { data } = selectedNode;
    const isLane = data.kind === 'lane';
    const spoilerButtons = !isLane && (
      <div className="flex flex-wrap gap-2 text-xs">
        <button className={`flex-1 rounded-lg border py-1.5 ${subBoxClass}`}
          onClick={() => setSpoiler([selectedNode.id], { spoilerMasked: !data.spoilerMasked })}>
          {data.spoilerMasked ? '伏せ字を解除' : '伏せ字にする'}
        </button>
        {data.branchCollapsed ? (
          <>
            <button className={`flex-1 rounded-lg border py-1.5 ${subBoxClass}`}
              onClick={() => applySpoilerChange((nodes, edges) => expandOneStep(nodes, edges, selectedNode.id))}>1段展開</button>
            <button className={`flex-1 rounded-lg border py-1.5 ${subBoxClass}`}
              onClick={() => applySpoilerChange((nodes, edges) => expandAll(nodes, edges, selectedNode.id))}>全展開</button>
          </>
        ) : (
          <button className={`flex-1 rounded-lg border py-1.5 ${subBoxClass}`}
            onClick={() => setSpoiler([selectedNode.id], { branchCollapsed: true })}>以降を非表示</button>
        )}
        <button className={`w-full rounded-lg border py-1.5 disabled:opacity-50 ${subBoxClass}`}
          disabled={unmaskUpTo(board.nodes, board.edges, selectedNode.id).every((n, i) => n === board.nodes[i])}
          onClick={() => applySpoilerChange((nodes, edges) => unmaskUpTo(nodes, edges, selectedNode.id))}>
          ここまでの伏せ字を解除
        </button>
      </div>
    );
    if (!isLane && data.spoilerMasked) {
      return (
        <aside className={`h-full w-80 shrink-0 space-y-4 border-l p-3.5 text-xs ${panelClass}`}>
          {spoilerButtons}
          <p>伏せ字を解除すると編集できます。</p>
        </aside>
      );
    }
    const targetLinkBoard = boards.find((b) => b.id === data.linkedBoardId);

    const otherCardNodes = visibleBoard.nodes.filter(
      (n) => n.id !== selectedNode.id && n.data.kind !== 'lane'
    );
    const quickConnectTargetId = otherCardNodes.find(n => n.id === chosenTargetId)?.id ?? '';
    const laneNodes = board.nodes.filter((n) => n.data.kind === 'lane');
    const linkedNodeIds = isLane ? data.laneLinkedNodeIds ?? [] : [];
    const unlinkedCardNodes = isLane
      ? otherCardNodes.filter((n) => !linkedNodeIds.includes(n.id))
      : [];
    const isLaneAutoFit = data.laneAutoFit !== false;
    const isPickingForThisLane = isLane && laneLinkTargetLaneId === selectedNode.id;
    const nodeTitleById = new Map(
      visibleBoard.nodes.map((n) => [n.id, n.data.title || '（無題）'])
    );
    const incomingEdges = board.edges.filter((e) => e.target === selectedNode.id);
    const outgoingEdges = board.edges.filter((e) => e.source === selectedNode.id);

    return (
      <aside className={`flex h-full w-80 shrink-0 flex-col border-l transition-colors ${panelClass}`}>
        <div className={`flex items-center justify-between border-b px-3.5 py-2.5 ${headerBorderClass}`}>
          <div className="flex items-center gap-1.5">
            {isLane ? (
              <Layers className="h-4 w-4 text-sky-500" />
            ) : (
              <GitBranch className="h-4 w-4 text-indigo-500" />
            )}
            <span className="text-xs font-bold">
              {isLane ? 'レーン・枠の編集' : 'ノード詳細・接続・時間'}
            </span>
          </div>
          <div className="flex items-center gap-1">
            {!isLane && (
              <button
                type="button"
                onClick={() => toggleNodeMinimized(selectedNode.id)}
                title={data.minimized ? '通常表示に展開' : '最小表示に折りたたむ'}
                className={`rounded-md p-1.5 transition ${
                  isLight
                    ? 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                    : 'text-slate-300 hover:bg-slate-800 hover:text-white'
                }`}
              >
                {data.minimized ? (
                  <Maximize2 className="h-3.5 w-3.5" />
                ) : (
                  <Minimize2 className="h-3.5 w-3.5" />
                )}
              </button>
            )}
            <button
              type="button"
              onClick={() => duplicateNode(selectedNode.id)}
              title="ノードを複製"
              className={`rounded-md p-1.5 transition ${
                isLight
                  ? 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                  : 'text-slate-300 hover:bg-slate-800 hover:text-white'
              }`}
            >
              <Copy className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => deleteNode(selectedNode.id)}
              title="ノードを削除"
              className="rounded-md p-1.5 text-rose-500 hover:bg-rose-500/15 transition"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-3.5 space-y-4 text-xs">
          {spoilerButtons}
          {/* 基本タイトル・種別・色 */}
          <Section title="基本">
          <div className="space-y-2.5">
            <div>
              <label className={`block text-[11px] font-semibold mb-1 ${labelTextClass}`}>
                タイトル
              </label>
              <textarea
                rows={2}
                value={data.title}
                onChange={(e) =>
                  updateNodeData(selectedNode.id, { title: e.target.value })
                }
                placeholder="シーン名・イベント名"
                className={`w-full rounded-lg border px-2.5 py-1.5 text-xs font-medium outline-none ${inputClass}`}
              />
            </div>

            {isLane ? (
              <div className="space-y-2">
                <div>
                  <label className={`block text-[11px] font-semibold mb-1 ${labelTextClass}`}>
                    サブタイトル・補足
                  </label>
                  <input
                    type="text"
                    value={data.laneSubtitle ?? ''}
                    onChange={(e) =>
                      updateNodeData(selectedNode.id, {
                        laneSubtitle: e.target.value,
                      })
                    }
                    placeholder="例: 導入フェーズ・自由行動パート"
                    className={`w-full rounded-lg border px-2.5 py-1.5 text-xs outline-none ${inputClass}`}
                  />
                </div>
                <div>
                  <label className={`block text-[11px] font-semibold mb-1 ${labelTextClass}`}>
                    ルート区分タグ（自動リンクの基準）
                  </label>
                  <input
                    type="text"
                    list="route-tag-suggestions"
                    value={data.routeTag}
                    onChange={(e) =>
                      updateNodeData(selectedNode.id, { routeTag: e.target.value })
                    }
                    placeholder="例: 共通 / 聖女ルート"
                    className={`w-full rounded-lg border px-2.5 py-1.5 text-xs outline-none ${inputClass}`}
                  />
                </div>
                <button
                  type="button"
                  onClick={() => toggleLaneCollapsed(selectedNode.id)}
                  className={`w-full rounded-lg border px-2.5 py-1.5 text-[11px] font-semibold transition ${
                    data.laneCollapsed
                      ? 'border-amber-500 bg-amber-500/20 text-amber-300'
                      : isLight
                      ? 'border-slate-300 bg-white text-slate-700 hover:border-indigo-400'
                      : 'border-slate-700 bg-slate-900 text-slate-200 hover:border-indigo-400'
                  }`}
                >
                  {data.laneCollapsed
                    ? '折りたたみを展開する'
                    : '枠を折りたたんで集約エッジ表示にする'}
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className={`block text-[11px] font-semibold mb-1 ${labelTextClass}`}>
                    ノード種別
                  </label>
                  <select
                    value={data.kind}
                    onChange={(e) => {
                      const nextKind = e.target.value as FlowNodeKind;
                      updateNodeData(selectedNode.id, {
                        kind: nextKind,
                        color: NODE_KIND_META[nextKind].defaultColor,
                      });
                    }}
                    className={`w-full rounded-lg border px-2 py-1.5 text-xs outline-none ${inputClass}`}
                  >
                    {(Object.keys(NODE_KIND_META) as FlowNodeKind[])
                      .filter((k) => k !== 'lane')
                      .map((k) => (
                        <option key={k} value={k}>
                          {NODE_KIND_META[k].label}
                        </option>
                      ))}
                  </select>
                </div>

                <div>
                  <label className={`block text-[11px] font-semibold mb-1 ${labelTextClass}`}>
                    <span className="inline-flex items-center gap-1">
                      <Tag className="h-3 w-3 text-indigo-500" />
                      ルート区分
                    </span>
                  </label>
                  <input
                    type="text"
                    list="route-tag-suggestions"
                    value={data.routeTag}
                    onChange={(e) =>
                      updateNodeData(selectedNode.id, { routeTag: e.target.value })
                    }
                    placeholder="共通 / 聖女 / 勇者..."
                    className={`w-full rounded-lg border px-2 py-1.5 text-xs outline-none ${inputClass}`}
                  />
                  <datalist id="route-tag-suggestions">
                    {suggestions.routes.map((r) => (
                      <option key={r} value={r} />
                    ))}
                  </datalist>
                </div>
              </div>
            )}
          </div>
          </Section>

            <Section title="色・スタイル">
            {/* カラーパレット（基本8色 ＋ Mermaid style風の自由配色・枠線・形状） */}
            <div className={`rounded-xl border p-2.5 space-y-2.5 ${subBoxClass}`}>
              <div className="flex items-center justify-between">
                <span className={`text-[11px] font-semibold ${labelTextClass}`}>
                  色・スタイル（Mermaid style対応）
                </span>
                {hasCustomColors(data.customColors) && (
                  <button
                    type="button"
                    onClick={() =>
                      updateNodeData(selectedNode.id, { customColors: undefined })
                    }
                    className="rounded px-1.5 py-0.5 text-[10px] font-semibold text-rose-500 hover:bg-rose-500/15 transition"
                  >
                    カスタム色リセット
                  </button>
                )}
              </div>

              {/* プリセットアクセント8色 */}
              <div className="flex items-center gap-1.5">
                {(Object.keys(ACCENT_COLORS) as AccentColor[]).map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() =>
                      updateNodeData(selectedNode.id, {
                        color: c,
                        customColors: undefined,
                      })
                    }
                    title={ACCENT_COLORS[c].label}
                    style={{ backgroundColor: ACCENT_COLORS[c].hex }}
                    className={`h-5 w-5 rounded-full transition-transform ${
                      data.color === c && !hasCustomColors(data.customColors)
                        ? 'scale-115 ring-2 ring-indigo-500 ring-offset-1'
                        : 'opacity-65 hover:opacity-100'
                    }`}
                  />
                ))}
              </div>

              {/* Mermaid風パステル・ハイコントラストプリセット */}
              <div>
                <div className="text-[10px] text-slate-400 mb-1">
                  Mermaid風パレット（背景＋枠線＋文字）
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {MERMAID_COLOR_PRESETS.map((preset) => {
                    const isSelected =
                      normalizeHex(data.customColors?.fill) === preset.fill &&
                      normalizeHex(data.customColors?.stroke) === preset.stroke;
                    return (
                      <button
                        key={preset.id}
                        type="button"
                        onClick={() =>
                          updateNodeData(selectedNode.id, {
                            customColors: {
                              fill: preset.fill,
                              stroke: preset.stroke,
                              textColor: preset.textColor,
                            },
                          })
                        }
                        title={`${preset.label} (fill:${preset.fill}, stroke:${preset.stroke})`}
                        style={{
                          backgroundColor: preset.fill,
                          borderColor: preset.stroke,
                        }}
                        className={`h-5 w-5 rounded-md border-2 transition-transform ${
                          isSelected
                            ? 'scale-115 ring-2 ring-indigo-500 ring-offset-1'
                            : 'hover:scale-110'
                        }`}
                      />
                    );
                  })}
                </div>
              </div>

              {/* 自由カラーピッカー（背景 / 枠線 / 文字） */}
              <div className="grid grid-cols-3 gap-1.5 pt-0.5">
                {(
                  [
                    ['fill', '背景 (fill)', '#fef9c3'],
                    ['stroke', '枠線 (stroke)', '#ca8a04'],
                    ['textColor', '文字 (color)', '#0f172a'],
                  ] as const
                ).map(([key, label, fallback]) => {
                  const current = normalizeHex(data.customColors?.[key]);
                  return (
                    <label key={key} className="block space-y-0.5">
                      <span className="block text-[10px] text-slate-400">{label}</span>
                      <div className="flex items-center gap-1">
                        <input
                          type="color"
                          value={current ?? fallback}
                          onChange={(e) =>
                            updateNodeData(selectedNode.id, {
                              customColors: {
                                ...(data.customColors ?? {}),
                                [key]: e.target.value,
                              },
                            })
                          }
                          className="h-6 w-7 shrink-0 cursor-pointer rounded border border-slate-400/50 bg-transparent p-0"
                        />
                        <input
                          type="text"
                          value={data.customColors?.[key] ?? ''}
                          placeholder="自動"
                          onChange={(e) =>
                            updateNodeData(selectedNode.id, {
                              customColors: {
                                ...(data.customColors ?? {}),
                                [key]: e.target.value || undefined,
                              },
                            })
                          }
                          className={`w-full min-w-0 rounded border px-1 py-0.5 font-mono text-[10px] outline-none ${inputClass}`}
                        />
                      </div>
                    </label>
                  );
                })}
              </div>

              {/* 枠線スタイル */}
              <div className="grid grid-cols-3 gap-1 pt-0.5">
                {(
                  [
                    ['solid', '実線枠'],
                    ['dashed', '破線枠'],
                    ['thick', '太線枠'],
                  ] as [NodeBorderStyle, string][]
                ).map(([val, lbl]) => {
                  const active =
                    (data.borderStyle ?? (isLane ? 'dashed' : defaults.nodeBorderStyle)) === val;
                  return (
                    <button
                      key={val}
                      type="button"
                      onClick={() => updateNodeData(selectedNode.id, { borderStyle: val })}
                      className={`rounded-md border py-1 text-[10.5px] font-semibold transition ${
                        active
                          ? 'border-indigo-500 bg-indigo-600 text-white'
                          : isLight
                          ? 'border-slate-300 bg-white text-slate-700 hover:bg-slate-100'
                          : 'border-slate-700 bg-slate-900 text-slate-300 hover:bg-slate-800'
                      }`}
                    >
                      {lbl}
                    </button>
                  );
                })}
              </div>

              {/* ノード形状（Mermaidノード記法） */}
              {!isLane && (
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <span className="text-[10px] text-slate-400">
                      ノード形状（Mermaid記法）
                    </span>
                    {(data.shape !== undefined || data.borderStyle !== undefined) && (
                      <button
                        type="button"
                        onClick={() =>
                          updateNodeData(selectedNode.id, {
                            shape: undefined,
                            borderStyle: undefined,
                          })
                        }
                        className="text-[10px] font-semibold text-indigo-500 hover:underline"
                      >
                        既定に戻す
                      </button>
                    )}
                  </div>
                  <div className="grid grid-cols-3 gap-1">
                    {(Object.keys(NODE_SHAPE_META) as NodeShape[]).map((sh) => {
                      const meta = NODE_SHAPE_META[sh];
                      const active = (data.shape ?? defaults.nodeShape) === sh;
                      return (
                        <button
                          key={sh}
                          type="button"
                          title={meta.description}
                          onClick={() => updateNodeData(selectedNode.id, { shape: sh })}
                          className={`rounded-md border px-1.5 py-1 text-[10px] font-semibold transition ${
                            active
                              ? 'border-indigo-500 bg-indigo-600 text-white'
                              : isLight
                              ? 'border-slate-300 bg-white text-slate-700 hover:bg-slate-100'
                              : 'border-slate-700 bg-slate-900 text-slate-300 hover:bg-slate-800'
                          }`}
                        >
                          {meta.label} <span className="opacity-70">{meta.syntax}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
            </Section>

          {/* ===== 枠/レーン専用：対象ノードとのリンク・自動追従エリア ===== */}
          {isLane && (
            <Section title="枠のリンク">
            <div
              className={`rounded-xl border p-3 space-y-2.5 ${
                isLight
                  ? 'border-sky-200 bg-sky-50/60'
                  : 'border-sky-500/30 bg-sky-950/20'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span
                  className={`inline-flex items-center gap-1 text-[11px] font-bold ${
                    isLight ? 'text-sky-800' : 'text-sky-300'
                  }`}
                >
                  <Link2 className="h-3.5 w-3.5" />
                  リンク対象ノード（自動追従）
                </span>
                <span
                  className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                    isLight
                      ? 'bg-sky-100 text-sky-800'
                      : 'bg-sky-900/70 text-sky-200'
                  }`}
                >
                  {linkedNodeIds.length}件
                </span>
              </div>

              <p className="text-[10.5px] leading-relaxed text-slate-500">
                リンクしたノードの位置やサイズが変わると、枠も自動で追従します。枠をドラッグすると中身も一緒に移動できます。
              </p>

              {/* 自動追従トグル ＆ 手動フィットボタン */}
              <div className="flex items-center justify-between gap-2">
                <label className="inline-flex items-center gap-2 cursor-pointer text-[11px] font-medium">
                  <input
                    type="checkbox"
                    checked={isLaneAutoFit}
                    onChange={(e) =>
                      setLaneAutoFit(selectedNode.id, e.target.checked)
                    }
                    className="rounded border-slate-400 text-sky-600"
                  />
                  <span>移動・整列に自動追従する</span>
                </label>

                {linkedNodeIds.length > 0 && (
                  <button
                    type="button"
                    onClick={() => fitLaneToLinkedNodes(selectedNode.id)}
                    title="リンク対象ノードに合わせて今すぐ枠のサイズと位置を調整"
                    className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[10.5px] font-semibold transition ${
                      isLight
                        ? 'border-sky-300 bg-white text-sky-700 hover:bg-sky-100'
                        : 'border-sky-500/40 bg-slate-900 text-sky-300 hover:bg-sky-900/50'
                    }`}
                  >
                    <RefreshCw className="h-3 w-3" />
                    今すぐ合わせる
                  </button>
                )}
              </div>

              {/* キャンバス選択 & 枠内自動取込 & 属性一致一括リンクボタン */}
              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  onClick={() => startLaneLinkMode(selectedNode.id)}
                  className={`inline-flex items-center justify-center gap-1 rounded-lg px-2 py-1.5 text-[11px] font-semibold transition ${
                    isPickingForThisLane
                      ? 'bg-sky-600 text-white shadow'
                      : 'bg-sky-600/90 text-white hover:bg-sky-500'
                  }`}
                >
                  <Link2 className="h-3 w-3" />
                  {isPickingForThisLane ? '選択を終了' : 'クリックで選択'}
                </button>
                <button
                  type="button"
                  onClick={() => linkNodesInsideLane(selectedNode.id)}
                  title="現在この枠の内側にあるノードをまとめてリンクします"
                  className={`inline-flex items-center justify-center gap-1 rounded-lg border px-2 py-1.5 text-[11px] font-semibold transition ${
                    isLight
                      ? 'border-sky-300 bg-white text-sky-800 hover:bg-sky-100'
                      : 'border-sky-500/40 bg-slate-900 text-sky-200 hover:bg-sky-900/50'
                  }`}
                >
                  <Scan className="h-3 w-3" />
                  枠内のノード取込
                </button>
              </div>
              <button
                type="button"
                onClick={() => autoLinkLaneByAttributes(selectedNode.id)}
                title="この枠と同じルート区分・時間・季節/章・場所を持つノードを一括リンクします"
                className="w-full rounded-lg bg-indigo-600 px-2.5 py-1.5 text-[11px] font-semibold text-white hover:bg-indigo-500 transition"
              >
                同じルート・時間・場所のノードを一括リンク
              </button>

              {/* リストから個別追加 */}
              {unlinkedCardNodes.length > 0 && (
                <div className="flex gap-1">
                  <select
                    value={quickLaneNodeId}
                    onChange={(e) => setQuickLaneNodeId(e.target.value)}
                    className={`flex-1 min-w-0 rounded-lg border px-2 py-1.5 text-xs outline-none ${inputClass}`}
                  >
                    <option value="">リンクするノードを追加...</option>
                    {unlinkedCardNodes.map((n) => (
                      <option key={n.id} value={n.id}>
                        {n.data.title}
                        {n.data.timeLabel ? ` (${n.data.timeLabel})` : ''}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    disabled={!quickLaneNodeId}
                    onClick={() => {
                      if (!quickLaneNodeId) return;
                      toggleNodeInLane(selectedNode.id, quickLaneNodeId);
                      setQuickLaneNodeId('');
                    }}
                    className="inline-flex shrink-0 items-center gap-0.5 rounded-lg bg-sky-600 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-sky-500 disabled:opacity-40 transition"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    追加
                  </button>
                </div>
              )}

              {/* リンク済みノード一覧 */}
              {linkedNodeIds.length === 0 ? (
                <div className="text-[11px] text-slate-400">
                  まだリンクされたノードがありません。「クリックで選択」または「枠内のノード取込」で紐づけできます。
                </div>
              ) : (
                <div className="space-y-1 pt-0.5 max-h-44 overflow-y-auto">
                  {linkedNodeIds.map((nid) => (
                    <div
                      key={nid}
                      className={`flex items-center justify-between gap-1.5 rounded-lg border px-2 py-1 text-[11px] ${
                        isLight
                          ? 'border-slate-200 bg-white'
                          : 'border-slate-800 bg-slate-900/90'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => setSelectedNodeId(nid)}
                        className="truncate text-left font-medium hover:underline"
                        title="クリックでこのノードを選択"
                      >
                        {nodeTitleById.get(nid) ?? nid}
                      </button>
                      <button
                        type="button"
                        onClick={() => toggleNodeInLane(selectedNode.id, nid)}
                        title="この枠とのリンクを解除"
                        className="inline-flex shrink-0 items-center gap-0.5 rounded bg-rose-500/15 px-1.5 py-0.5 text-[10px] font-semibold text-rose-500 hover:bg-rose-600 hover:text-white transition"
                      >
                        <Unlink className="h-2.5 w-2.5" />
                        解除
                      </button>
                    </div>
                  ))}
                  {linkedNodeIds.length >= 2 && (
                    <button
                      type="button"
                      onClick={() => setLaneLinkedNodes(selectedNode.id, [])}
                      className="w-full rounded-lg border border-rose-500/30 py-1 text-[10.5px] font-semibold text-rose-500 hover:bg-rose-600 hover:text-white transition"
                    >
                      すべてのリンクを解除
                    </button>
                  )}
                </div>
              )}
            </div>
            </Section>
          )}

          {/* ===== 通常ノード側：所属する枠/レーンのリンク切替 ===== */}
          {!isLane && laneNodes.length > 0 && (
            <Section title="所属する枠">
            <div
              className={`rounded-xl border p-3 space-y-2 ${
                isLight
                  ? 'border-sky-200 bg-sky-50/40'
                  : 'border-sky-500/25 bg-sky-950/15'
              }`}
            >
              <div
                className={`flex items-center gap-1.5 text-[11px] font-bold ${
                  isLight ? 'text-sky-800' : 'text-sky-300'
                }`}
              >
                <Layers className="h-3.5 w-3.5" />
                <span>所属する枠 / レーン（自動追従リンク）</span>
              </div>
              <div className="space-y-1">
                {laneNodes.map((lane) => {
                  const isMember = Boolean(
                    lane.data.laneLinkedNodeIds?.includes(selectedNode.id)
                  );
                  return (
                    <label
                      key={lane.id}
                      className={`flex items-center justify-between gap-2 rounded-lg border px-2 py-1.5 text-[11px] cursor-pointer transition ${
                        isMember
                          ? isLight
                            ? 'border-sky-300 bg-sky-100/70 text-sky-900'
                            : 'border-sky-500/50 bg-sky-950/60 text-sky-100'
                          : isLight
                          ? 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                          : 'border-slate-800 bg-slate-900/70 text-slate-300 hover:bg-slate-800'
                      }`}
                    >
                      <span className="flex items-center gap-2 min-w-0">
                        <input
                          type="checkbox"
                          checked={isMember}
                          onChange={() =>
                            toggleNodeInLane(lane.id, selectedNode.id)
                          }
                          className="rounded border-slate-400 text-sky-600 shrink-0"
                        />
                        <span className="truncate font-medium">
                          {lane.data.title || '無題の枠'}
                        </span>
                      </span>
                      {isMember && (
                        <span className="shrink-0 text-[10px] text-sky-500 font-semibold">
                          リンク中
                        </span>
                      )}
                    </label>
                  );
                })}
              </div>
            </div>
            </Section>
          )}

          {/* ===== 既存ノードとの簡単接続・切り離しエリア ===== */}
          {!isLane && (
            <Section title="接続">
            <div
              className={`rounded-xl border p-3 space-y-2.5 ${
                isLight
                  ? 'border-emerald-200 bg-emerald-50/50'
                  : 'border-emerald-500/30 bg-emerald-950/15'
              }`}
            >
              <div className="flex items-center justify-between">
                <span
                  className={`inline-flex items-center gap-1 text-[11px] font-bold ${
                    isLight ? 'text-emerald-800' : 'text-emerald-300'
                  }`}
                >
                  <Link2 className="h-3.5 w-3.5" />
                  既存ノードとの接続・切り離し
                </span>

                <button
                  type="button"
                  onClick={() => startConnectFromNode(selectedNode.id)}
                  className="rounded-md bg-emerald-600 px-2 py-0.5 text-[10.5px] font-semibold text-white hover:bg-emerald-500 transition"
                >
                  キャンバス上でクリック接続
                </button>
              </div>

              {/* リストから選んでワンクリック接続 */}
              {otherCardNodes.length > 0 && (
                <div className="space-y-1.5">
                  <div className="flex gap-1">
                    <select
                      value={quickConnectTargetId}
                      onChange={(e) => setQuickConnectTargetId(e.target.value)}
                      className={`flex-1 min-w-0 rounded-lg border px-2 py-1.5 text-xs outline-none ${inputClass}`}
                    >
                      <option value="">接続する相手ノードを選択...</option>
                      {otherCardNodes.map((n) => (
                        <option key={n.id} value={n.id}>
                          {n.data.title}
                          {n.data.timeLabel ? ` (${n.data.timeLabel})` : ''}
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      disabled={!quickConnectTargetId}
                      onClick={() => {
                        if (!quickConnectTargetId) return;
                        connectNodesDirect(
                          selectedNode.id,
                          quickConnectTargetId,
                          quickConnectLabel.trim()
                        );
                        setQuickConnectTargetId('');
                        setQuickConnectLabel('');
                      }}
                      className="inline-flex shrink-0 items-center gap-0.5 rounded-lg bg-indigo-600 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-indigo-500 disabled:opacity-40 transition"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      接続
                    </button>
                  </div>
                  {quickConnectTargetId && (
                    <textarea
                      rows={2}
                      value={quickConnectLabel}
                      onChange={(e) => setQuickConnectLabel(e.target.value)}
                      placeholder="分岐ラベル（省略可: 選択肢A など）"
                      className={`w-full rounded-lg border px-2 py-1 text-[11px] outline-none ${inputClass}`}
                    />
                  )}
                </div>
              )}

              {/* 現在つながっている接続線一覧とワンクリック切り離し */}
              {incomingEdges.length === 0 && outgoingEdges.length === 0 ? (
                <div className="text-[11px] text-slate-400">
                  まだ他のノードと接続されていません。
                </div>
              ) : (
                <div className="space-y-1.5 pt-1">
                  {incomingEdges.map((e) => (
                    <div
                      key={e.id}
                      className={`flex items-center justify-between gap-1.5 rounded-lg border px-2 py-1 text-[11px] ${
                        isLight
                          ? 'border-slate-200 bg-white'
                          : 'border-slate-800 bg-slate-900/90'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => setSelectedNodeId(e.source)}
                        className="truncate text-left hover:underline"
                        title="クリックでこのノードへ移動"
                      >
                        <span className="text-slate-400 mr-1">← 元:</span>
                        <span className="font-medium">
                          {nodeTitleById.get(e.source) ?? '???'}
                        </span>
                        {e.label && (
                          <span className="ml-1 text-[10px] text-slate-400">
                            [{String(e.label)}]
                          </span>
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={() => deleteEdge(e.id)}
                        title="この接続を切り離す"
                        className="inline-flex shrink-0 items-center gap-0.5 rounded bg-rose-500/15 px-1.5 py-0.5 text-[10px] font-semibold text-rose-500 hover:bg-rose-600 hover:text-white transition"
                      >
                        <Unlink className="h-2.5 w-2.5" />
                        切離
                      </button>
                    </div>
                  ))}

                  {outgoingEdges.map((e) => (
                    <div
                      key={e.id}
                      className={`flex items-center justify-between gap-1.5 rounded-lg border px-2 py-1 text-[11px] ${
                        isLight
                          ? 'border-slate-200 bg-white'
                          : 'border-slate-800 bg-slate-900/90'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => setSelectedNodeId(e.target)}
                        className="truncate text-left hover:underline"
                        title="クリックでこのノードへ移動"
                      >
                        <span className="text-indigo-400 mr-1">→ 先:</span>
                        <span className="font-medium">
                          {nodeTitleById.get(e.target) ?? '???'}
                        </span>
                        {e.label && (
                          <span className="ml-1 text-[10px] text-slate-400">
                            [{String(e.label)}]
                          </span>
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={() => deleteEdge(e.id)}
                        title="この接続を切り離す"
                        className="inline-flex shrink-0 items-center gap-0.5 rounded bg-rose-500/15 px-1.5 py-0.5 text-[10px] font-semibold text-rose-500 hover:bg-rose-600 hover:text-white transition"
                      >
                        <Unlink className="h-2.5 w-2.5" />
                        切離
                      </button>
                    </div>
                  ))}

                  {incomingEdges.length + outgoingEdges.length >= 2 && (
                    <button
                      type="button"
                      onClick={() => disconnectAllNodeEdges(selectedNode.id)}
                      className="w-full rounded-lg border border-rose-500/30 py-1 text-[10.5px] font-semibold text-rose-500 hover:bg-rose-600 hover:text-white transition"
                    >
                      このノードの全接続を一括で切り離す
                    </button>
                  )}
                </div>
              )}
            </div>
            </Section>
          )}

          {/* 専用エリア：場所・時間（ターン数・季節・話数など） */}
          <Section title="場所・時間">
          <div
            className={`rounded-xl border p-3 space-y-2.5 ${
              isLight
                ? 'border-indigo-200 bg-indigo-50/40'
                : 'border-indigo-500/30 bg-slate-950/80'
            }`}
          >
            <div
              className={`text-[11px] font-bold flex items-center justify-between ${
                isLight ? 'text-indigo-800' : 'text-indigo-300'
              }`}
            >
              <span>場所・時間（同じ時間軸は整列時に同列・同行に配置）</span>
            </div>

            {/* 場所入力 */}
            <div>
              <label
                className={`flex items-center gap-1 text-[11px] font-medium mb-1 ${
                  isLight ? 'text-emerald-700' : 'text-emerald-300'
                }`}
              >
                <MapPin className="h-3 w-3" />
                {project.locationAxisLabel}
              </label>
              <input
                type="text"
                list="location-suggestions"
                value={data.location}
                onChange={(e) =>
                  updateNodeData(selectedNode.id, { location: e.target.value })
                }
                placeholder="例: 王都・大聖堂 / 地下遺跡B1 / 魔王城"
                className={`w-full rounded-lg border px-2.5 py-1.5 text-xs outline-none ${inputClass}`}
              />
              <datalist id="location-suggestions">
                {suggestions.locations.map((loc) => (
                  <option key={loc} value={loc} />
                ))}
              </datalist>
            </div>

            {/* 時間・ターン入力 */}
            <div>
              <label
                className={`flex items-center gap-1 text-[11px] font-medium mb-1 ${
                  isLight ? 'text-amber-700' : 'text-amber-300'
                }`}
              >
                <Clock className="h-3 w-3" />
                {project.timeAxisLabel}
              </label>
              <input
                type="text"
                value={data.timeLabel}
                onChange={(e) =>
                  updateNodeData(selectedNode.id, { timeLabel: e.target.value })
                }
                placeholder="例: Turn 1 / Turn 2 / 1日目 朝 / 14:00"
                className={`w-full rounded-lg border px-2.5 py-1.5 text-xs outline-none ${inputClass}`}
              />
              <div className="mt-1 flex flex-wrap gap-1">
                {TIME_QUICK_CHIPS.map((chip) => (
                  <button
                    key={chip}
                    type="button"
                    onClick={() =>
                      updateNodeData(selectedNode.id, { timeLabel: chip })
                    }
                    className={`rounded px-1.5 py-0.5 text-[10px] transition ${
                      isLight
                        ? 'bg-white border border-slate-200 text-slate-700 hover:bg-amber-100'
                        : 'bg-slate-800/90 text-slate-300 hover:bg-amber-600/40 hover:text-amber-100'
                    }`}
                  >
                    {chip}
                  </button>
                ))}
              </div>
            </div>

            {/* 季節・話数・フェーズ入力 */}
            <div>
              <label
                className={`flex items-center gap-1 text-[11px] font-medium mb-1 ${
                  isLight ? 'text-sky-700' : 'text-sky-300'
                }`}
              >
                <Sparkles className="h-3 w-3" />
                {project.phaseAxisLabel}
              </label>
              <input
                type="text"
                list="phase-suggestions"
                value={data.seasonOrPhase}
                onChange={(e) =>
                  updateNodeData(selectedNode.id, {
                    seasonOrPhase: e.target.value,
                  })
                }
                placeholder="例: 春 / 夏 / 第2話 / クライマックス"
                className={`w-full rounded-lg border px-2.5 py-1.5 text-xs outline-none ${inputClass}`}
              />
              <datalist id="phase-suggestions">
                {suggestions.phases.map((p) => (
                  <option key={p} value={p} />
                ))}
              </datalist>
              <div className="mt-1 flex flex-wrap gap-1">
                {PHASE_QUICK_CHIPS.map((chip) => (
                  <button
                    key={chip}
                    type="button"
                    onClick={() =>
                      updateNodeData(selectedNode.id, { seasonOrPhase: chip })
                    }
                    className={`rounded px-1.5 py-0.5 text-[10px] transition ${
                      isLight
                        ? 'bg-white border border-slate-200 text-slate-700 hover:bg-sky-100'
                        : 'bg-slate-800/90 text-slate-300 hover:bg-sky-600/40 hover:text-sky-100'
                    }`}
                  >
                    {chip}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {!isLane && (
            <div className={`rounded-xl border p-3 space-y-2.5 ${subBoxClass}`}>
              <div className={`text-[11px] font-bold ${isLight ? 'text-rose-900' : 'text-rose-300'}`}>
                セーブ
              </div>
              <label className={`block text-[11px] font-medium ${labelTextClass}`}>
                セーブ番号 / スロット
                <input
                  type="text"
                  value={data.saveNumber ?? ''}
                  onChange={(e) => updateNodeData(selectedNode.id, { saveNumber: e.target.value })}
                  placeholder="例: Save 1 / No.02"
                  className={`mt-1 w-full rounded-lg border px-2.5 py-1.5 text-xs outline-none ${inputClass}`}
                />
              </label>
              <div>
                <label className={`block text-[11px] font-medium ${labelTextClass}`}>
                  セーブのタイミング
                  <input
                    type="text"
                    value={data.saveTiming ?? ''}
                    onChange={(e) => updateNodeData(selectedNode.id, { saveTiming: e.target.value })}
                    placeholder="例: 分岐直前 / ボス戦前"
                    className={`mt-1 w-full rounded-lg border px-2.5 py-1.5 text-xs outline-none ${inputClass}`}
                  />
                </label>
                <div className="mt-1 flex flex-wrap gap-1">
                  {['分岐直前', '選択肢前', 'ボス戦前', '章の開始時'].map((chip) => (
                    <button
                      key={chip}
                      type="button"
                      onClick={() => updateNodeData(selectedNode.id, { saveTiming: chip })}
                      className={`rounded px-1.5 py-0.5 text-[10px] transition ${
                        isLight
                          ? 'bg-white border border-slate-200 text-slate-700 hover:bg-rose-100'
                          : 'bg-slate-800/90 text-slate-300 hover:bg-rose-600/40 hover:text-rose-100'
                      }`}
                    >
                      {chip}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}

          {!isLane && (
            <div className={`rounded-xl border p-3 space-y-2.5 ${subBoxClass}`}>
              <div className={`text-[11px] font-bold ${isLight ? 'text-sky-900' : 'text-sky-300'}`}>
                ロード
              </div>
              <label className={`block text-[11px] font-medium ${labelTextClass}`}>
                ロード番号 / スロット
                <input
                  type="text"
                  value={data.loadNumber ?? ''}
                  onChange={(e) => updateNodeData(selectedNode.id, { loadNumber: e.target.value })}
                  placeholder="例: Save 1 / No.02"
                  className={`mt-1 w-full rounded-lg border px-2.5 py-1.5 text-xs outline-none ${inputClass}`}
                />
              </label>
              <div>
                <label className={`block text-[11px] font-medium ${labelTextClass}`}>
                  ロードのタイミング
                  <input
                    type="text"
                    value={data.loadTiming ?? ''}
                    onChange={(e) => updateNodeData(selectedNode.id, { loadTiming: e.target.value })}
                    placeholder="例: 別ルート回収時 / エンディング後"
                    className={`mt-1 w-full rounded-lg border px-2.5 py-1.5 text-xs outline-none ${inputClass}`}
                  />
                </label>
                <div className="mt-1 flex flex-wrap gap-1">
                  {['別ルート回収時', 'エンディング後', 'バッドエンド後', '選択肢回収時'].map((chip) => (
                    <button
                      key={chip}
                      type="button"
                      onClick={() => updateNodeData(selectedNode.id, { loadTiming: chip })}
                      className={`rounded px-1.5 py-0.5 text-[10px] transition ${
                        isLight
                          ? 'bg-white border border-slate-200 text-slate-700 hover:bg-sky-100'
                          : 'bg-slate-800/90 text-slate-300 hover:bg-sky-600/40 hover:text-sky-100'
                      }`}
                    >
                      {chip}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}
          </Section>

          {/* 概要・メモ */}
          {!isLane && (
            <Section title="概要">
            <div>
              <label className={`block text-[11px] font-semibold mb-1 ${labelTextClass}`}>
                内容・シナリオメモ
              </label>
              <textarea
                rows={4}
                value={data.summary}
                onChange={(e) =>
                  updateNodeData(selectedNode.id, { summary: e.target.value })
                }
                placeholder="イベントの流れ、選択肢の詳細、アイデアや演出メモなどを記入..."
                className={`w-full rounded-lg border px-2.5 py-2 text-xs leading-relaxed outline-none resize-y ${inputClass}`}
              />
            </div>
            </Section>
          )}

          {/* 別ボード（別ルート・別話数）へのジャンプ接続 */}
          {!isLane && (
            <Section title="ジャンプ接続">
            <div
              className={`rounded-xl border p-3 space-y-2 ${
                isLight
                  ? 'border-violet-200 bg-violet-50/50'
                  : 'border-violet-500/30 bg-violet-950/20'
              }`}
            >
              <div
                className={`flex items-center gap-1.5 text-[11px] font-bold ${
                  isLight ? 'text-violet-800' : 'text-violet-300'
                }`}
              >
                <ExternalLink className="h-3.5 w-3.5" />
                <span>別ルート・別話数へのジャンプ接続</span>
              </div>
              <select
                value={data.linkedBoardId ?? ''}
                onChange={(e) =>
                  updateNodeData(selectedNode.id, {
                    linkedBoardId: e.target.value || undefined,
                    linkedNodeId: undefined,
                  })
                }
                className={`w-full rounded-lg border px-2.5 py-1.5 text-xs outline-none ${inputClass}`}
              >
                <option value="">（接続なし）</option>
                {project.boards
                  .filter((b) => b.id !== board.id)
                  .map((b) => (
                    <option key={b.id} value={b.id}>
                      [{b.category}] {b.name}
                    </option>
                  ))}
              </select>

              {targetLinkBoard && (
                <>
                  <select
                    value={data.linkedNodeId ?? ''}
                    onChange={(e) =>
                      updateNodeData(selectedNode.id, {
                        linkedNodeId: e.target.value || undefined,
                      })
                    }
                    className={`w-full rounded-lg border px-2.5 py-1.5 text-xs outline-none ${inputClass}`}
                  >
                    <option value="">（ボード全体へ遷移）</option>
                    {data.linkedNodeId && !targetLinkBoard.nodes.some(n => n.id === data.linkedNodeId) && (
                      <option disabled value={data.linkedNodeId}>???</option>
                    )}
                    {targetLinkBoard.nodes
                      .filter((n) => n.data.kind !== 'lane')
                      .map((n) => (
                        <option key={n.id} value={n.id}>
                          ↪ {n.data.title}
                        </option>
                      ))}
                  </select>

                  <button
                    type="button"
                    onClick={() =>
                      setActiveBoard(targetLinkBoard.id, data.linkedNodeId)
                    }
                    className="flex w-full items-center justify-center gap-1.5 rounded-lg bg-violet-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-violet-500 transition"
                  >
                    <ExternalLink className="h-3.5 w-3.5" />
                    遷移先ボードを開く
                  </button>
                </>
              )}
            </div>
            </Section>
          )}

          {/* 登場キャラ・場所・要素（共通名簿リンク）＆ 外部参照 */}
          {!isLane && (
            <Section title="登場名簿・外部参照">
              <div className={`rounded-xl border p-3 space-y-2.5 ${subBoxClass}`}>
                <div className="flex items-center justify-between">
                  <span className="inline-flex items-center gap-1 text-[11px] font-bold">
                    <Users className="h-3.5 w-3.5 text-indigo-500" />
                    登場キャラクター・要素（名簿）
                  </span>
                  <span className="text-[10px] text-slate-400">
                    {(data.entityIds ?? []).length}件参加
                  </span>
                </div>

                {(project.entities ?? []).length > 0 ? (
                  <div className="flex flex-wrap gap-1">
                    {(project.entities ?? []).map((ent) => {
                      const active = Boolean(data.entityIds?.includes(ent.id));
                      return (
                        <button
                          key={ent.id}
                          type="button"
                          onClick={() => toggleEntityOnNodes(selectedNode.id, ent.id)}
                          className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10.5px] font-semibold transition ${
                            active
                              ? 'border-indigo-500 bg-indigo-600 text-white'
                              : isLight
                              ? 'border-slate-300 bg-white text-slate-700 hover:border-indigo-400'
                              : 'border-slate-700 bg-slate-900 text-slate-300 hover:border-indigo-400'
                          }`}
                        >
                          <span>{ent.avatarEmoji || ent.name[0]}</span>
                          <span className="max-w-[96px] truncate">{ent.name}</span>
                        </button>
                      );
                    })}
                  </div>
                ) : (
                  <p className="text-[10.5px] text-slate-400">
                    名簿にキャラクターや重要アイテムを登録すると、複数ルート間で共有・バッジ表示できます。
                  </p>
                )}

                <div className="flex gap-1 pt-0.5">
                  <input
                    type="text"
                    value={newEntityNameQuick}
                    onChange={(e) => setNewEntityNameQuick(e.target.value)}
                    onKeyDown={(e) => {
                      if (
                        e.key === 'Enter' &&
                        !e.nativeEvent.isComposing &&
                        newEntityNameQuick.trim()
                      ) {
                        e.preventDefault();
                        const created = createEntity('character', {
                          name: newEntityNameQuick.trim(),
                        });
                        toggleEntityOnNodes(selectedNode.id, created.id, true);
                        setNewEntityNameQuick('');
                      }
                    }}
                    placeholder="新しい登場人物・要素名を追加..."
                    className={`flex-1 rounded-lg border px-2 py-1 text-[11px] outline-none ${inputClass}`}
                  />
                  <button
                    type="button"
                    disabled={!newEntityNameQuick.trim()}
                    onClick={() => {
                      if (!newEntityNameQuick.trim()) return;
                      const created = createEntity('character', {
                        name: newEntityNameQuick.trim(),
                      });
                      toggleEntityOnNodes(selectedNode.id, created.id, true);
                      setNewEntityNameQuick('');
                    }}
                    className="rounded-lg bg-indigo-600 px-2 py-1 text-[11px] font-semibold text-white hover:bg-indigo-500 disabled:opacity-40 transition"
                  >
                    +登録
                  </button>
                </div>

                {/* 外部モジュール参照（ExternalModuleRef：エコマップ・年表・Wiki連携用） */}
                <div className="border-t border-slate-700/30 pt-2 space-y-1.5">
                  <div className="text-[10.5px] font-semibold text-slate-400">
                    外部ツール参照メモ（エコマップ・年表・Wiki）
                  </div>
                  {(data.externalRefs ?? []).map((ref) => (
                    <div
                      key={ref.id}
                      className={`flex items-center justify-between gap-1.5 rounded-lg border px-2 py-1 text-[10.5px] ${
                        isLight
                          ? 'border-slate-200 bg-white'
                          : 'border-slate-800 bg-slate-900'
                      }`}
                    >
                      <span className="truncate">
                        <strong className="text-indigo-400">[{ref.module}]</strong>{' '}
                        {ref.label}
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          updateNodeData(selectedNode.id, {
                            externalRefs: (data.externalRefs ?? []).filter(
                              (r) => r.id !== ref.id
                            ),
                          })
                        }
                        className="text-slate-400 hover:text-rose-400"
                      >
                        <X className="h-3 w-3" />
                      </button>
                    </div>
                  ))}
                  <div className="flex gap-1">
                    <select
                      value={extRefModule}
                      onChange={(e) =>
                        setExtRefModule(e.target.value as ExternalModuleRef['module'])
                      }
                      className={`rounded-lg border px-1.5 py-1 text-[10.5px] outline-none ${inputClass}`}
                    >
                      <option value="ecomap">エコマップ</option>
                      <option value="timeline">年表</option>
                      <option value="wiki">設定Wiki</option>
                    </select>
                    <input
                      type="text"
                      value={extRefLabel}
                      onChange={(e) => setExtRefLabel(e.target.value)}
                      placeholder="参照先マップ・イベント名"
                      className={`min-w-0 flex-1 rounded-lg border px-2 py-1 text-[10.5px] outline-none ${inputClass}`}
                    />
                    <button
                      type="button"
                      disabled={!extRefLabel.trim()}
                      onClick={() => {
                        if (!extRefLabel.trim()) return;
                        const nextRef: ExternalModuleRef = {
                          id: `xref_${Date.now()}`,
                          module: extRefModule,
                          label: extRefLabel.trim(),
                        };
                        updateNodeData(selectedNode.id, {
                          externalRefs: [...(data.externalRefs ?? []), nextRef],
                        });
                        setExtRefLabel('');
                      }}
                      className="rounded-lg bg-slate-700 px-2 py-1 text-white hover:bg-indigo-600 disabled:opacity-40 transition"
                    >
                      <Plus className="h-3 w-3" />
                    </button>
                  </div>
                </div>
              </div>
            </Section>
          )}

          {/* カスタム項目入力エリア */}
          {!isLane && (
            <Section title="カスタム項目">
            <div className={`rounded-xl border p-3 space-y-2.5 ${subBoxClass}`}>
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-bold">カスタム項目</span>
                <button
                  type="button"
                  onClick={onOpenCustomFields}
                  className={`inline-flex items-center gap-1 rounded px-2 py-0.5 text-[10.5px] transition ${
                    isLight
                      ? 'bg-indigo-50 text-indigo-700 hover:bg-indigo-100'
                      : 'bg-slate-800 text-indigo-300 hover:bg-slate-700'
                  }`}
                >
                  <SlidersHorizontal className="h-3 w-3" />
                  項目を管理
                </button>
              </div>

              {project.customFields.length === 0 ? (
                <p className="text-[11px] text-slate-500">
                  フラグ、好感度、登場人物、TRPG判定技能など自由な項目を追加できます。
                </p>
              ) : (
                <div className="space-y-2">
                  {project.customFields.map((cf) => {
                    const val = data.customValues?.[cf.id];
                    const setVal = (v: string | number | boolean) => {
                      updateNodeData(selectedNode.id, {
                        customValues: { [cf.id]: v },
                      });
                    };

                    return (
                      <div key={cf.id}>
                        <div className="flex items-center justify-between mb-0.5">
                          <label className={`text-[11px] font-medium ${labelTextClass}`}>
                            {cf.name}
                          </label>
                          {cf.showOnCard && (
                            <span className="text-[9.5px] text-slate-400">
                              カード表示
                            </span>
                          )}
                        </div>

                        {cf.type === 'boolean' ? (
                          <label className="inline-flex items-center gap-2 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={Boolean(val)}
                              onChange={(e) => setVal(e.target.checked)}
                              className="rounded border-slate-400 text-indigo-600"
                            />
                            <span className="text-xs">
                              {val ? 'ON (有効)' : 'OFF'}
                            </span>
                          </label>
                        ) : cf.type === 'select' ? (
                          <select
                            value={String(val ?? '')}
                            onChange={(e) => setVal(e.target.value)}
                            className={`w-full rounded-lg border px-2.5 py-1.5 text-xs outline-none ${inputClass}`}
                          >
                            <option value="">（未選択）</option>
                            {(cf.options ?? []).map((opt) => (
                              <option key={opt} value={opt}>
                                {opt}
                              </option>
                            ))}
                          </select>
                        ) : (
                          <input
                            type={cf.type === 'number' ? 'number' : 'text'}
                            value={val !== undefined ? String(val) : ''}
                            placeholder={cf.placeholder ?? ''}
                            onChange={(e) =>
                              setVal(
                                cf.type === 'number'
                                  ? e.target.value === ''
                                    ? ''
                                    : Number(e.target.value)
                                  : e.target.value
                              )
                            }
                            className={`w-full rounded-lg border px-2.5 py-1.5 text-xs outline-none ${inputClass}`}
                          />
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
            </Section>
          )}
        </div>
      </aside>
    );
  }

  // 2) エッジ（接続線）選択時の編集パネル
  if (selectedEdge) {
    const edgeLabelPos: EdgeLabelPosition =
      selectedEdge.data?.labelPosition ?? defaults.edgeLabelPosition;
    const edgeLabelStyle: EdgeLabelStyle =
      selectedEdge.data?.labelStyle ?? defaults.edgeLabelStyle;
    const edgeLineStyle: EdgeLineStyle =
      selectedEdge.data?.lineStyle ??
      (selectedEdge.data?.dashed ? 'dashed' : defaults.edgeLineStyle);
    const edgeArrowType: EdgeArrowType =
      selectedEdge.data?.arrowType ?? defaults.edgeArrowType;
    const edgeCurveStyle: EdgeCurveStyle =
      selectedEdge.data?.curveStyle ?? defaults.edgeCurveStyle;
    const edgeCustomHex = normalizeHex(selectedEdge.data?.customColor);
    const offsetX = selectedEdge.data?.labelOffsetX ?? 0;
    const offsetY = selectedEdge.data?.labelOffsetY ?? 0;
    const hasCustomLabelOverride =
      selectedEdge.data?.labelPosition !== undefined ||
      selectedEdge.data?.labelStyle !== undefined ||
      offsetX !== 0 ||
      offsetY !== 0;
    const hasCustomLineOverride =
      selectedEdge.data?.lineStyle !== undefined ||
      selectedEdge.data?.dashed !== undefined ||
      selectedEdge.data?.arrowType !== undefined ||
      selectedEdge.data?.curveStyle !== undefined;

    return (
      <aside className={`flex h-full w-80 shrink-0 flex-col border-l transition-colors ${panelClass}`}>
        <div className={`flex items-center justify-between border-b px-3.5 py-2.5 ${headerBorderClass}`}>
          <span className="text-xs font-bold">接続線（分岐条件）の編集</span>
          <button
            type="button"
            onClick={() => deleteEdge(selectedEdge.id)}
            title="接続線を切り離す"
            className="inline-flex items-center gap-1 rounded-md bg-rose-600 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-rose-500 transition"
          >
            <Unlink className="h-3 w-3" />
            切り離す
          </button>
        </div>
        <div className="flex gap-2 px-3 py-2 text-xs">
          <button className="rounded border px-2 py-1" onClick={() => useFlowStore.getState().reverseEdge(selectedEdge.id)}>向きを反転</button>
          <button className="rounded border px-2 py-1" onClick={() => useFlowStore.getState().insertNodeOnEdge(selectedEdge.id)}>途中にノードを挿入</button>
        </div>

        <div className="flex-1 overflow-y-auto p-3.5 space-y-4 text-xs">
          <div>
            <label className={`block text-[11px] font-semibold mb-1 ${labelTextClass}`}>
              ラベル（選択肢テキスト・分岐条件）
            </label>
            <textarea
              rows={2}
              value={String(selectedEdge.label ?? '')}
              onChange={(e) =>
                updateEdgeProps(selectedEdge.id, { label: e.target.value })
              }
              placeholder="例: 選択肢A：聖女を助ける / 好感度5以上"
              className={`w-full rounded-lg border px-2.5 py-1.5 text-xs outline-none ${inputClass}`}
            />
            <div className="mt-1.5 flex flex-wrap gap-1">
              {EDGE_QUICK_LABELS.map((lbl) => (
                <button
                  key={lbl}
                  type="button"
                  onClick={() => updateEdgeProps(selectedEdge.id, { label: lbl })}
                  className={`rounded px-2 py-0.5 text-[10.5px] transition ${
                    isLight
                      ? 'bg-slate-100 text-slate-700 hover:bg-indigo-600 hover:text-white'
                      : 'bg-slate-800 text-slate-300 hover:bg-indigo-600 hover:text-white'
                  }`}
                >
                  {lbl}
                </button>
              ))}
            </div>
          </div>

          {/* 矢印ラベルの表示位置（Mermaid中央・始点・終点・自動 + 微調整） */}
          <div className={`rounded-xl border p-2.5 space-y-2.5 ${subBoxClass}`}>
            <div className="flex items-center justify-between gap-2">
              <span className={`text-[11px] font-semibold ${labelTextClass}`}>
                ラベル表示位置
              </span>
              <div className="flex items-center gap-2">
                {hasCustomLabelOverride && (
                  <button
                    type="button"
                    onClick={() =>
                      updateEdgeProps(selectedEdge.id, {
                        labelPosition: null,
                        labelStyle: null,
                        labelOffsetX: 0,
                        labelOffsetY: 0,
                      })
                    }
                    className="text-[10px] font-semibold text-rose-500 hover:underline"
                  >
                    既定に戻す
                  </button>
                )}
                <button
                  type="button"
                  onClick={onOpenDefaultsSettings}
                  className="text-[10px] font-semibold text-indigo-500 hover:underline"
                >
                  デフォルト設定
                </button>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-1">
              {(
                [
                  ['center', '中央 (Mermaid)'],
                  ['source', '始点寄り'],
                  ['target', '終点寄り'],
                  ['auto', '自動回避'],
                ] as [EdgeLabelPosition, string][]
              ).map(([pos, lbl]) => (
                <button
                  key={pos}
                  type="button"
                  onClick={() =>
                    updateEdgeProps(selectedEdge.id, { labelPosition: pos })
                  }
                  className={`rounded-md border py-1 text-[10.5px] font-semibold transition ${
                    edgeLabelPos === pos
                      ? 'border-indigo-500 bg-indigo-600 text-white'
                      : isLight
                      ? 'border-slate-300 bg-white text-slate-700 hover:bg-slate-100'
                      : 'border-slate-700 bg-slate-900 text-slate-300 hover:bg-slate-800'
                  }`}
                >
                  {lbl}
                </button>
              ))}
            </div>

            {/* ラベル見た目スタイル */}
            <div>
              <div className="text-[10px] text-slate-400 mb-1">ラベルの見た目</div>
              <div className="grid grid-cols-2 gap-1">
                {(
                  [
                    ['mermaid', 'Mermaid風（線上）'],
                    ['card', 'カード枠'],
                  ] as [EdgeLabelStyle, string][]
                ).map(([st, lbl]) => (
                  <button
                    key={st}
                    type="button"
                    onClick={() =>
                      updateEdgeProps(selectedEdge.id, { labelStyle: st })
                    }
                    className={`rounded-md border py-1 text-[10.5px] font-semibold transition ${
                      edgeLabelStyle === st
                        ? 'border-indigo-500 bg-indigo-600 text-white'
                        : isLight
                        ? 'border-slate-300 bg-white text-slate-700 hover:bg-slate-100'
                        : 'border-slate-700 bg-slate-900 text-slate-300 hover:bg-slate-800'
                    }`}
                  >
                    {lbl}
                  </button>
                ))}
              </div>
            </div>

            {/* X/Y 微調整スライダー */}
            <div className="grid grid-cols-2 gap-2 pt-0.5">
              <label className="block text-[10px] text-slate-400">
                横ずれ: <span className="font-mono">{offsetX}px</span>
                <input
                  type="range"
                  min={-120}
                  max={120}
                  step={4}
                  value={offsetX}
                  onChange={(e) =>
                    updateEdgeProps(selectedEdge.id, {
                      labelOffsetX: Number(e.target.value),
                    })
                  }
                  className="mt-1 w-full accent-indigo-500"
                />
              </label>
              <label className="block text-[10px] text-slate-400">
                縦ずれ: <span className="font-mono">{offsetY}px</span>
                <input
                  type="range"
                  min={-120}
                  max={120}
                  step={4}
                  value={offsetY}
                  onChange={(e) =>
                    updateEdgeProps(selectedEdge.id, {
                      labelOffsetY: Number(e.target.value),
                    })
                  }
                  className="mt-1 w-full accent-indigo-500"
                />
              </label>
            </div>
          </div>

          {/* 線の種類＆矢印の向き（Mermaid記法準拠） */}
          <div className={`rounded-xl border p-2.5 space-y-2.5 ${subBoxClass}`}>
            <div>
              <div className="flex items-center justify-between mb-1">
                <div className={`text-[11px] font-semibold ${labelTextClass}`}>
                  線の種類（Mermaid記法）
                </div>
                {hasCustomLineOverride && (
                  <button
                    type="button"
                    onClick={() =>
                      updateEdgeProps(selectedEdge.id, {
                        lineStyle: null,
                        arrowType: null,
                        curveStyle: null,
                      })
                    }
                    className="text-[10px] font-semibold text-rose-500 hover:underline"
                  >
                    既定に戻す
                  </button>
                )}
              </div>
              <div className="grid grid-cols-3 gap-1">
                {(
                  [
                    ['solid', '実線 -->'],
                    ['dashed', '破線 -.->'],
                    ['thick', '太線 ==>'],
                  ] as [EdgeLineStyle, string][]
                ).map(([st, lbl]) => (
                  <button
                    key={st}
                    type="button"
                    onClick={() =>
                      updateEdgeProps(selectedEdge.id, { lineStyle: st })
                    }
                    className={`rounded-md border py-1 text-[10px] font-semibold transition ${
                      edgeLineStyle === st
                        ? 'border-indigo-500 bg-indigo-600 text-white'
                        : isLight
                        ? 'border-slate-300 bg-white text-slate-700 hover:bg-slate-100'
                        : 'border-slate-700 bg-slate-900 text-slate-300 hover:bg-slate-800'
                    }`}
                  >
                    {lbl}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <div className={`text-[11px] font-semibold mb-1 ${labelTextClass}`}>
                矢印の向き
              </div>
              <div className="grid grid-cols-3 gap-1">
                {(
                  [
                    ['arrow', '片矢印 -->'],
                    ['both', '両矢印 <-->'],
                    ['none', '線のみ ---'],
                  ] as [EdgeArrowType, string][]
                ).map(([ar, lbl]) => (
                  <button
                    key={ar}
                    type="button"
                    onClick={() =>
                      updateEdgeProps(selectedEdge.id, { arrowType: ar })
                    }
                    className={`rounded-md border py-1 text-[10px] font-semibold transition ${
                      edgeArrowType === ar
                        ? 'border-indigo-500 bg-indigo-600 text-white'
                        : isLight
                        ? 'border-slate-300 bg-white text-slate-700 hover:bg-slate-100'
                        : 'border-slate-700 bg-slate-900 text-slate-300 hover:bg-slate-800'
                    }`}
                  >
                    {lbl}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <div className={`text-[11px] font-semibold mb-1 ${labelTextClass}`}>
                線の軌道（カーブ形状）
              </div>
              <div className="grid grid-cols-3 gap-1">
                {(Object.keys(EDGE_CURVE_STYLE_META) as EdgeCurveStyle[]).map((cs) => (
                  <button
                    key={cs}
                    type="button"
                    title={EDGE_CURVE_STYLE_META[cs].description}
                    onClick={() =>
                      updateEdgeProps(selectedEdge.id, { curveStyle: cs })
                    }
                    className={`rounded-md border py-1 text-[10px] font-semibold transition ${
                      edgeCurveStyle === cs
                        ? 'border-indigo-500 bg-indigo-600 text-white'
                        : isLight
                        ? 'border-slate-300 bg-white text-slate-700 hover:bg-slate-100'
                        : 'border-slate-700 bg-slate-900 text-slate-300 hover:bg-slate-800'
                    }`}
                  >
                    {EDGE_CURVE_STYLE_META[cs].shortLabel}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* 線の色（プリセット＋自由カラーピッカー） */}
          <div className={`rounded-xl border p-2.5 space-y-2 ${subBoxClass}`}>
            <div className="flex items-center justify-between">
              <label className={`text-[11px] font-semibold ${labelTextClass}`}>
                線の色
              </label>
              {(selectedEdge.data?.color || edgeCustomHex) && (
                <button
                  type="button"
                  onClick={() =>
                    updateEdgeProps(selectedEdge.id, {
                      color: null,
                      customColor: null,
                    })
                  }
                  className="text-[10px] font-semibold text-rose-500 hover:underline"
                >
                  標準色に戻す
                </button>
              )}
            </div>
            <div className="flex items-center gap-1.5">
              {(Object.keys(ACCENT_COLORS) as AccentColor[]).map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => updateEdgeProps(selectedEdge.id, { color: c })}
                  style={{ backgroundColor: ACCENT_COLORS[c].hex }}
                  className={`h-5 w-5 rounded-full transition-transform ${
                    selectedEdge.data?.color === c && !edgeCustomHex
                      ? 'scale-115 ring-2 ring-indigo-500 ring-offset-1'
                      : 'opacity-65 hover:opacity-100'
                  }`}
                />
              ))}
            </div>
            <div className="flex items-center gap-2 pt-0.5">
              <span className="text-[10px] text-slate-400">カスタム色:</span>
              <input
                type="color"
                value={edgeCustomHex ?? '#6366f1'}
                onChange={(e) =>
                  updateEdgeProps(selectedEdge.id, { customColor: e.target.value })
                }
                className="h-6 w-8 cursor-pointer rounded border border-slate-400/50 bg-transparent p-0"
              />
              <input
                type="text"
                value={selectedEdge.data?.customColor ?? ''}
                placeholder="#6366f1"
                onChange={(e) =>
                  updateEdgeProps(selectedEdge.id, {
                    customColor: e.target.value || null,
                  })
                }
                className={`flex-1 rounded border px-1.5 py-0.5 font-mono text-[10.5px] outline-none ${inputClass}`}
              />
            </div>
          </div>

          <div className="space-y-2 pt-1">
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={Boolean(selectedEdge.animated)}
                onChange={(e) =>
                  updateEdgeProps(selectedEdge.id, { animated: e.target.checked })
                }
                className="rounded border-slate-400"
              />
              <span>流れアニメーション表示（重要分岐など）</span>
            </label>
          </div>
        </div>
      </aside>
    );
  }

  // 3) 未選択時：現在のルート／ボード自体の設定＆統計
  const cardNodes = board.nodes.filter((n) => n.data.kind !== 'lane');
  const endingCount = cardNodes.filter((n) => n.data.kind === 'ending').length;
  const branchCount = cardNodes.filter(
    (n) => n.data.kind === 'branch' || n.data.kind === 'condition'
  ).length;

  return (
    <aside className={`flex h-full w-80 shrink-0 flex-col border-l transition-colors ${panelClass}`}>
      <div className={`flex items-center gap-1.5 border-b px-3.5 py-2.5 ${headerBorderClass}`}>
        <Info className="h-4 w-4 text-indigo-500" />
        <span className="text-xs font-bold">現在のルート / ボード設定</span>
      </div>

      <div className="flex-1 overflow-y-auto p-3.5 space-y-3.5 text-xs">
        <div>
          <label className={`block text-[11px] font-semibold mb-1 ${labelTextClass}`}>
            ボード名（ルート名・話数タイトル）
          </label>
          <input
            type="text"
            value={board.name}
            onChange={(e) => updateBoardMeta(board.id, { name: e.target.value })}
            className={`w-full rounded-lg border px-2.5 py-1.5 text-xs font-semibold outline-none ${inputClass}`}
          />
        </div>

        <div className="grid grid-cols-2 gap-2">
          <div>
            <label className={`block text-[11px] font-semibold mb-1 ${labelTextClass}`}>
              分類カテゴリ
            </label>
            <input
              type="text"
              value={board.category}
              onChange={(e) =>
                updateBoardMeta(board.id, { category: e.target.value })
              }
              placeholder="共通ルート / 個別ルート / 話数別"
              className={`w-full rounded-lg border px-2 py-1.5 text-xs outline-none ${inputClass}`}
            />
          </div>
          <div>
            <label className={`block text-[11px] font-semibold mb-1 ${labelTextClass}`}>
              対象話数・範囲
            </label>
            <input
              type="text"
              value={board.episodeOrScope}
              onChange={(e) =>
                updateBoardMeta(board.id, { episodeOrScope: e.target.value })
              }
              placeholder="例: 第1話〜第2話"
              className={`w-full rounded-lg border px-2 py-1.5 text-xs outline-none ${inputClass}`}
            />
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2">
          <div>
            <label
              className={`block text-[11px] font-semibold mb-1 ${
                isLight ? 'text-emerald-700' : 'text-emerald-300'
              }`}
            >
              主な舞台（初期場所）
            </label>
            <input
              type="text"
              value={board.defaultLocation}
              onChange={(e) =>
                updateBoardMeta(board.id, { defaultLocation: e.target.value })
              }
              placeholder="例: 王都アステリア"
              className={`w-full rounded-lg border px-2 py-1.5 text-xs outline-none ${inputClass}`}
            />
          </div>
          <div>
            <label
              className={`block text-[11px] font-semibold mb-1 ${
                isLight ? 'text-amber-700' : 'text-amber-300'
              }`}
            >
              時間・季節の範囲
            </label>
            <input
              type="text"
              value={board.defaultTimeRange}
              onChange={(e) =>
                updateBoardMeta(board.id, { defaultTimeRange: e.target.value })
              }
              placeholder="例: 春 / Turn 1-3"
              className={`w-full rounded-lg border px-2 py-1.5 text-xs outline-none ${inputClass}`}
            />
          </div>
        </div>

        <div>
          <label className={`block text-[11px] font-semibold mb-1 ${labelTextClass}`}>
            テーマカラー
          </label>
          <div className="flex items-center gap-1.5">
            {(Object.keys(ACCENT_COLORS) as AccentColor[]).map((c) => (
              <button
                key={c}
                type="button"
                onClick={() => updateBoardMeta(board.id, { color: c })}
                style={{ backgroundColor: ACCENT_COLORS[c].hex }}
                className={`h-5 w-5 rounded-full transition-transform ${
                  board.color === c
                    ? 'scale-115 ring-2 ring-indigo-500 ring-offset-1'
                    : 'opacity-65 hover:opacity-100'
                }`}
              />
            ))}
          </div>
        </div>

        <div>
          <label className={`block text-[11px] font-semibold mb-1 ${labelTextClass}`}>
            ボード概要・ルート方針メモ
          </label>
          <textarea
            rows={3}
            value={board.description}
            onChange={(e) =>
              updateBoardMeta(board.id, { description: e.target.value })
            }
            placeholder="このルートや話数のテーマ、クリア条件、注意点など..."
            className={`w-full rounded-lg border px-2.5 py-2 text-xs outline-none resize-y ${inputClass}`}
          />
        </div>

        {/* ボード統計カード */}
        <div className={`rounded-xl border p-3 space-y-2 ${subBoxClass}`}>
          <div className="text-[11px] font-bold">ボード構成サマリー</div>
          <div className="grid grid-cols-3 gap-2 text-center">
            <div
              className={`rounded-lg p-2 border ${
                isLight ? 'bg-white border-slate-200' : 'bg-slate-900 border-slate-800'
              }`}
            >
              <div className="text-base font-bold text-indigo-500">
                {cardNodes.length}
              </div>
              <div className="text-[10px] text-slate-400">総ノード</div>
            </div>
            <div
              className={`rounded-lg p-2 border ${
                isLight ? 'bg-white border-slate-200' : 'bg-slate-900 border-slate-800'
              }`}
            >
              <div className="text-base font-bold text-amber-500">
                {branchCount}
              </div>
              <div className="text-[10px] text-slate-400">分岐・判定</div>
            </div>
            <div
              className={`rounded-lg p-2 border ${
                isLight ? 'bg-white border-slate-200' : 'bg-slate-900 border-slate-800'
              }`}
            >
              <div className="text-base font-bold text-rose-500">
                {endingCount}
              </div>
              <div className="text-[10px] text-slate-400">結末・END</div>
            </div>
          </div>
        </div>

        {/* 操作ヒント */}
        <div
          className={`rounded-xl border p-3 text-[11px] leading-relaxed space-y-1 ${
            isLight
              ? 'border-slate-200 bg-slate-50 text-slate-600'
              : 'border-slate-800/80 bg-slate-950/40 text-slate-400'
          }`}
        >
          <div className="font-semibold">素早い操作のコツ</div>
          <div>・<strong>「接続 / 切離」</strong>ボタン（またはカードの🔗）でクリック接続</div>
          <div>・接続線をクリックして選択すると上部バー・右パネルから<strong>「切り離す」</strong>が可能</div>
          <div>・<strong>縦整列 / 横整列</strong>で同じ時間軸のノードが同じ行・列に整列</div>
          <div>・<strong>被り解消</strong>で現在の配置のまま重なりだけを整理</div>
        </div>
      </div>
    </aside>
  );
};
