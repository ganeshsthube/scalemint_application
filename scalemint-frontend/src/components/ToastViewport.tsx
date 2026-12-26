import { useSyncExternalStore } from 'react';
import { dismissToast, getToasts, subscribeToasts } from '../lib/mutationFeedback';

export function ToastViewport() {
  const toasts = useSyncExternalStore(subscribeToasts, getToasts, getToasts);

  return (
    <div aria-label="Notifications" className="pointer-events-none fixed right-4 top-20 z-[100] flex w-[min(24rem,calc(100vw-2rem))] flex-col gap-2">
      {toasts.map((toast) => (
        <div key={toast.id} role={toast.kind === 'error' ? 'alert' : 'status'} aria-live={toast.kind === 'error' ? 'assertive' : 'polite'}
          className={`pointer-events-auto flex items-start gap-3 rounded-xl border px-4 py-3 shadow-lg ${toast.kind === 'success' ? 'border-emerald-200 bg-white text-slate-800' : 'border-rose-200 bg-white text-slate-800'}`}>
          <span aria-hidden="true" className={`mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-full text-xs font-bold text-white ${toast.kind === 'success' ? 'bg-emerald-600' : 'bg-rose-600'}`}>{toast.kind === 'success' ? '✓' : '!'}</span>
          <p className="min-w-0 flex-1 text-sm leading-5">{toast.message}</p>
          <button type="button" onClick={() => dismissToast(toast.id)} aria-label="Dismiss notification" className="-mr-1 -mt-1 rounded-md px-2 py-1 text-lg leading-none text-slate-400 hover:bg-slate-100 hover:text-slate-700">×</button>
        </div>
      ))}
    </div>
  );
}
