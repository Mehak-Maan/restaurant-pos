import { useEffect, useRef } from 'react';
import { AlertTriangle, CheckCircle2, Clock, Loader2, RotateCcw } from 'lucide-react';

// The POS screen colours come from index.css (--pos-*). The fallbacks keep this
// popup readable if it is ever rendered outside the /pos layout.
const POS_FONT =
  "'Inter', system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif";

function normalizeFailedSlips(failed) {
  const list = Array.isArray(failed) ? failed : [];
  const slips = [];
  for (const entry of list) {
    // The cashier printer is the customer receipt
    const slip = entry === 'cashier' ? 'receipt' : entry;
    if ((slip === 'receipt' || slip === 'kitchen') && !slips.includes(slip)) {
      slips.push(slip);
    }
  }
  return slips;
}

function describeFailedSlips(slips) {
  if (slips.length >= 2) return 'Receipt and kitchen slip failed to print';
  return slips[0] === 'kitchen'
    ? 'Kitchen slip failed to print'
    : 'Receipt failed to print';
}

export default function SuccessModal({
  status = 'success',
  orderNumber,
  failed = [],
  reprinting = false,
  onReprint,
  onClose,
}) {
  const isPrintFailed = status === 'print_failed';
  const isPrinting = status === 'printing';
  const failedSlips = normalizeFailedSlips(failed);
  const closeRef = useRef(onClose);
  const primaryButtonRef = useRef(null);

  useEffect(() => {
    closeRef.current = onClose;
  }, [onClose]);

  // Success closes itself after 3 seconds. A failed slip waits for the cashier.
  useEffect(() => {
    if (isPrintFailed) return undefined;
    const timer = setTimeout(() => closeRef.current?.(), 3000);
    return () => clearTimeout(timer);
  }, [isPrintFailed, orderNumber]);

  useEffect(() => {
    primaryButtonRef.current?.focus();
  }, [status]);

  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        closeRef.current?.();
        return;
      }
      if (e.key === 'Enter') {
        e.preventDefault();
        if (isPrintFailed) {
          if (!reprinting) onReprint?.();
        } else {
          closeRef.current?.();
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isPrintFailed, onReprint, reprinting]);

  return (
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-950/60 backdrop-blur-[2px] p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="order-success-title"
      onClick={() => {
        if (!reprinting) closeRef.current?.();
      }}
      style={{ '--pos-font': POS_FONT }}
    >
      <div
        className="w-full max-w-sm rounded-2xl border shadow-2xl p-6 text-center"
        style={{
          fontFamily: 'var(--pos-font)',
          background: 'var(--pos-card, #FFFFFF)',
          borderColor: 'var(--pos-border, #E2E8F0)',
          color: 'var(--pos-text, #0F172A)',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <div
          aria-hidden="true"
          className={`mx-auto mb-4 w-16 h-16 rounded-2xl flex items-center justify-center ${
            isPrintFailed
              ? 'bg-amber-100 dark:bg-amber-950/60'
              : isPrinting
              ? 'bg-[var(--pos-surface)]'
              : 'bg-emerald-100 dark:bg-emerald-950/60'
          }`}
        >
          {isPrintFailed ? (
            <AlertTriangle
              className="w-8 h-8"
              style={{ color: 'var(--pos-warning, #D97706)' }}
            />
          ) : isPrinting ? (
            <Clock
              className="w-8 h-8"
              style={{ color: 'var(--pos-muted, #64748B)' }}
            />
          ) : (
            <CheckCircle2
              className="w-8 h-8"
              style={{ color: 'var(--pos-success, #16A34A)' }}
            />
          )}
        </div>

        <h2
          id="order-success-title"
          className="text-lg sm:text-xl font-bold break-words"
          style={{ color: 'var(--pos-text, #0F172A)' }}
        >
          Order #{orderNumber} {isPrintFailed ? 'saved' : 'placed'}
        </h2>

        <p
          className="mt-2 text-sm font-medium"
          style={{ color: 'var(--pos-muted, #64748B)' }}
        >
          {isPrintFailed
            ? `${describeFailedSlips(failedSlips)}. The order is saved — reprint the slip now or later.`
            : isPrinting
            ? 'The order is saved. Slips are still printing — watch the print status bar or check Failed Prints.'
            : 'Receipt and kitchen slip printed'}
        </p>

        <div className="mt-5 space-y-2">
          {isPrintFailed ? (
            <>
              <button
                ref={primaryButtonRef}
                type="button"
                onClick={() => onReprint?.()}
                disabled={reprinting}
                className="w-full min-h-[48px] rounded-xl bg-[var(--pos-primary)] hover:brightness-95 disabled:opacity-60 text-white text-sm font-bold flex items-center justify-center gap-2 transition duration-150 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--pos-primary)] cursor-pointer"
              >
                {reprinting ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <RotateCcw className="w-4 h-4" />
                )}
                <span>{reprinting ? 'Reprinting...' : 'Reprint'}</span>
              </button>

              <button
                type="button"
                onClick={() => onClose?.()}
                className="w-full min-h-[44px] rounded-xl border text-sm font-semibold transition duration-150 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--pos-primary)] cursor-pointer"
                style={{
                  backgroundColor: 'var(--pos-surface, #F1F5F9)',
                  borderColor: 'var(--pos-border, #E2E8F0)',
                  color: 'var(--pos-text, #0F172A)',
                }}
              >
                Close
              </button>
            </>
          ) : (
            <button
              ref={primaryButtonRef}
              type="button"
              onClick={() => onClose?.()}
              className="w-full min-h-[48px] rounded-xl bg-[var(--pos-primary)] hover:brightness-95 text-white text-sm font-bold transition duration-150 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--pos-primary)] cursor-pointer"
            >
              OK
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
