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
} from 'lucide-react';
import { useFlowStore } from '../../store/useFlowStore';
import { UI_THEMES } from '../../utils/colors';
import {
  createExportJsonString,
  downloadTextFile,
  exportBoardAsImage,
  getImageLayout,
  generateProjectMarkdown,
} from '../../utils/exporters';
import {
  generateBoardD2,
  generateBoardDot,
  generateEdgesCsv,
  generateNodesCsv,
} from '../../utils/formats';
import { exportBoardToJsonCanvas } from '../../utils/jsonCanvas';

interface ExportModalProps {
  canvasWrapperRef: React.RefObject<HTMLDivElement | null>;
  onClose: () => void;
}

type TextExportFormat =
  | 'markdown'
  | 'dot'
  | 'd2'
  | 'canvas'
  | 'csv_nodes'
  | 'csv_edges';

const FORMAT_TABS: {
  id: TextExportFormat;
  label: string;
  ext: string;
  mime: string;
}[] = [
  { id: 'markdown', label: 'Markdown / Mermaid', ext: '.md', mime: 'text/markdown;charset=utf-8' },
  { id: 'dot', label: 'Graphviz (DOT)', ext: '.dot', mime: 'text/vnd.graphviz;charset=utf-8' },
  { id: 'd2', label: 'D2', ext: '.d2', mime: 'text/plain;charset=utf-8' },
  { id: 'canvas', label: 'Obsidian (.canvas)', ext: '.canvas', mime: 'application/json;charset=utf-8' },
  { id: 'csv_nodes', label: 'CSV (シーン台帳)', ext: '_nodes.csv', mime: 'text/csv;charset=utf-8' },
  { id: 'csv_edges', label: 'CSV (分岐表)', ext: '_edges.csv', mime: 'text/csv;charset=utf-8' },
];

