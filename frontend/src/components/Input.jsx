const FIELD_CLASS =
  'w-full h-11 px-3.5 rounded-xl border border-[var(--pos-border)] bg-[var(--pos-surface)] text-sm sm:text-base text-[var(--pos-text)] placeholder:text-[var(--pos-muted)] focus:outline-none focus:ring-2 focus:ring-[#EA580C] focus:border-[#EA580C] focus:bg-[var(--pos-card)] transition duration-150 disabled:opacity-60';

export default function Input({
  label,
  id,
  error,
  hint,
  className = '',
  ...props
}) {
  return (
    <div className={className}>
      {label && (
        <label
          htmlFor={id}
          className="block text-xs font-semibold text-[var(--pos-muted)] mb-1.5"
        >
          {label}
          {props.required && <span className="text-[#DC2626] ml-0.5">*</span>}
        </label>
      )}
      <input id={id} className={FIELD_CLASS} {...props} />
      {hint && !error && (
        <p className="text-[11px] text-[var(--pos-muted)] mt-1">{hint}</p>
      )}
      {error && (
        <p className="text-xs font-semibold text-[#DC2626] dark:text-red-400 mt-1">
          {error}
        </p>
      )}
    </div>
  );
}

export function Select({ label, id, error, className = '', children, ...props }) {
  return (
    <div className={className}>
      {label && (
        <label
          htmlFor={id}
          className="block text-xs font-semibold text-[var(--pos-muted)] mb-1.5"
        >
          {label}
          {props.required && <span className="text-[#DC2626] ml-0.5">*</span>}
        </label>
      )}
      <select id={id} className={FIELD_CLASS} {...props}>
        {children}
      </select>
      {error && (
        <p className="text-xs font-semibold text-[#DC2626] dark:text-red-400 mt-1">
          {error}
        </p>
      )}
    </div>
  );
}
