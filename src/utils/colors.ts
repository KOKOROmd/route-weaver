import type { AccentColor, FlowNodeKind, UiThemeMode } from '../types/flowchart';

export interface ColorTheme {
  label: string;
  // Dark mode classes
  bg: string;
  border: string;
  headerBg: string;
  badgeBg: string;
  badgeText: string;
  // Light / Normal mode classes
  lightBg: string;
  lightBorder: string;
  lightHeaderBg: string;
  lightBadgeBg: string;
  lightBadgeText: string;
  // Common colors
  hex: string;
  laneBg: string;
  laneBorder: string;
  lightLaneBg: string;
  lightLaneBorder: string;
}

export const ACCENT_COLORS: Record<AccentColor, ColorTheme> = {
  slate: {
    label: 'スレート',
    bg: 'bg-slate-900/95',
    border: 'border-slate-600/70',
    headerBg: 'bg-slate-800/90',
    badgeBg: 'bg-slate-700/70',
    badgeText: 'text-slate-200',
    lightBg: 'bg-slate-200',
    lightBorder: 'border-slate-500',
    lightHeaderBg: 'bg-slate-300',
    lightBadgeBg: 'bg-slate-50',
    lightBadgeText: 'text-slate-900',
    hex: '#64748b',
    laneBg: 'rgba(100, 116, 139, 0.08)',
    laneBorder: 'rgba(100, 116, 139, 0.35)',
    lightLaneBg: 'rgba(100, 116, 139, 0.07)',
    lightLaneBorder: 'rgba(100, 116, 139, 0.42)',
  },
  indigo: {
    label: 'インディゴ',
    bg: 'bg-slate-900/95',
    border: 'border-indigo-500/60',
    headerBg: 'bg-indigo-950/85',
    badgeBg: 'bg-indigo-500/20',
    badgeText: 'text-indigo-200',
    lightBg: 'bg-indigo-100',
    lightBorder: 'border-indigo-400',
    lightHeaderBg: 'bg-indigo-200',
    lightBadgeBg: 'bg-indigo-50',
    lightBadgeText: 'text-indigo-900',
    hex: '#6366f1',
    laneBg: 'rgba(99, 102, 241, 0.08)',
    laneBorder: 'rgba(99, 102, 241, 0.38)',
    lightLaneBg: 'rgba(99, 102, 241, 0.06)',
    lightLaneBorder: 'rgba(99, 102, 241, 0.42)',
  },
  sky: {
    label: 'スカイ',
    bg: 'bg-slate-900/95',
    border: 'border-sky-500/60',
    headerBg: 'bg-sky-950/85',
    badgeBg: 'bg-sky-500/20',
    badgeText: 'text-sky-200',
    lightBg: 'bg-sky-100',
    lightBorder: 'border-sky-400',
    lightHeaderBg: 'bg-sky-200',
    lightBadgeBg: 'bg-sky-50',
    lightBadgeText: 'text-sky-900',
    hex: '#0ea5e9',
    laneBg: 'rgba(14, 165, 233, 0.08)',
    laneBorder: 'rgba(14, 165, 233, 0.38)',
    lightLaneBg: 'rgba(14, 165, 233, 0.06)',
    lightLaneBorder: 'rgba(14, 165, 233, 0.42)',
  },
  emerald: {
    label: 'エメラルド',
    bg: 'bg-slate-900/95',
    border: 'border-emerald-500/60',
    headerBg: 'bg-emerald-950/85',
    badgeBg: 'bg-emerald-500/20',
    badgeText: 'text-emerald-200',
    lightBg: 'bg-emerald-100',
    lightBorder: 'border-emerald-400',
    lightHeaderBg: 'bg-emerald-200',
    lightBadgeBg: 'bg-emerald-50',
    lightBadgeText: 'text-emerald-900',
    hex: '#10b981',
    laneBg: 'rgba(16, 185, 129, 0.08)',
    laneBorder: 'rgba(16, 185, 129, 0.38)',
    lightLaneBg: 'rgba(16, 185, 129, 0.06)',
    lightLaneBorder: 'rgba(16, 185, 129, 0.42)',
  },
  amber: {
    label: 'アンバー',
    bg: 'bg-slate-900/95',
    border: 'border-amber-500/60',
    headerBg: 'bg-amber-950/85',
    badgeBg: 'bg-amber-500/20',
    badgeText: 'text-amber-200',
    lightBg: 'bg-amber-100',
    lightBorder: 'border-amber-400',
    lightHeaderBg: 'bg-amber-200',
    lightBadgeBg: 'bg-amber-50',
    lightBadgeText: 'text-amber-900',
    hex: '#f59e0b',
    laneBg: 'rgba(245, 158, 11, 0.08)',
    laneBorder: 'rgba(245, 158, 11, 0.38)',
    lightLaneBg: 'rgba(245, 158, 11, 0.07)',
    lightLaneBorder: 'rgba(245, 158, 11, 0.45)',
  },
  rose: {
    label: 'ローズ',
    bg: 'bg-slate-900/95',
    border: 'border-rose-500/60',
    headerBg: 'bg-rose-950/85',
    badgeBg: 'bg-rose-500/20',
    badgeText: 'text-rose-200',
    lightBg: 'bg-rose-100',
    lightBorder: 'border-rose-400',
    lightHeaderBg: 'bg-rose-200',
    lightBadgeBg: 'bg-rose-50',
    lightBadgeText: 'text-rose-900',
    hex: '#f43f5e',
    laneBg: 'rgba(244, 63, 94, 0.08)',
    laneBorder: 'rgba(244, 63, 94, 0.38)',
    lightLaneBg: 'rgba(244, 63, 94, 0.06)',
    lightLaneBorder: 'rgba(244, 63, 94, 0.42)',
  },
  violet: {
    label: 'バイオレット',
    bg: 'bg-slate-900/95',
    border: 'border-violet-500/60',
    headerBg: 'bg-violet-950/85',
    badgeBg: 'bg-violet-500/20',
    badgeText: 'text-violet-200',
    lightBg: 'bg-violet-200',
    lightBorder: 'border-violet-500',
    lightHeaderBg: 'bg-violet-300/70',
    lightBadgeBg: 'bg-violet-50',
    lightBadgeText: 'text-violet-900',
    hex: '#8b5cf6',
    laneBg: 'rgba(139, 92, 246, 0.08)',
    laneBorder: 'rgba(139, 92, 246, 0.38)',
    lightLaneBg: 'rgba(139, 92, 246, 0.06)',
    lightLaneBorder: 'rgba(139, 92, 246, 0.42)',
  },
  teal: {
    label: 'ティール',
    bg: 'bg-slate-900/95',
    border: 'border-teal-500/60',
    headerBg: 'bg-teal-950/85',
    badgeBg: 'bg-teal-500/20',
    badgeText: 'text-teal-200',
    lightBg: 'bg-teal-200',
    lightBorder: 'border-teal-500',
    lightHeaderBg: 'bg-teal-300',
    lightBadgeBg: 'bg-teal-50',
    lightBadgeText: 'text-teal-900',
    hex: '#14b8a6',
    laneBg: 'rgba(20, 184, 166, 0.08)',
    laneBorder: 'rgba(20, 184, 166, 0.38)',
    lightLaneBg: 'rgba(20, 184, 166, 0.06)',
    lightLaneBorder: 'rgba(20, 184, 166, 0.42)',
  },
};

