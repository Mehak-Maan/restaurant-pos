import { useEffect, useState } from 'react';
import { Lock, ShieldCheck, X } from 'lucide-react';
import { api } from '../../../api';

export default function AdminPinModal({
  open,
  discountPercent,
  onVerified,
  onClose,
}) {
  const [pin, setPin] = useState('');
  const [error, setError] = useState('');
  const [checking, setChecking] = useState(false);

  useEffect(() => {
    if (!open) return;
    setPin('');
    setError('');
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!pin.trim()) {
      setError('Enter the admin PIN.');
      return;
    }

    try {
      setChecking(true);
      setError('');
      await api.verifyAdminPin(pin.trim());
      onVerified();
    } catch (err) {
      setError(err.message || 'Incorrect admin PIN');
    } finally {
      setChecking(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/60 backdrop-blur-[2px] p-0 sm:p-4"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="admin-pin-title"
    >
      <div
        className="w-full sm:max-w-sm bg-[var(--pos-card)] rounded-t-2xl sm:rounded-2xl shadow-2xl border border-[var(--pos-border)] overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-5 py-4 border-b border-[var(--pos-border)] bg-[var(--pos-surface)] flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-xl bg-amber-100 dark:bg-amber-950/60 text-[#D97706] flex items-center justify-center">
              <Lock className="w-5 h-5" />
            </div>
            <div>
              <h2 id="admin-pin-title" className="text-base font-bold text-[var(--pos-text)]">
                Admin PIN Required
              </h2>
              <p className="text-xs text-[var(--pos-muted)]">
                Discount is {discountPercent.toFixed(0)}% (above 10% limit)
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="w-11 h-11 flex items-center justify-center rounded-xl bg-[var(--pos-card)] border border-[var(--pos-border)] text-[var(--pos-text)] cursor-pointer transition duration-150"
            aria-label="Close"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4">
          {error && (
            <div
              role="alert"
              className="rounded-xl bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-800 px-3 py-2.5 text-xs font-semibold text-[#DC2626] dark:text-red-300"
            >
              {error}
            </div>
          )}

          <div>
            <label
              htmlFor="admin-pin-input"
              className="block text-xs font-semibold text-[var(--pos-muted)] mb-1.5"
            >
              Enter Admin PIN
            </label>
            <input
              id="admin-pin-input"
              type="password"
              inputMode="numeric"
              autoFocus
              value={pin}
              onChange={(e) => {
                setPin(e.target.value);
                setError('');
              }}
              placeholder="••••"
              className="w-full h-12 px-4 rounded-xl border border-[var(--pos-border)] bg-[var(--pos-surface)] text-center text-xl tracking-[0.35em] font-bold text-[var(--pos-text)] focus:outline-none focus:ring-2 focus:ring-[#EA580C] focus:border-[#EA580C]"
            />
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="h-12 px-4 rounded-xl border border-[var(--pos-border)] bg-[var(--pos-surface)] text-[var(--pos-text)] font-semibold text-sm cursor-pointer transition duration-150 active:scale-[0.98]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={checking}
              className="flex-1 h-12 rounded-xl bg-[#EA580C] hover:bg-[#C2410C] disabled:opacity-60 text-white font-bold text-sm flex items-center justify-center gap-2 cursor-pointer transition duration-150 active:scale-[0.98]"
            >
              <ShieldCheck className="w-4 h-4" />
              <span>{checking ? 'Checking...' : 'Authorize Discount'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
