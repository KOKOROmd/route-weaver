import type { AccentColor, AppFlowNode, FlowNodeKind, FlowProject } from '../../types/flowchart';
import { useFlowStore } from '../../store/useFlowStore';
import { ACCENT_COLORS, NODE_KIND_META } from '../../utils/colors';

type Props = {
  nodes: AppFlowNode[];
  project: FlowProject;
  panelClass: string;
  inputClass: string;
  headerBorderClass: string;
};

const mixed = '（複数の値）';

function common<T>(values: T[]) {
  return values.every(value => value === values[0]) ? values[0] : undefined;
}

export function BulkInspector({ nodes, project, panelClass, inputClass, headerBorderClass }: Props) {
  const setSpoiler = useFlowStore(s => s.setSpoiler);
  const update = useFlowStore(s => s.updateNodeData);
  const duplicate = useFlowStore(s => s.duplicateNode);
  const remove = useFlowStore(s => s.deleteNode);
  const cards = nodes.filter(n => n.data.kind !== 'lane');
  const masked = cards.some(n => n.data.spoilerMasked);
  const ids = nodes.map(n => n.id);
  const cardIds = cards.map(n => n.id);
  const color = common(nodes.map(n => n.data.color));
  const kind = common(cards.map(n => n.data.kind));
  const minimized = common(cards.map(n => Boolean(n.data.minimized)));
  const control = `mt-1 w-full rounded-lg border px-2.5 py-1.5 text-xs outline-none ${inputClass}`;

  function spoilerField(key: 'spoilerMasked' | 'branchCollapsed', label: string) {
    const value = common(cards.map(n => Boolean(n.data[key])));
    return (
      <label className="block">{label}
        <select className={control} value={String(value ?? '')}
          onChange={e => setSpoiler(cardIds, { [key]: e.target.value === 'true' })}>
          {value === undefined && <option value="" disabled>{mixed}</option>}
          <option value="true">ON</option>
          <option value="false">OFF</option>
        </select>
      </label>
    );
  }

  function textField(
    key: 'location' | 'timeLabel' | 'seasonOrPhase' | 'routeTag' | 'saveNumber' | 'saveTiming',
    label: string, targets: AppFlowNode[],
  ) {
    if (masked) return null;
    const value = common(targets.map(n => n.data[key] ?? ''));
    return (
      <label className="block">
        {label}
        <input className={control} value={value ?? ''} placeholder={value === undefined ? mixed : ''}
          onChange={e => update(targets.map(n => n.id), { [key]: e.target.value })} />
      </label>
    );
  }

  return (
    <aside className={`flex h-full w-80 shrink-0 flex-col border-l text-xs ${panelClass}`}>
      <div className={`border-b px-3.5 py-2.5 ${headerBorderClass}`}>
        <h2 className="font-bold">{nodes.length}件を選択中（カード {cards.length}・枠 {nodes.length - cards.length}）</h2>
        <div className="mt-2 flex gap-2">
          <button className="rounded-md bg-indigo-600 px-3 py-1 text-white" onClick={() => duplicate(ids)}>複製</button>
          <button className="rounded-md bg-rose-600 px-3 py-1 text-white" onClick={() => remove(ids)}>削除</button>
        </div>
      </div>
      <div className="space-y-3 overflow-y-auto p-3.5 text-[11px] font-medium">
        <div>色
          <div className="mt-1.5 flex gap-2">
            {(Object.keys(ACCENT_COLORS) as AccentColor[]).map(c => (
              <button key={c} title={ACCENT_COLORS[c].label} aria-pressed={color === c}
                className={`h-6 w-6 rounded-full ${color === c ? 'ring-2 ring-indigo-400 ring-offset-1' : ''}`}
                style={{ backgroundColor: ACCENT_COLORS[c].hex }} onClick={() => update(ids, { color: c })} />
            ))}
          </div>
        </div>
        {textField('location', project.locationAxisLabel, nodes)}
        {textField('timeLabel', project.timeAxisLabel, nodes)}
        {textField('seasonOrPhase', project.phaseAxisLabel, nodes)}
        {cards.length > 0 && (
          <>
            <h3 className={`border-t pt-3 text-xs font-bold ${headerBorderClass}`}>カードのみ（{cards.length}件）</h3>
            <label className="block">ノード種別
              <select className={control} value={kind ?? ''} onChange={e => {
                const next = e.target.value as FlowNodeKind;
                update(cardIds, { kind: next, color: NODE_KIND_META[next].defaultColor });
              }}>
                {!kind && <option value="" disabled>{mixed}</option>}
                {(Object.keys(NODE_KIND_META) as FlowNodeKind[]).filter(k => k !== 'lane').map(k =>
                  <option key={k} value={k}>{NODE_KIND_META[k].label}</option>)}
              </select>
            </label>
            {textField('routeTag', 'ルート区分', cards)}
            {textField('saveNumber', 'セーブ番号', cards)}
            {textField('saveTiming', 'セーブタイミング', cards)}
            <label className="block">表示
              <select className={control} value={String(minimized ?? '')}
                onChange={e => update(cardIds, { minimized: e.target.value === 'true' })}>
                {minimized === undefined && <option value="" disabled>{mixed}</option>}
                <option value="true">最小化</option>
                <option value="false">展開</option>
              </select>
            </label>
            {spoilerField('spoilerMasked', '伏せ字')}
            {spoilerField('branchCollapsed', '以降を非表示')}
            {!masked && project.customFields.map(field => {
              const bool = field.type === 'boolean';
              const value = common(cards.map(n => {
                const v = n.data.customValues?.[field.id];
                return bool ? Boolean(v) : v ?? '';
              }));
              const setValue = (v: string | number | boolean) =>
                update(cardIds, { customValues: { [field.id]: v } });
              return (
                <label className="block" key={field.id}>{field.name}
                  {bool || field.type === 'select' ? (
                    <select className={control} value={value === undefined ? '__mixed__' : String(value)}
                      onChange={e => setValue(bool ? e.target.value === 'true' : e.target.value)}>
                      {value === undefined && <option value="__mixed__" disabled>{mixed}</option>}
                      {bool ? (
                        <><option value="true">ON</option><option value="false">OFF</option></>
                      ) : (
                        <>
                          <option value="">（未選択）</option>
                          {field.options?.map(opt => <option key={opt} value={opt}>{opt}</option>)}
                        </>
                      )}
                    </select>
                  ) : (
                    <input className={control} type={field.type} value={String(value ?? '')}
                      placeholder={value === undefined ? mixed : field.placeholder}
                      onChange={e => setValue(field.type === 'number' && e.target.value !== ''
                        ? Number(e.target.value) : e.target.value)} />
                  )}
                </label>
              );
            })}
          </>
        )}
      </div>
    </aside>
  );
}
