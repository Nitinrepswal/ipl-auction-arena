import { AlertTriangle, Inbox, RefreshCw } from 'lucide-react';

export function CardGridSkeleton({ count = 6 }) {
  return (
    <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4" aria-busy="true">
      {Array.from({ length: count }).map((_, idx) => (
        <div
          key={idx}
          className="h-56 animate-pulse rounded-2xl border border-slate-800 bg-arena-card/70 p-5"
        >
          <div className="flex items-center gap-3">
            <div className="h-12 w-12 rounded-xl bg-slate-800" />
            <div className="flex-1 space-y-2">
              <div className="h-4 w-2/3 rounded bg-slate-800" />
              <div className="h-3 w-1/2 rounded bg-slate-800" />
            </div>
          </div>
          <div className="mt-6 space-y-2.5">
            <div className="h-3 w-full rounded bg-slate-800" />
            <div className="h-3 w-4/5 rounded bg-slate-800" />
          </div>
        </div>
      ))}
    </div>
  );
}

export function ErrorState({ title = 'Unable to load data', message, onRetry }) {
  return (
    <div
      role="alert"
      className="mx-auto max-w-lg rounded-2xl border border-rose-500/30 bg-rose-950/20 p-6 text-center"
    >
      <AlertTriangle className="mx-auto h-9 w-9 text-rose-400" />
      <h3 className="mt-3 font-display text-lg font-bold text-white">{title}</h3>
      <p className="mt-1.5 text-sm text-slate-300">{message || 'Please check that the API server is running.'}</p>
      {onRetry && (
        <button
          type="button"
          onClick={onRetry}
          className="mt-4 inline-flex items-center gap-2 rounded-lg bg-rose-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-rose-500"
        >
          <RefreshCw className="h-4 w-4" />
          Retry
        </button>
      )}
    </div>
  );
}

export function EmptyState({ title = 'No records found', message, action }) {
  return (
    <div className="rounded-2xl border border-slate-800 bg-arena-card/60 p-10 text-center">
      <Inbox className="mx-auto h-10 w-10 text-slate-500" />
      <h3 className="mt-3 font-display text-lg font-bold text-white">{title}</h3>
      <p className="mt-1.5 text-sm text-slate-400">{message}</p>
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}
