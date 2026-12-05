const VARIANTS = {
  primary:
    'bg-[#EA580C] hover:bg-[#C2410C] text-white shadow-sm shadow-orange-600/20 border border-transparent',
  secondary:
    'bg-[var(--pos-surface)] hover:border-[#EA580C] text-[var(--pos-text)] border border-[var(--pos-border)]',
  dark:
    'bg-[#0F172A] dark:bg-[#EA580C] hover:opacity-90 text-white border border-transparent',
  danger:
    'bg-[#DC2626] hover:bg-red-700 text-white border border-transparent',
  success:
    'bg-[#16A34A] hover:bg-emerald-700 text-white border border-transparent',
  ghost:
    'bg-transparent hover:bg-[var(--pos-surface)] text-[var(--pos-text)] border border-transparent',
};

const SIZES = {
  sm: 'h-9 px-3 text-xs',
  md: 'h-11 px-4 text-sm',
  lg: 'h-12 px-5 text-base',
};

export default function Button({
  variant = 'primary',
  size = 'md',
  type = 'button',
  className = '',
  children,
  ...props
}) {
  return (
    <button
      type={type}
      className={`inline-flex items-center justify-center gap-2 rounded-xl font-semibold transition duration-150 active:scale-[0.98] disabled:opacity-55 disabled:cursor-not-allowed cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#EA580C] ${
        VARIANTS[variant] || VARIANTS.primary
      } ${SIZES[size] || SIZES.md} ${className}`}
      {...props}
    >
      {children}
    </button>
  );
}
