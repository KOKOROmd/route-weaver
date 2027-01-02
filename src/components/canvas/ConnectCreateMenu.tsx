import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import {
  Clapperboard,
  GitBranch,
  ShieldCheck,
  Flag,
  ExternalLink,
  StickyNote,
  Play,
  ArrowRight,
  ArrowLeft,
} from 'lucide-react';
import { useDismiss } from '../common/useDismiss';
import { useFlowStore } from '../../store/useFlowStore';
import { UI_THEMES } from '../../utils/colors';
import type { FlowNodeKind } from '../../types/flowchart';

export interface ConnectCreateState {
  clientX: number;
  clientY: number;
  flowPos: { x: number; y: number };
  fromNodeId: string;
  fromNodeTitle: string;
  reverseDirection: boolean;
}

const CREATE_OPTIONS: {
  kind: Exclude<FlowNodeKind, 'lane'>;
  label: string;
  shortcut: string;
  icon: React.ComponentType<{ className?: string }>;
  accentClass: string;
}[] = [
  { kind: 'scene', label: 'シーン', shortcut: '1', icon: Clapperboard, accentClass: 'text-indigo-400' },
  { kind: 'branch', label: '分岐（選択肢）', shortcut: '2', icon: GitBranch, accentClass: 'text-amber-400' },
  { kind: 'condition', label: '条件・判定', shortcut: '3', icon: ShieldCheck, accentClass: 'text-teal-400' },
  { kind: 'ending', label: '結末 / END', shortcut: '4', icon: Flag, accentClass: 'text-rose-400' },
  { kind: 'portal', label: '別ルート遷移', shortcut: '5', icon: ExternalLink, accentClass: 'text-violet-400' },
  { kind: 'note', label: 'メモ・注釈', shortcut: '6', icon: StickyNote, accentClass: 'text-slate-400' },
  { kind: 'start', label: '開始起点', shortcut: '7', icon: Play, accentClass: 'text-emerald-400' },
];

