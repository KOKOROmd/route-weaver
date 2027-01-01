import { applySpoilers } from '../../utils/spoiler';
import React, { useMemo, useState } from 'react';
import {
  X,
  FileText,
  Image as ImageIcon,
  FileJson,
  Copy,
  Check,
  Download,
  Upload,
} from 'lucide-react';
import { useFlowStore } from '../../store/useFlowStore';
import { UI_THEMES } from '../../utils/colors';
import {
  downloadTextFile,
  exportBoardAsImage,
  getImageLayout,
  generateProjectMarkdown,
} from '../../utils/exporters';
import { parseMermaidFlowchart } from '../../utils/mermaidImport';
import { exportBoardToJsonCanvas, parseJsonCanvas } from '../../utils/jsonCanvas';

const MERMAID_SAMPLE = `flowchart TD
  A([開始]) -->|探索する| B{分岐：森の入口}
  B ==>|右の道| C[遺跡を発見]
  B -.->|引き返す| D([村へ戻る])
  style A fill:#dcfce7,stroke:#16a34a,color:#14532d
  style B fill:#fef9c3,stroke:#ca8a04,color:#422006
  style C fill:#e0f2fe,stroke:#0284c7,color:#0c4a6e`;

interface ExportModalProps {
  canvasWrapperRef: React.RefObject<HTMLDivElement | null>;
  onClose: () => void;
}

