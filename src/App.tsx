import React, { useRef, useState } from 'react';
import { ReactFlowProvider } from '@xyflow/react';
import { LeftSidebar } from './components/sidebar/LeftSidebar';
import { TopToolbar } from './components/toolbar/TopToolbar';
import { FlowCanvas } from './components/canvas/FlowCanvas';
import { RightInspector } from './components/inspector/RightInspector';
import { CustomFieldsModal } from './components/modals/CustomFieldsModal';
import { RouteOverviewModal } from './components/modals/RouteOverviewModal';
import { ExportModal } from './components/modals/ExportModal';
import { useFlowStore } from './store/useFlowStore';
import { UI_THEMES } from './utils/colors';

export const App: React.FC = () => {
  const canvasWrapperRef = useRef<HTMLDivElement | null>(null);
  const [showCustomFields, setShowCustomFields] = useState(false);
  const [showOverview, setShowOverview] = useState(false);
  const [showLeft, setShowLeft] = useState(true);
  const [showRight, setShowRight] = useState(true);
  const [showExport, setShowExport] = useState(false);

  const uiTheme = useFlowStore((s) => s.uiTheme);
  const palette = UI_THEMES[uiTheme];

  return (
    <ReactFlowProvider>
      <div
        data-ui-theme={uiTheme}
        style={{ backgroundColor: palette.canvasBgHex }}
        className={`flex h-screen w-screen overflow-hidden ${
          palette.isLight ? 'text-slate-800' : 'text-slate-100'
        }`}
      >
        {/* 左：プロジェクト切替・複数ルート＆話数ツリー・逆引き流入リンク */}
        {showLeft && <LeftSidebar onOpenOverview={() => setShowOverview(true)} />}

        {/* 中央：ツールバー＋フローチャートキャンバス */}
        <div className="flex min-w-0 flex-1 flex-col h-full">
          <TopToolbar
            onToggleLeft={() => setShowLeft((visible) => !visible)}
            onToggleRight={() => setShowRight((visible) => !visible)}
            onOpenCustomFields={() => setShowCustomFields(true)}
            onOpenExport={() => setShowExport(true)}
          />
          <FlowCanvas canvasWrapperRef={canvasWrapperRef} />
        </div>

        {/* 右：選択ノードの場所・時間・接続管理・カスタム項目インスペクタ */}
        {showRight && <RightInspector onOpenCustomFields={() => setShowCustomFields(true)} />}

        {/* モーダル群 */}
        {showCustomFields && (
          <CustomFieldsModal onClose={() => setShowCustomFields(false)} />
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
      </div>
    </ReactFlowProvider>
  );
};

export default App;