export interface CanvasThemePalette {
  label: string;
  isLight: boolean;
  canvasBgHex: string;
  canvasBgClass: string;
  gridDotHex: string;
  defaultEdgeHex: string;
  selectedEdgeHex: string;
  edgeLabelBgHex: string;
  edgeLabelBorderHex: string;
  edgeLabelTextHex: string;
  minimapMask: string;
}

export const UI_THEMES: Record<UiThemeMode, CanvasThemePalette> = {
  light: {
    label: '通常（ライト）',
    isLight: true,
    canvasBgHex: '#f1f5f9',
    canvasBgClass: 'bg-slate-100',
    gridDotHex: '#94a3b8',
    defaultEdgeHex: '#64748b',
    selectedEdgeHex: '#4f46e5',
    edgeLabelBgHex: '#ffffff',
    edgeLabelBorderHex: '#cbd5e1',
    edgeLabelTextHex: '#1e293b',
    minimapMask: 'rgba(226, 232, 240, 0.65)',
  },
  paper: {
    label: 'ペーパー（生成り）',
    isLight: true,
    canvasBgHex: '#f5f2e8',
    canvasBgClass: 'bg-[#f5f2e8]',
    gridDotHex: '#b8b09c',
    defaultEdgeHex: '#57534e',
    selectedEdgeHex: '#4f46e5',
    edgeLabelBgHex: '#fffdf7',
    edgeLabelBorderHex: '#d6d0c0',
    edgeLabelTextHex: '#292524',
    minimapMask: 'rgba(231, 226, 212, 0.65)',
  },
  dark: {
    label: 'ダーク',
    isLight: false,
    canvasBgHex: '#020617',
    canvasBgClass: 'bg-slate-950',
    gridDotHex: '#334155',
    defaultEdgeHex: '#64748b',
    selectedEdgeHex: '#a5b4fc',
    edgeLabelBgHex: '#0f172a',
    edgeLabelBorderHex: '#334155',
    edgeLabelTextHex: '#f1f5f9',
    minimapMask: 'rgba(2, 6, 23, 0.72)',
  },
};

export const NODE_KIND_META: Record<
  FlowNodeKind,
  { label: string; defaultColor: AccentColor; description: string }
> = {
  start: {
    label: '開始 / スタート',
    defaultColor: 'emerald',
    description: 'フローやルートの起点',
  },
  scene: {
    label: 'シーン / イベント',
    defaultColor: 'indigo',
    description: '物語の場面・イベント・行動ステップ',
  },
  branch: {
    label: '選択肢 / 分岐',
    defaultColor: 'amber',
    description: 'プレイヤーの選択や行動によるルート分岐',
  },
  condition: {
    label: '条件 / 判定',
    defaultColor: 'teal',
    description: 'フラグ条件、好感度チェック、TRPGダイス判定など',
  },
  portal: {
    label: 'ルート遷移 / 別ボード接続',
    defaultColor: 'violet',
    description: '別ルートや次の話数のフローチャートへジャンプ接続',
  },
  ending: {
    label: 'エンディング / 結末',
    defaultColor: 'rose',
    description: '各ルートの結末、クリア到達点、話の締め',
  },
  note: {
    label: 'メモ / アイデア',
    defaultColor: 'slate',
    description: '設定メモ、伏線、GM用覚書、自由アイデア',
  },
  lane: {
    label: '時間軸・ルート枠（レーン）',
    defaultColor: 'sky',
    description: 'ターン・季節・章・ルート別にノードを囲んで整理する背景枠',
  },
};
