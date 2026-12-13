import { useEffect, useId, useState } from 'react';
import { Banknote, CreditCard, Smartphone } from 'lucide-react';

const QUICK_CASH_AMOUNTS = [500, 1000, 2000, 5000];

function formatPrice(amount) {
  return `Rs ${Number(amount || 0).toLocaleString('en-PK')}`;
}

export default function WapsiPaymentForm({
  customerId,
  balance,
  paying = false,
  errorMessage = '',
  onClearError,
  onSubmit,
}) {
  const uid = useId();
  const amountId = `wapsi-amount-${uid}`;
  const cashId = `wapsi-cash-${uid}`;

  const [amount, setAmount] = useState('');
  const [amountTouched, setAmountTouched] = useState(false);
  const [method, setMethod] = useState('cash');
  const [cashReceived, setCashReceived] = useState('');
  const [note, setNote] = useState('');
  const [localError, setLocalError] = useState('');

  useEffect(() => {
    setAmount('');
    setAmountTouched(false);
    setMethod('cash');
    setCashReceived('');
    setNote('');
    setLocalError('');
  }, [customerId]);

  const balanceNum = Number(balance || 0);
  const parsedAmount = Number(amount);
  const hasAmount = String(amount).trim() !== '' && Number.isFinite(parsedAmount);
  const isAmountZeroOrNegative =
    amountTouched && (!hasAmount || parsedAmount <= 0);

  const parsedCash = Number(cashReceived);
  const hasCashInput =
    String(cashReceived).trim() !== '' &&
    Number.isFinite(parsedCash) &&
    parsedCash >= 0;
  const isCashShort =
    method === 'cash' &&
    hasCashInput &&
    hasAmount &&
    parsedAmount > 0 &&
    parsedCash < parsedAmount;
  const changeAmount =
    method === 'cash' &&
    hasCashInput &&
    hasAmount &&
    parsedAmount > 0 &&
    parsedCash >= parsedAmount
      ? Math.round((parsedCash - parsedAmount) * 100) / 100
      : 0;

  const displayedError =
    localError ||
    errorMessage ||
    (isAmountZeroOrNegative ? 'Amount must be greater than 0.' : '');

  const handleExactBalance = () => {
    if (balanceNum <= 0) return;
    const exact = Math.round(balanceNum * 100) / 100;
    setAmount(String(exact));
    setAmountTouched(true);
    setLocalError('');
    onClearError?.();
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setAmountTouched(true);
    setLocalError('');
    onClearError?.();

    if (!Number.isFinite(parsedAmount) || parsedAmount <= 0) {
      setLocalError('Amount must be greater than 0.');
      return;
    }
    if (parsedAmount > balanceNum) {
      setLocalError(`Amount cannot exceed balance (${formatPrice(balanceNum)}).`);
      return;
    }
    if (isCashShort) return;

    const ok = await onSubmit({
      amount: parsedAmount,
      method,
      note: note.trim(),
    });
    if (ok !== false) {
      setAmount('');
      setAmountTouched(false);
      setCashReceived('');
      setNote('');
      setLocalError('');
    }
  };

  return (
    <form
      onSubmit={handleSubmit}
      className="rounded-2xl border border-[var(--pos-border)] bg-[var(--pos-card)] p-4 space-y-3"
    >
      <h3 className="text-xs font-bold uppercase tracking-wider text-[var(--pos-muted)]">
        Receive Payment (Wapsi)
      </h3>

      {displayedError && (
        <p role="alert" className="text-xs font-semibold text-[#DC2626]">
          {displayedError}
        </p>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div>
          <div className="flex items-center justify-between gap-2 mb-1">
            <label
              htmlFor={amountId}
              className="block text-xs font-semibold text-[var(--pos-muted)]"
            >
              Amount (Rs)
            </label>
            {balanceNum > 0 && (
              <button
                type="button"
                onClick={handleExactBalance}
                className="text-[11px] font-bold px-2 py-0.5 rounded-md border border-orange-200 dark:border-orange-800 bg-orange-50 dark:bg-orange-950/40 text-[#EA580C] dark:text-orange-400 cursor-pointer"
              >
                Poora balance
              </button>
            )}
          </div>
          <input
            id={amountId}
            type="number"
            min="0.01"
            step="0.01"
            value={amount}
            onChange={(e) => {
              setAmount(e.target.value);
              setLocalError('');
              onClearError?.();
            }}
            onBlur={() => setAmountTouched(true)}
            placeholder={`Max ${balanceNum}`}
            className="w-full h-11 px-3 rounded-xl border border-[var(--pos-border)] bg-[var(--pos-surface)] text-sm font-bold text-[var(--pos-text)]"
          />
        </div>

        <div>
          <span className="block text-xs font-semibold text-[var(--pos-muted)] mb-1">
            Method
          </span>
          <div className="grid grid-cols-3 gap-1.5">
            {[
              { value: 'cash', label: 'Cash', Icon: Banknote },
              { value: 'card', label: 'Card', Icon: CreditCard },
              { value: 'online', label: 'Online', Icon: Smartphone },
            ].map(({ value, label, Icon }) => (
              <button
                key={value}
                type="button"
                onClick={() => {
                  setMethod(value);
                  if (value !== 'cash') setCashReceived('');
                }}
                className={`h-11 rounded-xl text-xs font-bold flex items-center justify-center gap-1 border cursor-pointer ${
                  method === value
                    ? 'bg-[#0F172A] dark:bg-[#EA580C] text-white border-transparent'
                    : 'bg-[var(--pos-surface)] border-[var(--pos-border)] text-[var(--pos-text)]'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{label}</span>
              </button>
            ))}
          </div>
        </div>
      </div>

      {method === 'cash' && (
        <div className="pt-2 border-t border-[var(--pos-border)] space-y-2">
          <div>
            <label
              htmlFor={cashId}
              className="block text-xs font-semibold text-[var(--pos-muted)] mb-1"
            >
              Customer ne kitne diye (Rs)
            </label>
            <input
              id={cashId}
              type="number"
              min="0"
              step="1"
              value={cashReceived}
              onChange={(e) => setCashReceived(e.target.value)}
              placeholder={
                hasAmount && parsedAmount > 0 ? `Exact (${parsedAmount})` : 'Optional'
              }
              className="w-full h-11 px-3 rounded-xl border border-[var(--pos-border)] bg-[var(--pos-surface)] text-sm font-bold text-[var(--pos-text)]"
            />
          </div>

          {isCashShort && (
            <p role="alert" className="text-xs font-semibold text-[#DC2626] dark:text-red-400">
              Cash received amount se kam hai
            </p>
          )}

          <div className="flex flex-wrap gap-1.5">
            <button
              type="button"
              disabled={!hasAmount || parsedAmount <= 0}
              onClick={() => setCashReceived(String(parsedAmount))}
              className="h-9 px-3 rounded-lg border border-orange-200 dark:border-orange-800 bg-orange-50 dark:bg-orange-950/40 text-xs font-bold text-[#EA580C] dark:text-orange-400 disabled:opacity-45 cursor-pointer"
            >
              Exact
            </button>
            {QUICK_CASH_AMOUNTS.map((amt) => (
              <button
                key={amt}
                type="button"
                onClick={() => setCashReceived(String(amt))}
                className="h-9 px-3 rounded-lg border border-[var(--pos-border)] bg-[var(--pos-surface)] hover:border-[#EA580C] text-xs font-bold text-[var(--pos-text)] cursor-pointer"
              >
                {amt.toLocaleString('en-PK')}
              </button>
            ))}
          </div>

          {hasCashInput && hasAmount && parsedAmount > 0 && !isCashShort && (
            <div className="flex justify-between items-center text-xs font-bold text-[#16A34A] dark:text-emerald-400 pt-1">
              <span>Change</span>
              <span data-testid="wapsi-cash-change">{formatPrice(changeAmount)}</span>
            </div>
          )}
        </div>
      )}

      <input
        type="text"
        value={note}
        onChange={(e) => setNote(e.target.value)}
        placeholder="Optional note (e.g. partial wapsi)"
        className="w-full h-10 px-3 rounded-xl border border-[var(--pos-border)] bg-[var(--pos-surface)] text-sm text-[var(--pos-text)]"
      />

      <button
        type="submit"
        disabled={paying || isCashShort}
        className="w-full h-11 rounded-xl bg-[#EA580C] hover:bg-[#C2410C] disabled:opacity-50 disabled:cursor-not-allowed text-white text-sm font-bold cursor-pointer"
      >
        {paying ? 'Recording...' : 'Record Payment'}
      </button>
    </form>
  );
}
