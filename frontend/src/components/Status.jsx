import { AlertCircle, CheckCircle2 } from 'lucide-react';
import Button from './Button.jsx';

export function ErrorBanner({ message, onRetry }) {
  if (!message) return null;
  return (
    <div
      role="alert"
      className="rounded-2xl bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-800 px-4 py-3 text-sm font-semibold text-[#DC2626] dark:text-red-300 flex flex-wrap items-center justify-between gap-3"
    >
      <div className="flex items-center gap-2 min-w-0">
        <AlertCircle className="w-4 h-4 shrink-0" />
        <span className="break-words">{message}</span>
      </div>
      {onRetry && (
        <Button variant="danger" size="sm" onClick={onRetry}>
          Retry
        </Button>
      )}
    </div>
  );
}

export function SuccessBanner({ message, onDismiss }) {
  if (!message) return null;
  return (
    <div
      role="status"
      className="rounded-2xl bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 px-4 py-3 text-sm font-semibold text-[#16A34A] dark:text-emerald-300 flex items-center justify-between gap-3"
    >
      <div className="flex items-center gap-2">
        <CheckCircle2 className="w-4 h-4 shrink-0" />
        <span>{message}</span>
      </div>
      {onDismiss && (
        <button
          type="button"
          onClick={onDismiss}
          className="text-xs underline cursor-pointer"
        >
          Dismiss
        </button>
      )}
    </div>
  );
}

export function LoadingSkeleton({ rows = 4 }) {
  return (
    <div className="space-y-4 animate-pulse">
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {Array.from({ length: 4 }).map((_, i) => (
          <div
            key={i}
            className="h-24 rounded-2xl bg-[var(--pos-card)] border border-[var(--pos-border)] p-4"
          >
            <div className="h-3 w-24 rounded bg-slate-200 dark:bg-slate-700 mb-3" />
            <div className="h-6 w-32 rounded bg-orange-100 dark:bg-orange-950/60" />
          </div>
        ))}
      </div>
      <div className="rounded-2xl bg-[var(--pos-card)] border border-[var(--pos-border)] p-4 space-y-3">
        {Array.from({ length: rows }).map((_, i) => (
          <div key={i} className="h-10 rounded-xl bg-slate-100 dark:bg-slate-800" />
        ))}
      </div>
    </div>
  );
}

export function Badge({ tone = 'neutral', children }) {
  const styles = {
    success:
      'bg-emerald-100 text-[#16A34A] border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800',
    warning:
      'bg-amber-100 text-[#D97706] border-amber-200 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-800',
    danger:
      'bg-red-100 text-[#DC2626] border-red-200 dark:bg-red-950/60 dark:text-red-300 dark:border-red-800',
    orange:
      'bg-orange-100 text-[#EA580C] border-orange-200 dark:bg-orange-950/60 dark:text-orange-300 dark:border-orange-800',
    info:
      'bg-blue-100 text-blue-700 border-blue-200 dark:bg-blue-950/60 dark:text-blue-300 dark:border-blue-800',
    neutral:
      'bg-[var(--pos-surface)] text-[var(--pos-muted)] border-[var(--pos-border)]',
  };

  return (
    <span
      className={`inline-flex items-center text-xs font-bold px-2.5 py-0.5 rounded-full border whitespace-nowrap ${
        styles[tone] || styles.neutral
      }`}
    >
      {children}
    </span>
  );
}
