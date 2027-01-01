import { useFlowStore } from '../../store/useFlowStore';

export function Toaster() {
  const toasts = useFlowStore(s => s.toasts);
  const dismiss = useFlowStore(s => s.dismissToast);
  return (
    <div role="status" className="fixed bottom-5 left-1/2 z-[60] grid -translate-x-1/2 gap-2 text-xs">
      {toasts.map(t => (
        <div key={t.id} className="theme-surface flex items-center justify-between gap-4 rounded-lg border border-slate-700 bg-slate-900 px-4 py-2 text-slate-100 shadow-lg">
          {t.message}
          <button aria-label="通知を閉じる" onClick={() => dismiss(t.id)}>✕</button>
        </div>
      ))}
    </div>
  );
}
