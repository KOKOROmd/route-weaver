import type { Node, Edge } from '@xyflow/react';
import type {
  AccentColor,
  CustomFieldDefinition,
  ExternalModuleRef,
} from './shared';

export type {
  AccentColor,
  CustomFieldDefinition,
  CustomFieldType,
  ExternalModuleRef,
  SuiteExportEnvelope,
  UiThemeMode,
} from './shared';

export type FlowNodeKind =
  | 'start'      // フローやルートの起点
  | 'scene'      // 通常シーン・イベント・タスク
  | 'branch'     // 選択肢・分岐ポイント
  | 'condition'  // 条件判定・TRPGダイス/技能判定・フラグチェック
  | 'portal'     // 別ルート・別話数（別ボード）への遷移・接続
  | 'ending'     // エンディング・結末・ゴール
  | 'note'       // アイデアメモ・注釈・伏線メモ
  | 'lane';      // 時間軸（ターン・季節・章）やルート別のグループ枠／スイムレーン

/**
 * プロジェクト横断で管理する登場キャラクター・組織・場所・重要アイテム等のマスターデータ種別
 * （BondWeaver の EntityProfile と互換）
 */
export type FlowEntityKind =
  | 'character'    // 登場人物・キャラクター
  | 'organization' // 組織・陣営・勢力
  | 'place'        // 場所・拠点・マップ
  | 'concept'      // 重要アイテム・事件・用語・伏線
  | 'note';        // 設定メモ

export interface FlowEntityProfile {
  id: string;
  kind: FlowEntityKind;
  name: string;
  ruby: string;              // ふりがな / 英語名 / 通称
  avatarDataUrl?: string;    // アップロード画像（縮小済みDataURL）
  avatarEmoji?: string;      // 任意の絵文字アイコン
  role: string;              // 役割 / 立場 / 区分
  affiliation: string;       // 所属 / 陣営 / エリア
  tagline: string;           // 一言特徴・キャッチコピー
  bio: string;               // 詳細設定・メモ
  tags: string[];            // 検索・分類用タグ
  color: AccentColor;
  customValues?: Record<string, string | number | boolean>;
  externalRefs?: ExternalModuleRef[];
  updatedAt: string;
}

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
export type EdgeCurveStyle = 'smoothstep' | 'bezier' | 'straight';

export interface AppDefaults {
  edgeLabelPosition: EdgeLabelPosition;
  edgeLabelStyle: EdgeLabelStyle;
  edgeLineStyle: EdgeLineStyle;
  edgeArrowType: EdgeArrowType;
  edgeCurveStyle: EdgeCurveStyle;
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
  // 登場キャラ・場所・アイテム等の共通名簿リンク
  entityIds?: string[];
  // 外部モジュール（エコマップ・年表など）参照リンク
  externalRefs?: ExternalModuleRef[];
  // 最小表示（コンパクト折りたたみ）フラグ
  minimized?: boolean;
  branchCollapsed?: boolean;
  spoilerMasked?: boolean;
  // 別ボード（別ルート・別話数）へのジャンプリンク
  linkedBoardId?: string;
  linkedNodeId?: string;
  // カスタム項目値 (fieldId -> value)
  customValues: Record<string, string | number | boolean>;
  // レーン／グループ枠専用サイズ・向き・リンク・折りたたみ設定
  laneWidth?: number;
  laneHeight?: number;
  laneSubtitle?: string;
  laneLinkedNodeIds?: string[]; // この枠にリンクされたノードID一覧
  laneAutoFit?: boolean;        // リンクノードに合わせて位置・サイズを自動追従するか（未指定時はtrue扱い）
  laneCollapsed?: boolean;      // レーン折りたたみ（集約エッジ表示）
  // 検索ハイライト・差分比較・経路方向・点検等のUI一時フラグ（保存時は無視可）
  isHighlighted?: boolean;
  diffStatus?: 'added' | 'changed' | 'unchanged';
  pathDirection?: 'up' | 'down' | 'both';
  inspectIssues?: string[];
}

export type AppFlowNode = Node<FlowNodeData>;

export interface FlowEdgeRenderMeta {
  searchMatched?: boolean;
  diffStatus?: 'added' | 'changed' | 'removed' | 'unchanged';
  aggregatedCount?: number;
  pathDirection?: 'up' | 'down' | 'both';
}

export interface FlowEdgeData extends Record<string, unknown> {
  conditionText?: string;
  color?: AccentColor;
  customColor?: string;
  dashed?: boolean;
  lineStyle?: EdgeLineStyle;
  arrowType?: EdgeArrowType;
  curveStyle?: EdgeCurveStyle;
  labelPosition?: EdgeLabelPosition;
  labelOffsetX?: number;
  labelOffsetY?: number;
  labelStyle?: EdgeLabelStyle;
  dimmed?: boolean;
  __renderMeta?: FlowEdgeRenderMeta;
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
  schemaVersion?: 1;
  moduleType?: 'flowchart';
  id: string;
  name: string;
  subtitle: string;
  preset: ProjectDomainPreset;
  timeAxisLabel: string;     // 例: "時間 / ターン", "季節・時刻", "経過時間・ラウンド", "話数・シーン番号"
  phaseAxisLabel: string;    // 例: "季節 / フェーズ", "章 / クール", "時間帯"
  locationAxisLabel: string; // 例: "場所 / エリア", "舞台・マップ"
  customFields: CustomFieldDefinition[];
  entities?: FlowEntityProfile[];
  boards: FlowBoard[];
  activeBoardId: string;
  updatedAt: string;
}