export const ExportModal: React.FC<ExportModalProps> = ({
  canvasWrapperRef,
  onClose,
}) => {
  const uiTheme = useFlowStore((s) => s.uiTheme);
  const defaults = useFlowStore((s) => s.defaults);
  const palette = UI_THEMES[uiTheme];
  const isLight = palette.isLight;

  const project = useFlowStore(
    (s) => s.projects.find((p) => p.id === s.activeProjectId) ?? s.projects[0]
  );
  const board = useMemo(
    () =>
      project.boards.find((b) => b.id === project.activeBoardId) ??
      project.boards[0],
    [project]
  );

  const [textFormat, setTextFormat] = useState<TextExportFormat>('markdown');
  const [mdScope, setMdScope] = useState<'active' | 'all'>('all');
  const [spoilerSafe, setSpoilerSafe] = useState(true);
  const [includeMermaid, setIncludeMermaid] = useState(true);
  const [includeRoster, setIncludeRoster] = useState(true);
  const [includeLegend, setIncludeLegend] = useState(true);
  const [embedProjectInImage, setEmbedProjectInImage] = useState(true);
  const [copied, setCopied] = useState(false);

  const spoilerAppliedBoard = useMemo(() => applySpoilers(board), [board]);
  const imageNodes = spoilerAppliedBoard.nodes;
  const imageEdges = spoilerAppliedBoard.edges;
  const shrunk = useMemo(
    () => imageNodes.length > 0 && getImageLayout(imageNodes).shrunk,
    [imageNodes]
  );

  const [exportingImg, setExportingImg] = useState<'png' | 'svg' | null>(null);
  const [imgError, setImgError] = useState<string | null>(null);

  const textPreview = useMemo(() => {
    switch (textFormat) {
      case 'markdown':
        return generateProjectMarkdown(
          project,
          mdScope,
          includeMermaid,
          spoilerSafe,
          includeRoster
        );
      case 'dot':
        return generateBoardDot(project, board, spoilerSafe);
      case 'd2':
        return generateBoardD2(project, board, spoilerSafe);
      case 'canvas':
        return JSON.stringify(
          exportBoardToJsonCanvas(project, board, spoilerSafe),
          null,
          2
        );
      case 'csv_nodes':
        return generateNodesCsv(project, board, spoilerSafe);
      case 'csv_edges':
        return generateEdgesCsv(project, board, spoilerSafe);
    }
  }, [
    textFormat,
    project,
    board,
    mdScope,
    includeMermaid,
    spoilerSafe,
    includeRoster,
  ]);

  const activeFormatMeta =
    FORMAT_TABS.find((t) => t.id === textFormat) ?? FORMAT_TABS[0];

  const safeFilename = (text: string) =>
    text.replace(/[\\/:*?"<>|]/g, '_').trim() || 'flowchart';

  const handleCopyText = async () => {
    await navigator.clipboard.writeText(textPreview);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleImageExport = async (format: 'png' | 'svg') => {
    if (!canvasWrapperRef.current) return;
    setImgError(null);
    setExportingImg(format);
    try {
      await new Promise<void>((resolve) =>
        requestAnimationFrame(() => requestAnimationFrame(() => resolve()))
      );
      await exportBoardAsImage(
        canvasWrapperRef.current,
        imageNodes,
        `${safeFilename(project.name)}_${safeFilename(board.name)}`,
        format,
        palette.canvasBgHex,
        {
          edges: imageEdges,
          defaults,
          includeLegend,
          isLight,
          embedProject: embedProjectInImage ? project : undefined,
        }
      );
    } catch (e) {
      setImgError(
        e instanceof Error ? e.message : '画像の書き出しに失敗しました。'
      );
    } finally {
      setExportingImg(null);
    }
  };

  const handleJsonExport = () => {
    downloadTextFile(
      `${safeFilename(project.name)}.flowchart.json`,
      createExportJsonString(project),
      'application/json;charset=utf-8'
    );
  };

  return (
    <div
      data-modal-open="true"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="theme-surface flex max-h-[90vh] w-full max-w-4xl flex-col rounded-2xl border border-slate-700 bg-slate-900 text-slate-100 shadow-2xl"
      >
        <div className="flex items-center justify-between border-b border-slate-800 px-5 py-3.5">
          <div>
            <h2 className="text-base font-bold text-slate-50">
              書き出し・共有（画像 / Markdown / DOT / D2 / Obsidian Canvas / CSV / JSON）
            </h2>
            <p className="text-xs text-slate-400">
              再編集データ埋め込み＆凡例合成対応の画像（PNG/SVG）や、統合互換JSON・各種外部ツール向けフォーマットで出力できます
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
          {/* 1. 画像（PNG / SVG）＆ 統合互換 JSON */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="rounded-xl border border-slate-800 bg-slate-950/80 p-4 space-y-2.5">
              <div className="flex items-center gap-2 font-bold text-emerald-300">
                <ImageIcon className="h-4 w-4" />
                <span>現在のボードを画像で保存</span>
              </div>
              <p className="text-[11px] text-slate-400">
                現在開いている「{board.name}」のフロー全体を自動余白計算して出力します。
              </p>
              <div className="flex flex-col gap-1.5 text-slate-300">
                <label className="inline-flex items-center gap-1.5 cursor-pointer text-[11px]">
                  <input
                    type="checkbox"
                    checked={includeLegend}
                    onChange={(e) => setIncludeLegend(e.target.checked)}
                  />
                  <span>使用中のノード種別・線種の凡例を画像に含める</span>
                </label>
                <label className="inline-flex items-center gap-1.5 cursor-pointer text-[11px]">
                  <input
                    type="checkbox"
                    checked={embedProjectInImage}
                    onChange={(e) => setEmbedProjectInImage(e.target.checked)}
                  />
                  <span>編集データを画像に埋め込む（ドロップで再編集可能）</span>
                </label>
              </div>
              {shrunk && (
                <p className="text-[11px] text-amber-300">
                  全体を収めるため文字が小さくなります（拡大閲覧にはSVGがおすすめです）
                </p>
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
                  {exportingImg === 'png' ? '生成中...' : 'PNG保存'}
                </button>
                <button
                  type="button"
                  disabled={exportingImg !== null}
                  onClick={() => handleImageExport('svg')}
                  className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-lg border border-emerald-500/40 bg-emerald-950/40 px-3 py-2 text-xs font-semibold text-emerald-200 hover:bg-emerald-900/50 disabled:opacity-50 transition"
                >
                  <Download className="h-3.5 w-3.5" />
                  {exportingImg === 'svg' ? '生成中...' : 'SVG保存'}
                </button>
              </div>
            </div>

            <div className="rounded-xl border border-slate-800 bg-slate-950/80 p-4 space-y-2.5">
              <div className="flex items-center gap-2 font-bold text-sky-300">
                <FileJson className="h-4 w-4" />
                <span>プロジェクトJSON保存（統合互換スキーマ）</span>
              </div>
              <p className="text-[11px] text-slate-400">
                全ルート・場所・時間・カスタム項目・登場名簿を `schemaVersion` 付きエンベロープJSONで保存。別端末や統合ツールへ引き継げます。
              </p>
              <div className="pt-1">
                <button
                  type="button"
                  onClick={handleJsonExport}
                  className="w-full inline-flex items-center justify-center gap-1.5 rounded-lg bg-sky-600 px-3 py-2 text-xs font-semibold text-white hover:bg-sky-500 transition"
                >
                  <Download className="h-3.5 w-3.5" />
                  JSONファイルをダウンロード (.flowchart.json)
                </button>
              </div>
            </div>
          </div>

          {/* 2. 各種テキスト・外部フォーマット書き出し */}
          <div className="rounded-xl border border-slate-800 bg-slate-950/80 p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 font-bold text-indigo-300">
                <FileText className="h-4 w-4" />
                <span>外部ツール・仕様書形式書き出し</span>
              </div>

              <div className="flex flex-wrap items-center gap-3">
                {textFormat === 'markdown' && (
                  <>
                    <select
                      value={mdScope}
                      onChange={(e) => setMdScope(e.target.value as 'active' | 'all')}
                      className="rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1 text-[11px] text-slate-200 outline-none focus:border-indigo-500"
                    >
                      <option value="all">全ルート一括</option>
                      <option value="active">現在のボードのみ ({board.name})</option>
                    </select>

                    <label className="inline-flex items-center gap-1.5 text-slate-300 cursor-pointer text-[11px]">
                      <input
                        type="checkbox"
                        checked={includeMermaid}
                        onChange={(e) => setIncludeMermaid(e.target.checked)}
                      />
                      <span>Mermaid図</span>
                    </label>

                    {(project.entities?.length ?? 0) > 0 && (
                      <label className="inline-flex items-center gap-1.5 text-slate-300 cursor-pointer text-[11px]">
                        <input
                          type="checkbox"
                          checked={includeRoster}
                          onChange={(e) => setIncludeRoster(e.target.checked)}
                        />
                        <span>登場名簿</span>
                      </label>
                    )}
                  </>
                )}

                <label className="inline-flex items-center gap-1.5 text-slate-300 cursor-pointer text-[11px]">
                  <input
                    type="checkbox"
                    checked={spoilerSafe}
                    onChange={(e) => setSpoilerSafe(e.target.checked)}
                  />
                  <span>ネタバレ保護（非表示除外・伏せ字反映）</span>
                </label>
              </div>
            </div>

            {/* フォーマット切替タブ */}
            <div className="flex flex-wrap gap-1">
              {FORMAT_TABS.map((ft) => (
                <button
                  key={ft.id}
                  type="button"
                  onClick={() => setTextFormat(ft.id)}
                  className={`rounded-lg px-2.5 py-1 text-[11px] font-semibold transition ${
                    textFormat === ft.id
                      ? 'bg-indigo-600 text-white'
                      : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                  }`}
                >
                  {ft.label}
                </button>
              ))}
            </div>

            <textarea
              readOnly
              value={textPreview}
              rows={12}
              className="w-full rounded-xl border border-slate-800 bg-slate-900/90 p-3 font-mono text-[11px] leading-relaxed text-slate-200 outline-none"
            />

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={handleCopyText}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800 px-3.5 py-1.5 text-xs font-semibold text-slate-100 hover:bg-slate-700 transition"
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
                      textFormat === 'markdown' && mdScope === 'all'
                        ? '_全ルート'
                        : `_${safeFilename(board.name)}`
                    }${activeFormatMeta.ext}`,
                    textPreview,
                    activeFormatMeta.mime
                  )
                }
                className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-4 py-1.5 text-xs font-semibold text-white hover:bg-indigo-500 transition"
              >
                <Download className="h-3.5 w-3.5" />
                {activeFormatMeta.ext} 保存
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