export const ConnectCreateMenu: React.FC<{
  target: ConnectCreateState;
  onClose: () => void;
}> = ({ target, onClose }) => {
  const ref = useRef<HTMLDivElement>(null);
  useDismiss(ref, onClose);
  const uiTheme = useFlowStore((s) => s.uiTheme);
  const isLight = UI_THEMES[uiTheme].isLight;
  const createConnectedNodeAt = useFlowStore((s) => s.createConnectedNodeAt);

  const [activeIndex, setActiveIndex] = useState(0);
  const [reverse, setReverse] = useState(target.reverseDirection);
  const [edgeLabel, setEdgeLabel] = useState('');

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const left = Math.max(8, Math.min(target.clientX, window.innerWidth - el.offsetWidth - 8));
    const top = Math.max(8, Math.min(target.clientY, window.innerHeight - el.offsetHeight - 8));
    el.style.left = `${left}px`;
    el.style.top = `${top}px`;
  }, [target]);

  const commitCreate = (kind: Exclude<FlowNodeKind, 'lane'>) => {
    createConnectedNodeAt({
      fromNodeId: target.fromNodeId,
      kind,
      position: target.flowPos,
      reverseDirection: reverse,
      edgeLabel: edgeLabel.trim(),
    });
    onClose();
  };

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.isComposing) return;
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        onClose();
        return;
      }
      if (e.target instanceof HTMLInputElement) {
        if (e.key === 'Enter') {
          e.preventDefault();
          e.stopPropagation();
          commitCreate(CREATE_OPTIONS[activeIndex].kind);
        } else if (e.key === 'ArrowDown') {
          e.preventDefault();
          setActiveIndex((prev) => (prev + 1) % CREATE_OPTIONS.length);
        } else if (e.key === 'ArrowUp') {
          e.preventDefault();
          setActiveIndex((prev) => (prev - 1 + CREATE_OPTIONS.length) % CREATE_OPTIONS.length);
        }
        return;
      }
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        setActiveIndex((prev) => (prev + 1) % CREATE_OPTIONS.length);
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        setActiveIndex((prev) => (prev - 1 + CREATE_OPTIONS.length) % CREATE_OPTIONS.length);
      } else if (e.key === 'Enter') {
        e.preventDefault();
        e.stopPropagation();
        commitCreate(CREATE_OPTIONS[activeIndex].kind);
      } else {
        const idx = CREATE_OPTIONS.findIndex((o) => o.shortcut === e.key);
        if (idx >= 0) {
          e.preventDefault();
          e.stopPropagation();
          commitCreate(CREATE_OPTIONS[idx].kind);
        }
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeIndex, reverse, edgeLabel]);

  return (
    <div
      ref={ref}
      data-modal-open="true"
      onContextMenu={(e) => e.preventDefault()}
      className={`fixed z-50 w-56 rounded-xl border p-2 text-xs shadow-2xl select-none ${
        isLight
          ? 'border-slate-300 bg-white/98 text-slate-800'
          : 'border-slate-700 bg-slate-900/98 text-slate-100'
      }`}
    >
      <div className="mb-1.5 flex items-center justify-between gap-1 px-1">
        <span className="truncate text-[10.5px] font-bold text-indigo-500">
          新規ノードを作成して接続
        </span>
        <button
          type="button"
          onClick={() => setReverse((v) => !v)}
          title="接続の向きを切り替え（順方向 / 逆方向）"
          className={`inline-flex shrink-0 items-center gap-0.5 rounded px-1.5 py-0.5 text-[10px] font-semibold transition ${
            isLight
              ? 'bg-slate-100 text-slate-700 hover:bg-indigo-100 hover:text-indigo-700'
              : 'bg-slate-800 text-slate-300 hover:bg-indigo-500/25 hover:text-indigo-200'
          }`}
        >
          {reverse ? (
            <>
              <ArrowLeft className="h-2.5 w-2.5" />
              <span>流入元</span>
            </>
          ) : (
            <>
              <ArrowRight className="h-2.5 w-2.5" />
              <span>派生先</span>
            </>
          )}
        </button>
      </div>

      <input
        type="text"
        autoFocus
        value={edgeLabel}
        onChange={(e) => setEdgeLabel(e.target.value)}
        placeholder="分岐ラベル (省略可・Enterで作成)"
        className={`mb-1.5 w-full rounded-lg border px-2 py-1 text-[11px] outline-none ${
          isLight
            ? 'border-slate-300 bg-slate-50 text-slate-900 focus:border-indigo-500'
            : 'border-slate-700 bg-slate-950 text-slate-100 focus:border-indigo-500'
        }`}
      />

      <div className="space-y-0.5">
        {CREATE_OPTIONS.map((opt, idx) => {
          const Icon = opt.icon;
          const active = idx === activeIndex;
          return (
            <button
              key={opt.kind}
              type="button"
              onMouseEnter={() => setActiveIndex(idx)}
              onClick={() => commitCreate(opt.kind)}
              className={`flex w-full items-center justify-between rounded-lg px-2 py-1.5 text-left font-medium transition ${
                active
                  ? isLight
                    ? 'bg-indigo-50 text-indigo-900'
                    : 'bg-indigo-600/30 text-white'
                  : isLight
                  ? 'hover:bg-slate-100 text-slate-700'
                  : 'hover:bg-slate-800 text-slate-200'
              }`}
            >
              <span className="flex items-center gap-2">
                <Icon className={`h-3.5 w-3.5 shrink-0 ${opt.accentClass}`} />
                <span>{opt.label}</span>
              </span>
              <kbd
                className={`rounded px-1.5 py-0.2 text-[10px] font-mono ${
                  isLight ? 'bg-slate-200/80 text-slate-600' : 'bg-slate-800 text-slate-400'
                }`}
              >
                {idx === 0 ? 'Enter' : opt.shortcut}
              </kbd>
            </button>
          );
        })}
      </div>
    </div>
  );
};
