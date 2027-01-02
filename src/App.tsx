import { Toaster } from './components/common/Toaster';
import { createExportJsonString, downloadTextFile } from './utils/exporters';
import React, { useEffect, useRef, useState } from 'react';
import { ReactFlowProvider } from '@xyflow/react';
import { AlertTriangle, Download, X } from 'lucide-react';
import { LeftSidebar } from './components/sidebar/LeftSidebar';
import { TopToolbar } from './components/toolbar/TopToolbar';
import { FlowCanvas } from './components/canvas/FlowCanvas';
import { RightInspector } from './components/inspector/RightInspector';
import { CustomFieldsModal } from './components/modals/CustomFieldsModal';
import { DefaultsSettingsModal } from './components/modals/DefaultsSettingsModal';
import { RouteOverviewModal } from './components/modals/RouteOverviewModal';
import { FlowMatrixModal } from './components/modals/FlowMatrixModal';
import { ExportModal } from './components/modals/ExportModal';
import { ImportQuickModal } from './components/modals/ImportQuickModal';
import { PlaytestModal } from './components/modals/PlaytestModal';
import { useFlowStore } from './store/useFlowStore';
import { UI_THEMES } from './utils/colors';

export const App: React.FC = () => {
  const canvasWrapperRef = useRef<HTMLDivElement | null>(null);
  const [showCustomFields, setShowCustomFields] = useState(false);
  const [showDefaultsSettings, setShowDefaultsSettings] = useState(false);
  const [showOverview, setShowOverview] = useState(false);
  const [showMatrix, setShowMatrix] = useState(false);
  const [showExport, setShowExport] = useState(false);
  const [showQuickImport, setShowQuickImport] = useState(false);
  const [showPlaytest, setShowPlaytest] = useState(false);

  const { showLeft, showRight, sketchStyle } = useFlowStore((s) => s.ui);
  const setUi = useFlowStore((s) => s.setUi);
  const dismissSaveError = useFlowStore((s) => s.dismissSaveError);
  const failedProject = useFlowStore((s) =>
    s.saveFailed ? s.getActiveProject() : null
  );
  const uiTheme = useFlowStore((s) => s.uiTheme);
  const palette = UI_THEMES[uiTheme];

  // Esc キーで開いているモーダルを統一して閉じる
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (showQuickImport) {
        e.preventDefault();
        setShowQuickImport(false);
      } else if (showExport) {
        e.preventDefault();
        setShowExport(false);
      } else if (showMatrix) {
        e.preventDefault();
        setShowMatrix(false);
      } else if (showOverview) {
        e.preventDefault();
        setShowOverview(false);
      } else if (showPlaytest) {
        e.preventDefault();
        setShowPlaytest(false);
      } else if (showDefaultsSettings) {
        e.preventDefault();
        setShowDefaultsSettings(false);
      } else if (showCustomFields) {
        e.preventDefault();
        setShowCustomFields(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    showQuickImport,
    showExport,
    showMatrix,
    showOverview,
    showPlaytest,
    showDefaultsSettings,
    showCustomFields,
  ]);

  return (
    <ReactFlowProvider>
      <div
        data-ui-theme={uiTheme}
        data-sketch-style={sketchStyle ? 'true' : 'false'}
        style={{ backgroundColor: palette.canvasBgHex }}
        className={`flex h-screen w-screen flex-col overflow-hidden ${
          palette.isLight ? 'text-slate-800' : 'text-slate-100'
        }`}
      >
        {failedProject && (
          <div
            role="alert"
            className="sticky top-0 z-40 flex shrink-0 flex-wrap items-center justify-between gap-3 border-b border-rose-500/50 bg-rose-600 px-3 py-1.5 text-xs font-semibold text-white shadow-lg"
          >
            <div className="flex items-center gap-2">
              <AlertTriangle className="h-4 w-4 shrink-0" />
              <span className="break-all">
                保存に失敗しました（ブラウザの保存容量上限に達した可能性があります）。現在のプロジェクト「{failedProject.name}」をJSONで書き出してください。
              </span>
            </div>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                className="inline-flex shrink-0 items-center gap-1 rounded-md bg-white px-2.5 py-1 text-[11px] font-bold text-rose-700 hover:bg-rose-50 transition"
                onClick={() =>
                  downloadTextFile(
                    `${
                      failedProject.name.replace(/[\\/:*?"<>|]/g, '_').trim() ||
                      'flowchart'
                    }.flowchart.json`,
                    createExportJsonString(failedProject),
                    'application/json;charset=utf-8'
                  )
                }
              >
                <Download className="h-3 w-3" />
                JSONで書き出す
              </button>
              <button
                type="button"
                onClick={dismissSaveError}
                title="警告を閉じる"
                className="rounded p-1 text-white/80 hover:bg-rose-700 hover:text-white transition"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        )}
        <div className="flex min-h-0 flex-1">
          {/* 左：プロジェクト切替・複数ルート＆話数・名簿・目次・点検 */}
          {showLeft && (
            <LeftSidebar
              onOpenOverview={() => setShowOverview(true)}
              onOpenMatrix={() => setShowMatrix(true)}
            />
          )}

          {/* 中央：ツールバー＋フローチャートキャンバス */}
          <div className="flex min-w-0 flex-1 flex-col h-full">
            <TopToolbar
              onToggleLeft={() => setUi({ showLeft: !showLeft })}
              onToggleRight={() => setUi({ showRight: !showRight })}
              onOpenCustomFields={() => setShowCustomFields(true)}
              onOpenDefaultsSettings={() => setShowDefaultsSettings(true)}
              onOpenExport={() => setShowExport(true)}
              onOpenQuickImport={() => setShowQuickImport(true)}
              onOpenPlaytest={() => setShowPlaytest(true)}
            />
            <FlowCanvas
              exporting={showExport}
              canvasWrapperRef={canvasWrapperRef}
            />
          </div>

          {/* 右：選択ノード・名簿・接続管理・カスタム項目インスペクタ */}
          {showRight && (
            <RightInspector
              onOpenCustomFields={() => setShowCustomFields(true)}
              onOpenDefaultsSettings={() => setShowDefaultsSettings(true)}
            />
          )}
        </div>

        <Toaster />
        {/* モーダル群 */}
        {showCustomFields && (
          <CustomFieldsModal onClose={() => setShowCustomFields(false)} />
        )}
        {showDefaultsSettings && (
          <DefaultsSettingsModal
            onClose={() => setShowDefaultsSettings(false)}
          />
        )}
        {showOverview && (
          <RouteOverviewModal onClose={() => setShowOverview(false)} />
        )}
        {showMatrix && (
          <FlowMatrixModal onClose={() => setShowMatrix(false)} />
        )}
        {showExport && (
          <ExportModal
            canvasWrapperRef={canvasWrapperRef}
            onClose={() => setShowExport(false)}
          />
        )}
        {showQuickImport && (
          <ImportQuickModal onClose={() => setShowQuickImport(false)} />
        )}
        {showPlaytest && (
          <PlaytestModal onClose={() => setShowPlaytest(false)} />
        )}
      </div>
    </ReactFlowProvider>
  );
};

export default App;
