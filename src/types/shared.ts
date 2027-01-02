/**
 * RouteWeaver（フローチャート）と BondWeaver（エコマップ）をはじめ、
 * 将来的な統合スイート・機能拡張でそのまま共有できる共通型定義。
 */

export type CustomFieldType = 'text' | 'number' | 'boolean' | 'select';

export type UiThemeMode = 'light' | 'paper' | 'dark';

export interface CustomFieldDefinition {
  id: string;
  name: string;
  type: CustomFieldType;
  options?: string[]; // type === 'select' の選択肢
  showOnCard: boolean; // ノードカード表面にバッジ表示するか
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

/**
 * フローチャート（RouteWeaver）・エコマップ（BondWeaver）・タイムライン・設定Wiki等と
 * 相互参照（クロスリンク）するための外部参照スキーマ。
 */
export interface ExternalModuleRef {
  id: string;
  module: 'flowchart' | 'ecomap' | 'timeline' | 'wiki';
  projectId?: string;
  boardId?: string;
  targetId?: string;
  label: string;
  note?: string;
}

/**
 * 統合ツール間でのデータ受け渡し・エクスポート用エンベロープ。
 */
export interface SuiteExportEnvelope<TProject> {
  schemaVersion: 1;
  tool: 'route-weaver-flowchart' | 'bond-weaver-ecomap';
  moduleType: 'flowchart' | 'ecomap';
  exportedAt: string;
  project: TProject;
}
