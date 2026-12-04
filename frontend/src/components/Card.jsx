export default function Card({
  title,
  subtitle,
  action,
  className = '',
  bodyClassName = 'p-4 sm:p-5',
  children,
}) {
  return (
    <section
      className={`rounded-2xl border border-[var(--pos-border)] bg-[var(--pos-card)] shadow-sm overflow-hidden ${className}`}
    >
      {(title || action) && (
        <div className="px-4 sm:px-5 py-3.5 border-b border-[var(--pos-border)] flex flex-wrap items-center justify-between gap-2">
          <div className="min-w-0">
            {title && (
              <h2 className="text-sm sm:text-base font-bold text-[var(--pos-text)] truncate">
                {title}
              </h2>
            )}
            {subtitle && (
              <p className="text-xs text-[var(--pos-muted)] mt-0.5">{subtitle}</p>
            )}
          </div>
          {action && <div className="flex items-center gap-2 shrink-0">{action}</div>}
        </div>
      )}
      <div className={bodyClassName}>{children}</div>
    </section>
  );
}
