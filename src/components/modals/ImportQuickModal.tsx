import React, { useMemo, useState } from 'react';
import {
  X,
  Sparkles,
  FileCode2,
  FileSpreadsheet,
  FileJson,
  Image as ImageIcon,
  Upload,
  CheckCircle2,
  Wand2,
} from 'lucide-react';
import { useFlowStore } from '../../store/useFlowStore';
import { UI_THEMES } from '../../utils/colors';
import { parseFlowCsvImport, parseQuickFlowText } from '../../utils/formats';
import { parseMermaidFlowchart } from '../../utils/mermaidImport';
import { parseJsonCanvas } from '../../utils/jsonCanvas';
import {
  extractProjectFromPngBuffer,
  extractProjectFromSvgString,
  parseImportedProjectJson,
} from '../../utils/imageEmbed';

interface ImportQuickModalProps {
  onClose: () => void;
}

type ImportTab = 'text' | 'mermaid' | 'csv' | 'canvas' | 'image';

const SAMPLE_QUICK_TEXT = `# 枠名.シーン名 形式で時間軸・章レーン枠も同時に作成できます
第1話.王都到着 (種別: 開始, 場所: 王都広場, 時間: Turn 1)
第1話.王都到着 -> 第1話.訪問先を選択: 演説終了後
第1話.訪問先を選択 (種別: 分岐, 場所: 市街分岐路, 時間: Turn 2)
第1話.訪問先を選択 ==> 第2話.大聖堂の救援: 選択肢A：聖女を助ける [thick]
第1話.訪問先を選択 -.-> 第2話.北城門の防衛: 選択肢B：前線で戦う [dashed]
第2話.大聖堂の救援 -> 第2話.聖女ルート突入: 結界防衛成功
第2話.聖女ルート突入 (種別: 結末, 時間: Turn 3)`;

const MERMAID_SAMPLE = `flowchart TD
  A([開始]) -->|探索する| B{分岐：森の入口}
  B ==>|右の道| C[遺跡を発見]
  B -.->|引き返す| D([村へ戻る])
  style A fill:#dcfce7,stroke:#16a34a,color:#14532d
  style B fill:#fef9c3,stroke:#ca8a04,color:#422006
  style C fill:#e0f2fe,stroke:#0284c7,color:#0c4a6e`;

const SAMPLE_CSV = `source,target,label,lineStyle,arrowType
開始シーン,森の分岐,探索開始,solid,arrow
森の分岐,古代遺跡の発見,右の道へ進む,thick,arrow
森の分岐,野営地へ撤退,引き返す,dashed,arrow`;

