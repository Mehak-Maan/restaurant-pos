import { formatRs } from './format.js';

function num(value) {
  const n = Number(value ?? 0);
  return Number.isFinite(n) ? n : 0;
}

export function normalizeZReport(data) {
  if (!data) return null;
  const s = data.summary && typeof data.summary === 'object' ? data.summary : {};
  const openingCash = num(data.opening_cash ?? data.openingCash ?? s.openingCash);
  const cashSalesGross = num(
    data.cash_sales_gross ??
      data.cashSalesGross ??
      s.cashSalesGross ??
      data.cash_sales ??
      data.cashSales
  );
  const cashRefunds = num(
    data.cash_refunds ??
      data.cashRefunds ??
      s.cashRefunds ??
      data.refunds_total ??
      data.refundsTotal
  );
  const cardRefunds = num(data.card_refunds ?? data.cardRefunds ?? s.cardRefunds);
  const onlineRefunds = num(data.online_refunds ?? data.onlineRefunds ?? s.onlineRefunds);
  const cardSales = num(data.card_sales ?? data.cardSales ?? s.cardSales);
  const onlineSales = num(data.online_sales ?? data.onlineSales ?? s.onlineSales);
  const salesTotal = num(data.sales_total ?? data.salesTotal ?? s.salesTotal);
  const discountsTotal = num(data.discounts_total ?? data.discountsTotal ?? s.discountsTotal);
  const ordersCount = num(data.orders_count ?? data.ordersCount ?? s.ordersCount);
  const cancelledCount = num(data.cancelled_count ?? data.cancelledCount ?? s.cancelledCount);
  const expectedCash =
    data.expected_cash !== undefined || data.expectedCash !== undefined || s.expectedCash !== undefined
      ? num(data.expected_cash ?? data.expectedCash ?? s.expectedCash)
      : Math.round((openingCash + cashSalesGross - cashRefunds) * 100) / 100;

  const hasClosing =
    data.closing_cash !== null &&
    data.closing_cash !== undefined ||
    data.closingCash !== null &&
    data.closingCash !== undefined;
  const closingCash = hasClosing ? num(data.closing_cash ?? data.closingCash) : null;
  const variance =
    data.variance !== null && data.variance !== undefined ? num(data.variance) : null;

  return {
    id: data.id,
    status: data.status,
    openedAt: data.opened_at ?? data.openedAt,
    closedAt: data.closed_at ?? data.closedAt,
    openingCash,
    closingCash,
    expectedCash,
    variance,
    salesTotal,
    cashSalesGross,
    cardSales,
    onlineSales,
    cashRefunds,
    cardRefunds,
    onlineRefunds,
    discountsTotal,
    ordersCount,
    cancelledCount,
    notes: data.notes ?? '',
  };
}

export default function ZReportCard({ report, title = 'Z-Report Summary', compact = false }) {
  const z = normalizeZReport(report);
  if (!z) return null;

  return (
    <div
      data-testid="zreport-card"
      className={`rounded-xl border border-[var(--pos-border)] bg-[var(--pos-surface)] ${
        compact ? 'p-3 text-xs' : 'p-4 text-sm'
      } space-y-2`}
    >
      <div className="flex items-center justify-between gap-2 pb-1.5 border-b border-[var(--pos-border)]">
        <span className="font-bold text-[var(--pos-text)]">{title}</span>
        <span className="text-xs text-[var(--pos-muted)]">
          {z.ordersCount} active · {z.cancelledCount} cancelled
        </span>
      </div>

      <div className="space-y-1.5">
        <div className="flex justify-between">
          <span className="text-[var(--pos-muted)]">Opening Cash</span>
          <span className="font-semibold" data-testid="zreport-opening-cash">
            {formatRs(z.openingCash)}
          </span>
        </div>

        <div className="flex justify-between">
          <span className="text-[var(--pos-muted)]">Sales Total (excl. cancelled)</span>
          <span className="font-semibold" data-testid="zreport-sales-total">
            {formatRs(z.salesTotal)}
          </span>
        </div>

        <div className="flex justify-between">
          <span className="text-[var(--pos-muted)]">Cash Sales (gross)</span>
          <span className="font-semibold" data-testid="zreport-cash-sales-gross">
            {formatRs(z.cashSalesGross)}
          </span>
        </div>

        <div className="flex justify-between">
          <span className="text-[var(--pos-muted)]">Card Sales</span>
          <span className="font-semibold" data-testid="zreport-card-sales">
            {formatRs(z.cardSales)}
          </span>
        </div>

        <div className="flex justify-between">
          <span className="text-[var(--pos-muted)]">Online Sales</span>
          <span className="font-semibold" data-testid="zreport-online-sales">
            {formatRs(z.onlineSales)}
          </span>
        </div>

        <div className="flex justify-between">
          <span className="text-[var(--pos-muted)]">Cash Refunds (from drawer)</span>
          <span
            className={`font-semibold ${z.cashRefunds > 0 ? 'text-red-600 dark:text-red-400' : ''}`}
            data-testid="zreport-cash-refunds"
          >
            {z.cashRefunds > 0 ? `-${formatRs(z.cashRefunds)}` : formatRs(0)}
          </span>
        </div>

        <div className="flex justify-between gap-2">
          <span className="text-[var(--pos-muted)]">
            Card Refunds{' '}
            <span className="text-[11px] opacity-80">(card machine, not drawer)</span>
          </span>
          <span
            className={`font-semibold shrink-0 ${
              z.cardRefunds > 0 ? 'text-amber-600 dark:text-amber-400' : ''
            }`}
            data-testid="zreport-card-refunds"
          >
            {formatRs(z.cardRefunds)}
          </span>
        </div>

        <div className="flex justify-between gap-2">
          <span className="text-[var(--pos-muted)]">
            Online Refunds{' '}
            <span className="text-[11px] opacity-80">(online transfer, not drawer)</span>
          </span>
          <span
            className={`font-semibold shrink-0 ${
              z.onlineRefunds > 0 ? 'text-blue-600 dark:text-blue-400' : ''
            }`}
            data-testid="zreport-online-refunds"
          >
            {formatRs(z.onlineRefunds)}
          </span>
        </div>

        <div className="flex justify-between pt-1.5 border-t border-[var(--pos-border)] font-bold">
          <span>Expected Cash Drawer</span>
          <span className="text-[#EA580C]" data-testid="zreport-expected-cash">
            {formatRs(z.expectedCash)}
          </span>
        </div>

        {z.closingCash !== null && (
          <>
            <div className="flex justify-between">
              <span className="text-[var(--pos-muted)]">Closing Cash (counted)</span>
              <span className="font-semibold" data-testid="zreport-closing-cash">
                {formatRs(z.closingCash)}
              </span>
            </div>
            {z.variance !== null && (
              <div className="flex justify-between">
                <span className="text-[var(--pos-muted)]">Variance</span>
                <span className="font-semibold" data-testid="zreport-variance">
                  {formatRs(z.variance)}
                </span>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}
