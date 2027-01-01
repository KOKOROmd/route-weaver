import type { Node, Edge } from '@xyflow/react';

export type FlowNodeKind =
  | 'start'      // フローやルートの起点
  | 'scene'      // 通常シーン・イベント・タスク
  | 'branch'     // 選択肢・分岐ポイント
  | 'condition'  // 条件判定・TRPGダイス/技能判定・フラグチェック
  | 'portal'     // 別ルート・別話数（別ボード）への遷移・接続
  | 'ending'     // エンディング・結末・ゴール
  | 'note'       // アイデアメモ・注釈・伏線メモ
  | 'lane';      // 時間軸（ターン・季節・章）やルート別のグループ枠／スイムレーン

export type CustomFieldType = 'text' | 'number' | 'boolean' | 'select';

export type UiThemeMode = 'light' | 'paper' | 'dark';

export interface CustomFieldDefinition {
  id: string;
  name: string;
  type: CustomFieldType;
  options?: string[];        // type === 'select' の選択肢
  showOnCard: boolean;       // ノードカード表面にバッジ表示するか
  placeholder?: string;
}

export type AccentColor =
  | 'slate'
  | 'indigo'
  | 'sky'
  | 'emerald'
  | 'amber'
  | 'rose'
  | 'violet'
  | 'teal';

export type NodeShape = 'rounded' | 'rect' | 'stadium' | 'subroutine' | 'hexagon';
export type NodeBorderStyle = 'solid' | 'dashed' | 'thick';

export interface NodeCustomColors {
  fill?: string;       // 背景色 HEX (Mermaid style: fill)
  headerBg?: string;   // ヘッダー背景色 HEX (省略時は fill から自動算出)
  stroke?: string;     // 枠線色 HEX (Mermaid style: stroke)
  textColor?: string;  // 文字色 HEX (Mermaid style: color)
}

export type EdgeLabelPosition = 'center' | 'source' | 'target' | 'auto';
export type EdgeLabelStyle = 'card' | 'mermaid';
export type EdgeLineStyle = 'solid' | 'dashed' | 'thick';
export type EdgeArrowType = 'arrow' | 'both' | 'none';

export interface AppDefaults {
  edgeLabelPosition: EdgeLabelPosition;
  edgeLabelStyle: EdgeLabelStyle;
  edgeLineStyle: EdgeLineStyle;
  edgeArrowType: EdgeArrowType;
  edgeAnimated: boolean;
  nodeShape: NodeShape;
  nodeBorderStyle: NodeBorderStyle;
  nodeMinimized: boolean;
}

export interface FlowNodeData extends Record<string, unknown> {
  kind: FlowNodeKind;
  title: string;
  summary: string;
  // 場所・時間（ターン数、季節、時刻、話数など汎用）専用エリア
  location: string;
  saveNumber?: string;
  saveTiming?: string;
  loadNumber?: string;
  loadTiming?: string;
  timeLabel: string;         // 例: "Turn 1", "春・1日目 朝", "第1話 冒頭", "14:00"
  seasonOrPhase: string;     // 例: "春", "探索フェーズ", "第1章", "昼" など補助時間軸
  routeTag: string;          // 例: "共通", "聖女ルート", "勇者ルート" などノード単位のルートタグ
  color: AccentColor;
  customColors?: NodeCustomColors;
  borderStyle?: NodeBorderStyle;
  shape?: NodeShape;
  // 最小表示（コンパクト折りたたみ）フラグ
  minimized?: boolean;
  branchCollapsed?: boolean;
  spoilerMasked?: boolean;
  // 別ボード（別ルート・別話数）へのジャンプリンク
  linkedBoardId?: string;
  linkedNodeId?: string;
  // カスタム項目値 (fieldId -> value)
  customValues: Record<string, string | number | boolean>;
  // レーン／グループ枠専用サイズ・向き・リンク設定
  laneWidth?: number;
  laneHeight?: number;
  laneSubtitle?: string;
  laneLinkedNodeIds?: string[]; // この枠にリンクされたノードID一覧
  laneAutoFit?: boolean;        // リンクノードに合わせて位置・サイズを自動追従するか（未指定時はtrue扱い）
  // 検索ハイライト等のUI一時フラグ（保存時は無視可）
  isHighlighted?: boolean;
}

export type AppFlowNode = Node<FlowNodeData>;

export interface FlowEdgeData extends Record<string, unknown> {
  conditionText?: string;
  color?: AccentColor;
  customColor?: string;
  dashed?: boolean;
  lineStyle?: EdgeLineStyle;
  arrowType?: EdgeArrowType;
  labelPosition?: EdgeLabelPosition;
  labelOffsetX?: number;
  labelOffsetY?: number;
  labelStyle?: EdgeLabelStyle;
}

export type AppFlowEdge = Edge<FlowEdgeData>;

export interface FlowBoard {
  id: string;
  name: string;              // 例: "共通ルート（序盤）", "聖女ルート", "勇者ルート", "第1話：旅立ち"
  category: string;          // 例: "共通ルート", "個別ルート", "話数別", "TRPG探索", "アイデア"
  episodeOrScope: string;    // 例: "第1話〜第2話", "Turn 1-5", "聖女個別 全編"
  defaultLocation: string;   // ボード全体の主な舞台メモ
  defaultTimeRange: string;  // ボード全体の時間・季節範囲メモ
  color: AccentColor;
  description: string;
  nodes: AppFlowNode[];
  edges: AppFlowEdge[];
  updatedAt: string;
}

export type ProjectDomainPreset = 'game' | 'trpg' | 'episode' | 'idea';

export interface FlowProject {
  id: string;
  name: string;
  subtitle: string;
  preset: ProjectDomainPreset;
  timeAxisLabel: string;     // 例: "時間 / ターン", "季節・時刻", "経過時間・ラウンド", "話数・シーン番号"
  phaseAxisLabel: string;    // 例: "季節 / フェーズ", "章 / クール", "時間帯"
  locationAxisLabel: string; // 例: "場所 / エリア", "舞台・マップ"
  customFields: CustomFieldDefinition[];
  boards: FlowBoard[];
  activeBoardId: string;
  updatedAt: string;
}