export const ImportQuickModal: React.FC<ImportQuickModalProps> = ({ onClose }) => {
  const uiTheme = useFlowStore((s) => s.uiTheme);
  const isLight = UI_THEMES[uiTheme].isLight;
  const project = useFlowStore(
    (s) => s.projects.find((p) => p.id === s.activeProjectId) ?? s.projects[0]
  );

  const importBatchDataToActiveBoard = useFlowStore((s) => s.importBatchDataToActiveBoard);
  const importMermaidToActiveBoard = useFlowStore((s) => s.importMermaidToActiveBoard);
  const importJsonCanvasToActiveBoard = useFlowStore((s) => s.importJsonCanvasToActiveBoard);
  const importProjectJson = useFlowStore((s) => s.importProjectJson);

  const [tab, setTab] = useState<ImportTab>('text');
  const [importMode, setImportMode] = useState<'append' | 'replace'>('append');
  const [layoutMode, setLayoutMode] = useState<'TB' | 'LR' | 'ELK_TB' | 'none'>('TB');

  const [quickText, setQuickText] = useState(SAMPLE_QUICK_TEXT);
  const [createLanes, setCreateLanes] = useState(true);

  const [mermaidInput, setMermaidInput] = useState('');
  const [csvText, setCsvText] = useState('');
  const [canvasInput, setCanvasInput] = useState('');
  const [statusMsg, setStatusMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const parsedQuickPreview = useMemo(
    () => parseQuickFlowText(quickText, createLanes),
    [quickText, createLanes]
  );
  const quickCardCount = useMemo(
    () => parsedQuickPreview.nodes.filter((n) => n.data.kind !== 'lane').length,
    [parsedQuickPreview.nodes]
  );

  const parsedCsvPreview = useMemo(
    () => (csvText.trim() ? parseFlowCsvImport(csvText, project) : { nodes: [], edges: [] }),
    [csvText, project]
  );

  const handleApplyQuickText = () => {
    if (quickCardCount === 0) {
      setStatusMsg({ type: 'err', text: '取り込めるシーン・分岐行が見つかりませんでした。' });
      return;
    }
    importBatchDataToActiveBoard({
      nodes: parsedQuickPreview.nodes,
      edges: parsedQuickPreview.edges,
      mode: importMode,
      layout: layoutMode,
    });
    onClose();
  };

  const handleApplyMermaid = () => {
    setStatusMsg(null);
    if (!mermaidInput.trim()) {
      setStatusMsg({ type: 'err', text: 'Mermaidコードを入力してください。' });
      return;
    }
    const parsed = parseMermaidFlowchart(mermaidInput);
    if (parsed.nodes.length === 0) {
      setStatusMsg({
        type: 'err',
        text: '読み込めるノードが見つかりませんでした。flowchart TD / LR 形式で入力してください。',
      });
      return;
    }
    importMermaidToActiveBoard({
      nodes: parsed.nodes,
      edges: parsed.edges,
      mode: importMode,
      direction: parsed.direction,
    });
    onClose();
  };

  const handleApplyCsv = () => {
    if (parsedCsvPreview.nodes.length === 0) {
      setStatusMsg({
        type: 'err',
        text: '有効なCSV行が見つかりませんでした（1行目にヘッダーが必要です）。',
      });
      return;
    }
    importBatchDataToActiveBoard({
      nodes: parsedCsvPreview.nodes,
      edges: parsedCsvPreview.edges,
      mode: importMode,
      layout: parsedCsvPreview.edges.length > 0 ? layoutMode : 'none',
    });
    onClose();
  };

  const handleApplyCanvas = () => {
    setStatusMsg(null);
    if (!canvasInput.trim()) {
      setStatusMsg({
        type: 'err',
        text: 'JSON Canvas (.canvas) の内容を入力またはファイル選択してください。',
      });
      return;
    }
    const parsed = parseJsonCanvas(canvasInput);
    if (parsed.nodes.length === 0) {
      setStatusMsg({
        type: 'err',
        text: parsed.warnings[0] ?? '読み込めるノードが見つかりませんでした。',
      });
      return;
    }
    importJsonCanvasToActiveBoard({
      nodes: parsed.nodes,
      edges: parsed.edges,
      mode: importMode,
    });
    onClose();
  };

  const handleFileUpload = async (file: File) => {
    setStatusMsg(null);
    const lower = file.name.toLowerCase();
    try {
      if (lower.endsWith('.png')) {
        const buf = await file.arrayBuffer();
        const proj = extractProjectFromPngBuffer(buf);
        if (proj) {
          importProjectJson(proj);
          setStatusMsg({ type: 'ok', text: `PNG画像から「${proj.name}」を復元しました。` });
          setTimeout(onClose, 550);
        } else {
          setStatusMsg({
            type: 'err',
            text: 'このPNG画像にはRouteWeaverの編集データが埋め込まれていません。',
          });
        }
      } else if (lower.endsWith('.svg')) {
        const text = await file.text();
        const proj = extractProjectFromSvgString(text);
        if (proj) {
          importProjectJson(proj);
          setStatusMsg({ type: 'ok', text: `SVG画像から「${proj.name}」を復元しました。` });
          setTimeout(onClose, 550);
        } else {
          setStatusMsg({
            type: 'err',
            text: 'このSVG画像にはRouteWeaverの編集データが埋め込まれていません。',
          });
        }
      } else if (lower.endsWith('.canvas')) {
        setCanvasInput(await file.text());
        setTab('canvas');
      } else if (lower.endsWith('.json')) {
        const text = await file.text();
        const proj = parseImportedProjectJson(text);
        if (proj) {
          importProjectJson(proj);
          setStatusMsg({ type: 'ok', text: `JSONから「${proj.name}」を読み込みました。` });
          setTimeout(onClose, 550);
        } else {
          // JSON Canvas の可能性を試す
          const canvasParsed = parseJsonCanvas(text);
          if (canvasParsed.nodes.length > 0) {
            setCanvasInput(text);
            setTab('canvas');
          } else {
            setStatusMsg({ type: 'err', text: 'RouteWeaver形式のJSONとして読み込めませんでした。' });
          }
        }
      } else if (lower.endsWith('.csv')) {
        setCsvText(await file.text());
        setTab('csv');
      } else if (lower.endsWith('.mmd') || lower.endsWith('.mermaid') || lower.endsWith('.md')) {
        setMermaidInput(await file.text());
        setTab('mermaid');
      } else {
        setStatusMsg({
          type: 'err',
          text: '対応していないファイル形式です（PNG / SVG / JSON / CANVAS / CSV / MMD）。',
        });
      }
    } catch {
      setStatusMsg({ type: 'err', text: 'ファイルの読み込みに失敗しました。' });
    }
  };

  const tabBtnCls = (active: boolean) =>
    `inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
      active
        ? 'bg-indigo-600 text-white shadow-sm'
        : isLight
        ? 'text-slate-600 hover:bg-slate-200/80'
        : 'text-slate-300 hover:bg-slate-800'
    }`;

  return (
    <div
      data-modal-open="true"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="theme-surface flex max-h-[90vh] w-full max-w-3xl flex-col rounded-2xl border border-slate-700 bg-slate-900 text-slate-100 shadow-2xl"
      >
        <div className="flex items-center justify-between border-b border-slate-800 px-5 py-3.5">
          <div>
            <h2 className="text-base font-bold text-slate-50">
              取込・一括生成（D2風テキスト / Mermaid / CSV / Canvas / 埋め込み画像）
            </h2>
            <p className="text-xs text-slate-400">
              テキストや台帳CSVからフローチャートを一括生成したり、書き出したPNG/SVG画像から再編集できます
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

        {/* タブ切替 */}
        <div className="flex flex-wrap gap-1.5 border-b border-slate-800 px-5 py-2.5">
          <button type="button" onClick={() => setTab('text')} className={tabBtnCls(tab === 'text')}>
            <Sparkles className="h-3.5 w-3.5" />
            テキスト一括生成 (D2風)
          </button>
          <button type="button" onClick={() => setTab('mermaid')} className={tabBtnCls(tab === 'mermaid')}>
            <FileCode2 className="h-3.5 w-3.5" />
            Mermaid
          </button>
          <button type="button" onClick={() => setTab('csv')} className={tabBtnCls(tab === 'csv')}>
            <FileSpreadsheet className="h-3.5 w-3.5" />
            CSV 取込
          </button>
          <button type="button" onClick={() => setTab('canvas')} className={tabBtnCls(tab === 'canvas')}>
            <FileJson className="h-3.5 w-3.5" />
            Obsidian (.canvas)
          </button>
          <button type="button" onClick={() => setTab('image')} className={tabBtnCls(tab === 'image')}>
            <ImageIcon className="h-3.5 w-3.5" />
            PNG/SVGから再編集・JSON
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-4 text-xs">
          {statusMsg && (
            <div
              className={`flex items-center gap-2 rounded-lg border px-3 py-2 font-semibold ${
                statusMsg.type === 'ok'
                  ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-400'
                  : 'border-rose-500/40 bg-rose-500/15 text-rose-400'
              }`}
            >
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              <span>{statusMsg.text}</span>
            </div>
          )}

          {/* 追加 / 置換 共通バー（image タブ以外） */}
          {tab !== 'image' && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-800 bg-slate-950/70 px-3.5 py-2">
              <div className="flex items-center gap-4 text-slate-300">
                <span className="font-semibold text-slate-400">反映方法:</span>
                <label className="inline-flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="radio"
                    name="rw-import-mode"
                    checked={importMode === 'append'}
                    onChange={() => setImportMode('append')}
                  />
                  <span>現在のボードに追加</span>
                </label>
                <label className="inline-flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="radio"
                    name="rw-import-mode"
                    checked={importMode === 'replace'}
                    onChange={() => setImportMode('replace')}
                  />
                  <span>現在のボードを置換</span>
                </label>
              </div>

              {(tab === 'text' || tab === 'csv') && (
                <label className="inline-flex items-center gap-1.5">
                  <span className="text-slate-400">自動整列:</span>
                  <select
                    value={layoutMode}
                    onChange={(e) => setLayoutMode(e.target.value as typeof layoutMode)}
                    className="rounded-lg border border-slate-700 bg-slate-900 px-2 py-1 text-[11px] text-slate-200 outline-none"
                  >
                    <option value="TB">縦整列 (時間軸)</option>
                    <option value="LR">横整列 (時間軸)</option>
                    <option value="ELK_TB">ELK (交差最小・縦)</option>
                    <option value="none">整列しない</option>
                  </select>
                </label>
              )}
            </div>
          )}

          {tab === 'text' && (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-[11px] text-slate-400">
                  記法例: <code className="font-mono">第1話.シーンA -&gt; 第2話.シーンB: 選択肢A [thick]</code>
                </span>
                <button
                  type="button"
                  onClick={() => setQuickText(SAMPLE_QUICK_TEXT)}
                  className="text-[11px] font-semibold text-indigo-400 hover:underline"
                >
                  サンプルを復元
                </button>
              </div>
              <textarea
                rows={10}
                value={quickText}
                onChange={(e) => setQuickText(e.target.value)}
                className="w-full rounded-xl border border-slate-800 bg-slate-950 p-3 font-mono text-xs leading-relaxed text-slate-100 outline-none focus:border-indigo-500"
              />
              <div className="flex flex-wrap items-center justify-between gap-3">
                <label className="inline-flex items-center gap-1.5 cursor-pointer text-slate-300">
                  <input
                    type="checkbox"
                    checked={createLanes}
                    onChange={(e) => setCreateLanes(e.target.checked)}
                  />
                  <span>「枠名.シーン名」からレーン枠を自動作成</span>
                </label>
                <div className="flex items-center gap-3">
                  <span className="text-[11px] text-slate-400">
                    検出: シーン {quickCardCount}件 / 接続線 {parsedQuickPreview.edges.length}本
                  </span>
                  <button
                    type="button"
                    onClick={handleApplyQuickText}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-500 transition"
                  >
                    <Wand2 className="h-3.5 w-3.5" />
                    ボードに一括生成
                  </button>
                </div>
              </div>
            </div>
          )}

          {tab === 'mermaid' && (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-[11px] text-slate-400">
                  flowchart TD / LR、subgraph、style（fill/stroke/color）、矢印ラベルに対応
                </span>
                <button
                  type="button"
                  onClick={() => setMermaidInput(MERMAID_SAMPLE)}
                  className="text-[11px] font-semibold text-amber-400 hover:underline"
                >
                  サンプルを入力
                </button>
              </div>
              <textarea
                rows={10}
                value={mermaidInput}
                onChange={(e) => setMermaidInput(e.target.value)}
                placeholder={`flowchart TD\n  A([開始]) -->|条件| B{分岐}`}
                className="w-full rounded-xl border border-slate-800 bg-slate-950 p-3 font-mono text-xs leading-relaxed text-slate-100 outline-none focus:border-amber-500"
              />
              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={handleApplyMermaid}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-amber-600 px-4 py-2 text-xs font-semibold text-white hover:bg-amber-500 transition"
                >
                  <Upload className="h-3.5 w-3.5" />
                  Mermaidを読み込む
                </button>
              </div>
            </div>
          )}

          {tab === 'csv' && (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-[11px] text-slate-400">
                  シーン台帳CSV（title, kind, location, timeLabel...）または分岐表CSV（source, target, label...）を自動判別
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setCsvText(SAMPLE_CSV)}
                    className="text-[11px] font-semibold text-indigo-400 hover:underline"
                  >
                    サンプルCSV挿入
                  </button>
                  <label className="cursor-pointer inline-flex items-center gap-1 rounded-lg border border-indigo-500/40 px-2.5 py-1 text-[11px] font-semibold text-indigo-300 hover:bg-indigo-500/15">
                    <Upload className="h-3 w-3" />
                    .csv選択
                    <input
                      type="file"
                      accept=".csv,text/csv"
                      className="hidden"
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        if (f) void handleFileUpload(f);
                        e.target.value = '';
                      }}
                    />
                  </label>
                </div>
              </div>
              <textarea
                rows={10}
                value={csvText}
                onChange={(e) => setCsvText(e.target.value)}
                placeholder="CSVの内容を貼り付けるか、.csv ファイルを選択してください"
                className="w-full rounded-xl border border-slate-800 bg-slate-950 p-3 font-mono text-xs leading-relaxed text-slate-100 outline-none focus:border-emerald-500"
              />
              <div className="flex items-center justify-between">
                <span className="text-[11px] text-slate-400">
                  検出: ノード {parsedCsvPreview.nodes.length}件 / 接続線 {parsedCsvPreview.edges.length}本
                </span>
                <button
                  type="button"
                  onClick={handleApplyCsv}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-500 transition"
                >
                  <Upload className="h-3.5 w-3.5" />
                  CSVを取り込む
                </button>
              </div>
            </div>
          )}

          {tab === 'canvas' && (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-[11px] text-slate-400">
                  Obsidian互換の JSON Canvas 1.0 (.canvas) からカード・枠・接続線を読み込みます
                </span>
                <label className="cursor-pointer inline-flex items-center gap-1 rounded-lg border border-violet-500/40 px-2.5 py-1 text-[11px] font-semibold text-violet-300 hover:bg-violet-500/15">
                  <Upload className="h-3 w-3" />
                  .canvas選択
                  <input
                    type="file"
                    accept=".canvas,.json,application/json"
                    className="hidden"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) void handleFileUpload(f);
                      e.target.value = '';
                    }}
                  />
                </label>
              </div>
              <textarea
                rows={10}
                value={canvasInput}
                onChange={(e) => setCanvasInput(e.target.value)}
                placeholder={`{\n  "nodes": [{ "id": "n1", "type": "text", "x": 0, "y": 0, "width": 280, "height": 140, "text": "# シーン1" }],\n  "edges": []\n}`}
                className="w-full rounded-xl border border-slate-800 bg-slate-950 p-3 font-mono text-xs leading-relaxed text-slate-100 outline-none focus:border-violet-500"
              />
              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={handleApplyCanvas}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-violet-600 px-4 py-2 text-xs font-semibold text-white hover:bg-violet-500 transition"
                >
                  <Upload className="h-3.5 w-3.5" />
                  JSON Canvasを読み込む
                </button>
              </div>
            </div>
          )}

          {tab === 'image' && (
            <div className="space-y-4">
              <div
                onDragOver={(e) => e.preventDefault()}
                onDrop={(e) => {
                  e.preventDefault();
                  const f = e.dataTransfer.files?.[0];
                  if (f) void handleFileUpload(f);
                }}
                className="flex flex-col items-center justify-center gap-3 rounded-2xl border-2 border-dashed border-indigo-500/40 bg-indigo-950/20 p-10 text-center"
              >
                <ImageIcon className="h-10 w-10 text-indigo-400" />
                <div className="space-y-1">
                  <div className="text-sm font-bold text-slate-50">
                    RouteWeaverで書き出した PNG / SVG 画像、または JSON をドロップ
                  </div>
                  <p className="text-[11px] text-slate-400">
                    「編集データを画像に埋め込む」ON で書き出した画像からそのまま再編集できます（キャンバス上への直接ドロップにも対応）
                  </p>
                </div>
                <label className="cursor-pointer inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-500 transition">
                  <Upload className="h-3.5 w-3.5" />
                  ファイルを選択（PNG / SVG / JSON）
                  <input
                    type="file"
                    accept=".png,.svg,.json"
                    className="hidden"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) void handleFileUpload(f);
                      e.target.value = '';
                    }}
                  />
                </label>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