export const ExportModal: React.FC<ExportModalProps> = ({
  canvasWrapperRef,
  onClose,
}) => {
  const uiTheme = useFlowStore((s) => s.uiTheme);
  const project = useFlowStore((s) =>
    s.projects.find((p) => p.id === s.activeProjectId) ?? s.projects[0]
  );
  const board = useMemo(
    () =>
      project.boards.find((b) => b.id === project.activeBoardId) ??
      project.boards[0],
    [project]
  );

  const importMermaidToActiveBoard = useFlowStore((s) => s.importMermaidToActiveBoard);
  const importJsonCanvasToActiveBoard = useFlowStore((s) => s.importJsonCanvasToActiveBoard);

  const [mdScope, setMdScope] = useState<'active' | 'all'>('all');
  const [spoilerSafe, setSpoilerSafe] = useState(true);
  const [includeMermaid, setIncludeMermaid] = useState(true);
  const [copied, setCopied] = useState(false);
  const imageNodes = useMemo(() => applySpoilers(board).nodes, [board]);
  const shrunk = useMemo(() => imageNodes.length > 0 && getImageLayout(imageNodes).shrunk, [imageNodes]);
  const [exportingImg, setExportingImg] = useState<'png' | 'svg' | null>(null);
  const [imgError, setImgError] = useState<string | null>(null);
  const [mermaidInput, setMermaidInput] = useState('');
  const [mermaidImportMode, setMermaidImportMode] = useState<'append' | 'replace'>('append');
  const [mermaidError, setMermaidError] = useState<string | null>(null);
  const [canvasInput, setCanvasInput] = useState('');
  const [canvasImportMode, setCanvasImportMode] = useState<'append' | 'replace'>('append');
  const [canvasError, setCanvasError] = useState<string | null>(null);

  const handleJsonCanvasExport = () => {
    const doc = exportBoardToJsonCanvas(project, board, spoilerSafe);
    downloadTextFile(
      `${safeFilename(project.name)}_${safeFilename(board.name)}.canvas`,
      JSON.stringify(doc, null, 2),
      'application/json;charset=utf-8'
    );
  };

  const handleJsonCanvasFileSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      setCanvasInput(text);
      setCanvasError(null);
    } catch {
      setCanvasError('ファイルの読み込みに失敗しました。');
    } finally {
      e.target.value = '';
    }
  };

  const handleJsonCanvasImport = () => {
    setCanvasError(null);
    if (!canvasInput.trim()) {
      setCanvasError('JSON Canvas (.canvas) の内容を入力またはファイル選択してください。');
      return;
    }
    const parsed = parseJsonCanvas(canvasInput);
    if (parsed.nodes.length === 0) {
      setCanvasError(
        parsed.warnings[0] ?? '読み込めるノードが見つかりませんでした。'
      );
      return;
    }
    importJsonCanvasToActiveBoard({
      nodes: parsed.nodes,
      edges: parsed.edges,
      mode: canvasImportMode,
    });
    onClose();
  };

  const handleMermaidImport = () => {
    setMermaidError(null);
    if (!mermaidInput.trim()) {
      setMermaidError('Mermaidコードを入力してください。');
      return;
    }
    const parsed = parseMermaidFlowchart(mermaidInput);
    if (parsed.nodes.length === 0) {
      setMermaidError('読み込めるノードが見つかりませんでした。flowchart TD / LR 形式で入力してください。');
      return;
    }
    importMermaidToActiveBoard({
      nodes: parsed.nodes,
      edges: parsed.edges,
      mode: mermaidImportMode,
      direction: parsed.direction,
    });
    onClose();
  };

  const markdownPreview = useMemo(
    () => generateProjectMarkdown(project, mdScope, includeMermaid, spoilerSafe),
    [project, mdScope, includeMermaid, spoilerSafe]
  );

  const safeFilename = (text: string) =>
    text.replace(/[\\/:*?"<>|]/g, '_').trim() || 'flowchart';

  const handleCopyMd = async () => {
    await navigator.clipboard.writeText(markdownPreview);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleImageExport = async (format: 'png' | 'svg') => {
    if (!canvasWrapperRef.current) return;
    setImgError(null);
    setExportingImg(format);
    try {
      await exportBoardAsImage(
        canvasWrapperRef.current,
        imageNodes,
        `${safeFilename(project.name)}_${safeFilename(board.name)}`,
        format,
        UI_THEMES[uiTheme].canvasBgHex
      );
    } catch (e) {
      setImgError(
        e instanceof Error ? e.message : '画像の書き出しに失敗しました。'
      );
    } finally {
      setExportingImg(null);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4">
      <div className="theme-surface flex max-h-[90vh] w-full max-w-3xl flex-col rounded-2xl border border-slate-700 bg-slate-900 shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-800 px-5 py-3.5">
          <div>
            <h2 className="text-base font-bold text-slate-50">
              書き出し・共有（画像 / Markdown / JSON保存）
            </h2>
            <p className="text-xs text-slate-400">
              仕様書・TRPGシナリオ用のMarkdown、全体画像（PNG/SVG）、バックアップ用JSONとして出力できます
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

        <div className="flex-1 overflow-y-auto p-5 space-y-5 text-xs">
          {/* 1. 画像（PNG / SVG）＆ JSONバックアップ */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="rounded-xl border border-slate-800 bg-slate-950/80 p-4 space-y-2.5">
              <div className="flex items-center gap-2 font-bold text-emerald-300">
                <ImageIcon className="h-4 w-4" />
                <span>現在のボードを画像で保存</span>
              </div>
              <p className="text-[11px] text-slate-400">
                現在開いている「{board.name}」のフロー全体を自動余白計算して画像出力します。
              </p>
              {shrunk && (
                <p className="text-xs">全体を収めるため文字が小さくなります（拡大閲覧にはSVGがおすすめです）</p>
              )}
              {imgError && (
                <div className="text-[11px] text-rose-400">{imgError}</div>
              )}
              <div className="flex gap-2 pt-1">
                <button
                  type="button"
                  disabled={exportingImg !== null}
                  onClick={() => handleImageExport('png')}
                  className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-2 text-xs font-semibold text-white hover:bg-emerald-500 disabled:opacity-50 transition"
                >
                  <Download className="h-3.5 w-3.5" />
                  {exportingImg === 'png' ? '生成中...' : 'PNG画像 (高解像度)'}
                </button>
                <button
                  type="button"
                  disabled={exportingImg !== null}
                  onClick={() => handleImageExport('svg')}
                  className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-lg border border-emerald-500/40 bg-emerald-950/40 px-3 py-2 text-xs font-semibold text-emerald-200 hover:bg-emerald-900/50 disabled:opacity-50 transition"
                >
                  <Download className="h-3.5 w-3.5" />
                  {exportingImg === 'svg' ? '生成中...' : 'SVGベクター'}
                </button>
              </div>
            </div>

            <div className="rounded-xl border border-slate-800 bg-slate-950/80 p-4 space-y-2.5">
              <div className="flex items-center gap-2 font-bold text-sky-300">
                <FileJson className="h-4 w-4" />
                <span>プロジェクト全体JSONバックアップ</span>
              </div>
              <p className="text-[11px] text-slate-400">
                全ルート・場所・時間・カスタム項目を完全保持したJSONファイルを保存します（左上の読み込みボタンからいつでも復元可能）。
              </p>
              <div className="pt-1">
                <button
                  type="button"
                  onClick={() =>
                    downloadTextFile(
                      `${safeFilename(project.name)}.json`,
                      JSON.stringify(project, null, 2),
                      'application/json;charset=utf-8'
                    )
                  }
                  className="w-full inline-flex items-center justify-center gap-1.5 rounded-lg bg-sky-600 px-3 py-2 text-xs font-semibold text-white hover:bg-sky-500 transition"
                >
                  <Download className="h-3.5 w-3.5" />
                  JSONファイルを保存 (.json)
                </button>
              </div>
            </div>
          </div>

          {/* 2. Markdown 仕様書・プロット書き出し */}
          <div className="rounded-xl border border-slate-800 bg-slate-950/80 p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 font-bold text-indigo-300">
                <FileText className="h-4 w-4" />
                <span>Markdown ドキュメント書き出し（シナリオ台本・仕様書向け）</span>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <select
                  value={mdScope}
                  onChange={(e) => setMdScope(e.target.value as 'active' | 'all')}
                  className="rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1 text-xs text-slate-200 outline-none focus:border-indigo-500"
                >
                  <option value="all">全ルート・全ボード一括出力</option>
                  <option value="active">現在のボードのみ ({board.name})</option>
                </select>

                <label className="inline-flex items-center gap-1.5 text-slate-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={includeMermaid}
                    onChange={(e) => setIncludeMermaid(e.target.checked)}
                    className="rounded border-slate-600 bg-slate-900"
                  />
                  <span>Mermaidフロー図を含める</span>
                </label>
                <label className="inline-flex items-center gap-1.5 text-slate-300 cursor-pointer">
                  <input type="checkbox" checked={spoilerSafe} onChange={e => setSpoilerSafe(e.target.checked)} />
                  非表示ノードを除外する（伏せ字を反映する）
                </label>
              </div>
            </div>

            <textarea
              readOnly
              value={markdownPreview}
              rows={12}
              className="w-full rounded-xl border border-slate-800 bg-slate-900/90 p-3 font-mono text-[11px] leading-relaxed text-slate-200 outline-none"
            />

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={handleCopyMd}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800 px-3.5 py-2 text-xs font-semibold text-slate-100 hover:bg-slate-700 transition"
              >
                {copied ? (
                  <>
                    <Check className="h-3.5 w-3.5 text-emerald-400" />
                    コピーしました
                  </>
                ) : (
                  <>
                    <Copy className="h-3.5 w-3.5" />
                    クリップボードにコピー
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={() =>
                  downloadTextFile(
                    `${safeFilename(project.name)}${
                      mdScope === 'active' ? `_${safeFilename(board.name)}` : '_全ルート'
                    }.md`,
                    markdownPreview,
                    'text/markdown;charset=utf-8'
                  )
                }
                className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-500 transition"
              >
                <Download className="h-3.5 w-3.5" />
                Markdownを保存 (.md)
              </button>
            </div>
          </div>

          {/* 3. Mermaid コードからインポート */}
          <div className="rounded-xl border border-slate-800 bg-slate-950/80 p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 font-bold text-amber-300">
                <Upload className="h-4 w-4" />
                <span>Mermaid コードから読み込み（style / subgraph / 矢印ラベル対応）</span>
              </div>
              <button
                type="button"
                onClick={() => {
                  setMermaidInput(MERMAID_SAMPLE);
                  setMermaidError(null);
                }}
                className="rounded-md border border-amber-500/40 bg-amber-950/40 px-2.5 py-1 text-[11px] font-semibold text-amber-200 hover:bg-amber-900/50 transition"
              >
                サンプルを入力
              </button>
            </div>

            <textarea
              value={mermaidInput}
              onChange={(e) => setMermaidInput(e.target.value)}
              rows={6}
              placeholder={`flowchart TD\n  A([開始]) -->|条件| B{分岐}\n  style A fill:#dcfce7,stroke:#16a34a,color:#14532d`}
              className="w-full rounded-xl border border-slate-800 bg-slate-900/90 p-3 font-mono text-[11px] leading-relaxed text-slate-200 outline-none focus:border-amber-500"
            />

            {mermaidError && (
              <div className="text-[11px] text-rose-400">{mermaidError}</div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-3 text-slate-300">
                <label className="inline-flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="radio"
                    name="mermaid-import-mode"
                    checked={mermaidImportMode === 'append'}
                    onChange={() => setMermaidImportMode('append')}
                  />
                  <span>現在のボードに追加</span>
                </label>
                <label className="inline-flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="radio"
                    name="mermaid-import-mode"
                    checked={mermaidImportMode === 'replace'}
                    onChange={() => setMermaidImportMode('replace')}
                  />
                  <span>現在のボードを置換</span>
                </label>
              </div>

              <button
                type="button"
                onClick={handleMermaidImport}
                className="inline-flex items-center gap-1.5 rounded-lg bg-amber-600 px-4 py-2 text-xs font-semibold text-white hover:bg-amber-500 transition"
              >
                <Upload className="h-3.5 w-3.5" />
                Mermaidをボードへ読み込む
              </button>
            </div>
          </div>

          {/* 4. JSON Canvas (Obsidian .canvas) 書き出し・読み込み */}
          <div className="rounded-xl border border-slate-800 bg-slate-950/80 p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 font-bold text-violet-300">
                <FileJson className="h-4 w-4" />
                <span>JSON Canvas (.canvas) 書き出し・読み込み（Obsidian互換）</span>
              </div>
              <div className="flex items-center gap-2">
                <label className="inline-flex cursor-pointer items-center gap-1 rounded-md border border-violet-500/40 bg-violet-950/40 px-2.5 py-1 text-[11px] font-semibold text-violet-200 hover:bg-violet-900/50 transition">
                  <Upload className="h-3 w-3" />
                  <span>.canvasファイルを選択</span>
                  <input
                    type="file"
                    accept=".canvas,.json,application/json"
                    onChange={handleJsonCanvasFileSelect}
                    className="hidden"
                  />
                </label>
                <button
                  type="button"
                  onClick={handleJsonCanvasExport}
                  className="inline-flex items-center gap-1 rounded-md bg-violet-600 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-violet-500 transition"
                >
                  <Download className="h-3 w-3" />
                  現在のボードを .canvas 保存
                </button>
              </div>
            </div>

            <p className="text-[11px] text-slate-400">
              カード・グループ枠・接続線・色を JSON Canvas 1.0 形式で相互変換できます。Obsidian の Canvas とそのまま往復できます。
            </p>

            <textarea
              value={canvasInput}
              onChange={(e) => setCanvasInput(e.target.value)}
              rows={5}
              placeholder={`{\n  "nodes": [{ "id": "n1", "type": "text", "x": 0, "y": 0, "width": 280, "height": 140, "text": "# シーン1" }],\n  "edges": []\n}`}
              className="w-full rounded-xl border border-slate-800 bg-slate-900/90 p-3 font-mono text-[11px] leading-relaxed text-slate-200 outline-none focus:border-violet-500"
            />

            {canvasError && (
              <div className="text-[11px] text-rose-400">{canvasError}</div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-3 text-slate-300">
                <label className="inline-flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="radio"
                    name="canvas-import-mode"
                    checked={canvasImportMode === 'append'}
                    onChange={() => setCanvasImportMode('append')}
                  />
                  <span>現在のボードに追加</span>
                </label>
                <label className="inline-flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="radio"
                    name="canvas-import-mode"
                    checked={canvasImportMode === 'replace'}
                    onChange={() => setCanvasImportMode('replace')}
                  />
                  <span>現在のボードを置換</span>
                </label>
              </div>

              <button
                type="button"
                onClick={handleJsonCanvasImport}
                className="inline-flex items-center gap-1.5 rounded-lg bg-violet-600 px-4 py-2 text-xs font-semibold text-white hover:bg-violet-500 transition"
              >
                <Upload className="h-3.5 w-3.5" />
                JSON Canvasをボードへ読み込む
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
