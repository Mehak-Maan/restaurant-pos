import { useEffect } from 'react';
import { X } from 'lucide-react';
import { formatPrice, isPricedVariant } from '../menuPricing.js';

export default function VariantPickerModal({ item, onSelect, onClose }) {
  useEffect(() => {
    if (!item) return;
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [item, onClose]);

  if (!item) return null;

  const pricedVariants = (item.variants || []).filter(isPricedVariant);

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/55 backdrop-blur-[2px] p-0 sm:p-4 animate-pos-fade"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="variant-picker-title"
    >
      <div
        className="w-full sm:max-w-md bg-[var(--pos-card)] rounded-t-2xl sm:rounded-2xl shadow-2xl border border-[var(--pos-border)] overflow-hidden animate-pos-sheet"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3 px-5 py-4 border-b border-[var(--pos-border)] bg-[var(--pos-surface)]">
          <div className="min-w-0">
            <h2 id="variant-picker-title" className="text-lg font-bold text-[var(--pos-text)]">
              {item.name_en}
            </h2>
            {item.name_ur && (
              <p dir="rtl" lang="ur" className="font-urdu text-lg text-[var(--pos-muted)] mt-0.5">
                {item.name_ur}
              </p>
            )}
            <p className="text-xs font-medium text-[var(--pos-muted)] mt-0.5">
              Choose size or portion
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="shrink-0 w-11 h-11 flex items-center justify-center rounded-xl bg-[var(--pos-card)] border border-[var(--pos-border)] hover:border-[#EA580C] text-[var(--pos-text)] cursor-pointer transition duration-150 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#EA580C]"
            aria-label="Close"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {pricedVariants.length === 0 ? (
          <div className="p-6 text-center bg-[var(--pos-bg)] space-y-3">
            <p className="text-sm font-semibold text-[var(--pos-muted)]">
              No priced sizes are available for this item.
            </p>
            <button
              type="button"
              onClick={onClose}
              className="h-11 px-5 rounded-xl bg-[var(--pos-card)] border border-[var(--pos-border)] hover:border-[#EA580C] text-sm font-bold text-[var(--pos-text)] cursor-pointer transition duration-150"
            >
              Close
            </button>
          </div>
        ) : (
          <div className="p-4 grid grid-cols-1 sm:grid-cols-2 gap-3 max-h-[65vh] overflow-y-auto bg-[var(--pos-bg)]">
            {pricedVariants.map((variant) => {
              const isAvailable = variant.is_available !== false;
              return (
                <button
                  key={variant.id}
                  type="button"
                  disabled={!isAvailable}
                  onClick={() => onSelect(item, variant)}
                  className={`flex items-center justify-between sm:flex-col sm:items-start gap-2 p-4 min-h-[64px] rounded-2xl border text-left transition duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#EA580C] ${
                    isAvailable
                      ? 'border-[var(--pos-border)] bg-[var(--pos-card)] shadow-sm hover:border-[#EA580C] hover:shadow-md active:scale-[0.98] cursor-pointer'
                      : 'border-[var(--pos-border)] bg-[var(--pos-surface)] text-[var(--pos-muted)] opacity-55 cursor-not-allowed'
                  }`}
                >
                  <div className="flex items-center gap-2">
                    <span className="text-base font-bold text-[var(--pos-text)]">
                      {variant.variant_name}
                    </span>
                    {!isAvailable && (
                      <span className="text-[11px] font-bold uppercase px-2 py-0.5 rounded-full bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-200">
                        Sold out
                      </span>
                    )}
                  </div>
                  <span className="text-lg font-extrabold text-[#EA580C]">
                    {formatPrice(variant.price)}
                  </span>
                </button>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
