import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { AlertCircle, CheckCircle2, X } from 'lucide-react';

const ToastContext = createContext(null);

export function Toast({ toast, onDismiss, duration = 4000 }) {
  useEffect(() => {
    if (!toast) return undefined;
    const timer = setTimeout(() => {
      onDismiss?.();
    }, duration);
    return () => clearTimeout(timer);
  }, [toast, duration, onDismiss]);

  if (!toast) return null;

  const isError = toast.type === 'error';

  return (
    <div
      role={isError ? 'alert' : 'status'}
      aria-live={isError ? 'assertive' : 'polite'}
      className={`fixed top-4 right-4 left-4 sm:left-auto z-50 sm:min-w-[280px] sm:max-w-md rounded-2xl px-4 py-3 shadow-xl border flex items-center justify-between gap-3 transition duration-150 ${
        isError
          ? 'bg-[#DC2626] text-white border-red-700'
          : 'bg-[#16A34A] text-white border-emerald-700'
      }`}
    >
      <div className="flex items-center gap-2.5 min-w-0">
        {isError ? (
          <AlertCircle className="w-5 h-5 shrink-0 text-white" />
        ) : (
          <CheckCircle2 className="w-5 h-5 shrink-0 text-white" />
        )}
        <span className="text-xs sm:text-sm font-semibold break-words">
          {toast.message}
        </span>
      </div>

      <button
        type="button"
        onClick={onDismiss}
        aria-label="Dismiss notification"
        title="Dismiss"
        className="w-9 h-9 flex items-center justify-center rounded-xl bg-white/15 hover:bg-white/25 text-white cursor-pointer transition duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white shrink-0"
      >
        <X className="w-4 h-4" />
      </button>
    </div>
  );
}

export function ToastProvider({ children }) {
  const [toast, setToast] = useState(null);

  const dismiss = useCallback(() => {
    setToast(null);
  }, []);

  const showToast = useCallback((type, message) => {
    if (!message) return;
    setToast({
      id: Date.now() + Math.random(),
      type: type === 'error' ? 'error' : 'success',
      message: String(message),
    });
  }, []);

  const success = useCallback(
    (message) => showToast('success', message),
    [showToast]
  );

  const error = useCallback(
    (message) => showToast('error', message),
    [showToast]
  );

  return (
    <ToastContext.Provider value={{ showToast, success, error, dismiss }}>
      {children}
      <Toast toast={toast} onDismiss={dismiss} />
    </ToastContext.Provider>
  );
}

export function useToast() {
  const ctx = useContext(ToastContext);
  if (!ctx) {
    throw new Error('useToast must be used within a ToastProvider');
  }
  return ctx;
}

export default Toast;
