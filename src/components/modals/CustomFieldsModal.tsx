import React, { useState } from 'react';
import { X, Plus, Trash2, Eye, EyeOff, Sparkles } from 'lucide-react';
import { useFlowStore } from '../../store/useFlowStore';
import type { CustomFieldType, ProjectDomainPreset } from '../../types/flowchart';
import { CUSTOM_FIELD_PRESETS } from '../../data/presets';

interface CustomFieldsModalProps {
  onClose: () => void;
}

export const CustomFieldsModal: React.FC<CustomFieldsModalProps> = ({ onClose }) => {
  const project = useFlowStore((s) =>
    s.projects.find((p) => p.id === s.activeProjectId) ?? s.projects[0]
  );
  const updateProjectMeta = useFlowStore((s) => s.updateProjectMeta);
  const addCustomField = useFlowStore((s) => s.addCustomField);
  const updateCustomField = useFlowStore((s) => s.updateCustomField);
  const removeCustomField = useFlowStore((s) => s.removeCustomField);
  const applyPresetCustomFields = useFlowStore((s) => s.applyPresetCustomFields);

  const [newName, setNewName] = useState('');
  const [newType, setNewType] = useState<CustomFieldType>('text');
  const [newOptions, setNewOptions] = useState('');
  const [newShowOnCard, setNewShowOnCard] = useState(true);

  return (
    <div
      data-modal-open="true"
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="theme-surface flex max-h-[88vh] w-full max-w-2xl flex-col rounded-2xl border border-slate-700 bg-slate-900 shadow-2xl"
      >
        <div className="flex items-center justify-between border-b border-slate-800 px-5 py-3.5">
          <div>
            <h2 className="text-base font-bold text-slate-50">
              プロジェクト軸名称 ＆ カスタム項目の設定
            </h2>
            <p className="text-xs text-slate-400">
              ゲーム制作・TRPG・話数構成など用途に合わせて、場所・時間ラベルや独自項目を自在に調整できます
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
          {/* プロジェクト名・場所・時間軸の名称カスタマイズ */}
          <div className="rounded-xl border border-slate-800 bg-slate-950/70 p-4 space-y-3">
            <div className="font-bold text-slate-200">
              プロジェクト名と「場所・時間」エリアの表示ラベル
            </div>
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <label className="block text-[11px] text-slate-400 mb-1">
                  プロジェクト名
                </label>
                <input
                  type="text"
                  value={project.name}
                  onChange={(e) => updateProjectMeta({ name: e.target.value })}
                  className="w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs font-semibold text-slate-50 outline-none focus:border-indigo-500"
                />
              </div>
              <div>
                <label className="block text-[11px] text-emerald-300 mb-1">
                  場所エリアの名称
                </label>
                <input
                  type="text"
                  value={project.locationAxisLabel}
                  onChange={(e) =>
                    updateProjectMeta({ locationAxisLabel: e.target.value })
                  }
                  placeholder="例: 場所 / エリア / 探索マップ"
                  className="w-full rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs text-slate-50 outline-none focus:border-emerald-500"
                />
              </div>
              <div>
                <label className="block text-[11px] text-amber-300 mb-1">
                  時間・ターンエリアの名称
                </label>
                <input
                  type="text"
                  value={project.timeAxisLabel}
                  onChange={(e) =>
                    updateProjectMeta({ timeAxisLabel: e.target.value })
                  }
                  placeholder="例: 時間 / ターン / 経過ラウンド"
                  className="w-full rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs text-slate-50 outline-none focus:border-amber-500"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-[11px] text-sky-300 mb-1">
                  季節・話数・フェーズエリアの名称
                </label>
                <input
                  type="text"
                  value={project.phaseAxisLabel}
                  onChange={(e) =>
                    updateProjectMeta({ phaseAxisLabel: e.target.value })
                  }
                  placeholder="例: 季節 / 話数 / シーン区分"
                  className="w-full rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs text-slate-50 outline-none focus:border-sky-500"
                />
              </div>
            </div>
          </div>

          {/* 用途別プリセット一括追加 */}
          <div className="space-y-2">
            <div className="flex items-center gap-1.5 font-bold text-slate-200">
              <Sparkles className="h-3.5 w-3.5 text-indigo-400" />
              <span>用途別プリセット項目をワンクリック追加</span>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {(Object.keys(CUSTOM_FIELD_PRESETS) as ProjectDomainPreset[]).map(
                (key) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => applyPresetCustomFields(key)}
                    className="rounded-lg border border-slate-700 bg-slate-800 px-3 py-1.5 text-xs font-medium text-slate-200 hover:border-indigo-500 hover:bg-indigo-950/50 transition"
                  >
                    ＋ {CUSTOM_FIELD_PRESETS[key].label}
                  </button>
                )
              )}
            </div>
          </div>

          {/* 現在のカスタム項目一覧 */}
          <div className="space-y-2">
            <div className="font-bold text-slate-200">
              登録中のカスタム項目 ({project.customFields.length}件)
            </div>
            {project.customFields.length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-800 py-6 text-center text-slate-500">
                まだカスタム項目がありません。下から自由に追加できます。
              </div>
            ) : (
              <div className="space-y-2">
                {project.customFields.map((cf) => (
                  <div
                    key={cf.id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-800 bg-slate-950/80 px-3 py-2"
                  >
                    <div className="flex items-center gap-2 flex-1 min-w-[180px]">
                      <input
                        type="text"
                        value={cf.name}
                        onChange={(e) =>
                          updateCustomField(cf.id, { name: e.target.value })
                        }
                        className="rounded border border-slate-700 bg-slate-900 px-2 py-1 text-xs font-semibold text-slate-50 outline-none focus:border-indigo-500"
                      />
                      <span className="rounded bg-slate-800 px-2 py-0.5 text-[10.5px] text-slate-400">
                        {cf.type === 'text'
                          ? 'テキスト'
                          : cf.type === 'number'
                          ? '数値'
                          : cf.type === 'boolean'
                          ? 'ON/OFFフラグ'
                          : '選択肢'}
                      </span>
                    </div>

                    {cf.type === 'select' && (
                      <input
                        type="text"
                        key={cf.id}
                        defaultValue={(cf.options ?? []).join(', ')}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' && !e.nativeEvent.isComposing) e.currentTarget.blur();
                        }}
                        onBlur={(e) =>
                          updateCustomField(cf.id, {
                            options: e.target.value
                              .split(/[、,]/)
                              .map((s) => s.trim())
                              .filter(Boolean),
                          })
                        }
                        placeholder="選択肢 (カンマ区切り)"
                        className="w-52 rounded border border-slate-700 bg-slate-900 px-2 py-1 text-[11px] text-slate-200 outline-none focus:border-indigo-500"
                      />
                    )}

                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() =>
                          updateCustomField(cf.id, {
                            showOnCard: !cf.showOnCard,
                          })
                        }
                        className={`inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] transition ${
                          cf.showOnCard
                            ? 'bg-indigo-950/80 text-indigo-300 border border-indigo-500/40'
                            : 'bg-slate-800 text-slate-400'
                        }`}
                      >
                        {cf.showOnCard ? (
                          <>
                            <Eye className="h-3 w-3" />
                            カード表示ON
                          </>
                        ) : (
                          <>
                            <EyeOff className="h-3 w-3" />
                            非表示
                          </>
                        )}
                      </button>

                      <button
                        type="button"
                        onClick={() => removeCustomField(cf.id)}
                        className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-950/70 hover:text-rose-300 transition"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* 新規カスタム項目追加フォーム */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!newName.trim()) return;
              addCustomField({
                name: newName.trim(),
                type: newType,
                options:
                  newType === 'select'
                    ? newOptions
                        .split(/[、,]/)
                        .map((s) => s.trim())
                        .filter(Boolean)
                    : undefined,
                showOnCard: newShowOnCard,
              });
              setNewName('');
              setNewOptions('');
            }}
            className="rounded-xl border border-indigo-500/30 bg-indigo-950/15 p-3.5 space-y-3"
          >
            <div className="font-bold text-indigo-300">＋ 新しいカスタム項目を追加</div>
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
              <input
                type="text"
                required
                placeholder="項目名 (例: 好感度, SAN値, 伏線)"
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                className="rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-xs text-slate-50 outline-none focus:border-indigo-500"
              />
              <select
                value={newType}
                onChange={(e) => setNewType(e.target.value as CustomFieldType)}
                className="rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-xs text-slate-100 outline-none focus:border-indigo-500"
              >
                <option value="text">テキスト（自由記述）</option>
                <option value="number">数値（ターン・好感度等）</option>
                <option value="boolean">フラグ（ON / OFF）</option>
                <option value="select">セレクト（選択肢リスト）</option>
              </select>

              <label className="flex items-center gap-2 text-xs text-slate-200 cursor-pointer">
                <input
                  type="checkbox"
                  checked={newShowOnCard}
                  onChange={(e) => setNewShowOnCard(e.target.checked)}
                  className="rounded border-slate-600 bg-slate-900"
                />
                <span>ノードカード上に表示</span>
              </label>
            </div>

            {newType === 'select' && (
              <input
                type="text"
                placeholder="選択肢をカンマ区切りで入力 (例: 未回収, 設置済, 回収完了)"
                value={newOptions}
                onChange={(e) => setNewOptions(e.target.value)}
                className="w-full rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-xs text-slate-50 outline-none focus:border-indigo-500"
              />
            )}

            <div className="flex justify-end">
              <button
                type="submit"
                className="inline-flex items-center gap-1 rounded-lg bg-indigo-600 px-4 py-1.5 text-xs font-semibold text-white hover:bg-indigo-500 transition"
              >
                <Plus className="h-3.5 w-3.5" />
                項目を追加
              </button>
            </div>
          </form>
        </div>

        <div className="flex justify-end border-t border-slate-800 px-5 py-3">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg bg-slate-800 px-4 py-1.5 text-xs font-semibold text-slate-50 hover:bg-slate-700 transition"
          >
            完了
          </button>
        </div>
      </div>
    </div>
  );
};
