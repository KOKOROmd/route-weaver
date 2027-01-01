import { Toaster } from './components/common/Toaster';
import { downloadTextFile } from './utils/exporters';
import React, { useRef, useState } from 'react';
import { ReactFlowProvider } from '@xyflow/react';
import { LeftSidebar } from './components/sidebar/LeftSidebar';
import { TopToolbar } from './components/toolbar/TopToolbar';
import { FlowCanvas } from './components/canvas/FlowCanvas';
import { RightInspector } from './components/inspector/RightInspector';
import { CustomFieldsModal } from './components/modals/CustomFieldsModal';
import { DefaultsSettingsModal } from './components/modals/DefaultsSettingsModal';
import { RouteOverviewModal } from './components/modals/RouteOverviewModal';
import { ExportModal } from './components/modals/ExportModal';
import { PlaytestModal } from './components/modals/PlaytestModal';
import { useFlowStore } from './store/useFlowStore';
import { UI_THEMES } from './utils/colors';

export const App: React.FC = () => {
  const canvasWrapperRef = useRef<HTMLDivElement | null>(null);
  const [showCustomFields, setShowCustomFields] = useState(false);
  const [showDefaultsSettings, setShowDefaultsSettings] = useState(false);
  const [showOverview, setShowOverview] = useState(false);
  const { showLeft, showRight } = useFlowStore(s => s.ui);
  const setUi = useFlowStore(s => s.setUi);
  const [showExport, setShowExport] = useState(false);
  const [showPlaytest, setShowPlaytest] = useState(false);

  const failedProject = useFlowStore(s => s.saveFailed ? s.getActiveProject() : null);
  const uiTheme = useFlowStore((s) => s.uiTheme);
  const palette = UI_THEMES[uiTheme];

  return (
    <ReactFlowProvider>
      <div
        data-ui-theme={uiTheme}
        style={{ backgroundColor: palette.canvasBgHex }}
        className={`flex h-screen w-screen flex-col overflow-hidden ${
          palette.isLight ? 'text-slate-800' : 'text-slate-100'
        }`}
      >
        {failedProject && (
          <div role="alert" className="sticky top-0 z-40 flex shrink-0 items-center justify-center gap-3 bg-red-800 p-2 text-xs text-white shadow-lg">
            <span className="break-all">保存に失敗しました。書き出せるのは現在のプロジェクト「{failedProject.name}」だけです。他は切り替えて1つずつ書き出してください。</span>
            <button type="button" className="shrink-0 rounded border px-2 py-1" onClick={() => downloadTextFile(
              `${failedProject.name.replace(/[\\/:*?"<>|]/g, '_').trim() || 'flowchart'}.json`,
              JSON.stringify(failedProject, null, 2), 'application/json;charset=utf-8'
            )}>JSONを書き出す</button>
          </div>
        )}
        <div className="flex min-h-0 flex-1">
          {/* 左：プロジェクト切替・複数ルート＆話数ツリー・逆引き流入リンク */}
          {showLeft && <LeftSidebar onOpenOverview={() => setShowOverview(true)} />}

          {/* 中央：ツールバー＋フローチャートキャンバス */}
          <div className="flex min-w-0 flex-1 flex-col h-full">
            <TopToolbar
              onToggleLeft={() => setUi({ showLeft: !showLeft })}
              onToggleRight={() => setUi({ showRight: !showRight })}
              onOpenCustomFields={() => setShowCustomFields(true)}
              onOpenDefaultsSettings={() => setShowDefaultsSettings(true)}
              onOpenExport={() => setShowExport(true)}
              onOpenPlaytest={() => setShowPlaytest(true)}
            />
            <FlowCanvas exporting={showExport} canvasWrapperRef={canvasWrapperRef} />
          </div>

          {/* 右：選択ノードの場所・時間・接続管理・カスタム項目インスペクタ */}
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
          <DefaultsSettingsModal onClose={() => setShowDefaultsSettings(false)} />
        )}
        {showOverview && (
          <RouteOverviewModal onClose={() => setShowOverview(false)} />
        )}
        {showExport && (
          <ExportModal
            canvasWrapperRef={canvasWrapperRef}
            onClose={() => setShowExport(false)}
          />
        )}
        {showPlaytest && (
          <PlaytestModal onClose={() => setShowPlaytest(false)} />
        )}
      </div>
    </ReactFlowProvider>
  );
};

export default App;
