import { useCallback, useEffect, useMemo, useState } from 'react';
import { Download } from 'lucide-react';
import { api, getLocalDateString } from '../../api';
import {
  Button,
  Card,
  CashierSalesCard,
  ErrorBanner,
  LoadingSkeleton,
  PageHeader,
  Table,
  downloadCsv,
  formatMonthLabel,
  formatRs,
  useToast,
} from '../../components';

function getMonthBounds(ym) {
  if (!ym) return { from: '', to: '' };
  const [y, m] = String(ym).slice(0, 7).split('-').map(Number);
  if (!y || !m) return { from: '', to: '' };
  const from = `${y}-${String(m).padStart(2, '0')}-01`;
  const lastDay = new Date(y, m, 0).getDate();
  const to = `${y}-${String(m).padStart(2, '0')}-${String(lastDay).padStart(2, '0')}`;
  return { from, to };
}

function listMonthsInRange(from, to) {
  const [fy, fm] = from.slice(0, 7).split('-').map(Number);
  const [ty, tm] = to.slice(0, 7).split('-').map(Number);
  const months = [];
  let y = fy;
  let m = fm;
  while (y < ty || (y === ty && m <= tm)) {
    months.push(`${y}-${String(m).padStart(2, '0')}-01`);
    m += 1;
    if (m > 12) {
      m = 1;
      y += 1;
    }
  }
  return months;
}

function validateExportRange(from, to, today) {
  if (!from || !to) return 'From and To dates are required.';
  if (from > today || to > today) return 'Future dates beyond today are not allowed.';
  if (from > to) return 'From date cannot be after To date.';
  const diffDays =
    Math.floor((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86400000) + 1;
  if (diffDays > 366) return 'Date range cannot be longer than 366 days.';
  return '';
}

export default function MonthlyReportPage() {
  const toast = useToast();
  const today = useMemo(() => getLocalDateString(), []);
  const firstOfMonth = `${today.slice(0, 7)}-01`;

  const [monthly, setMonthly] = useState([]);
  const [selectedMonth, setSelectedMonth] = useState('');
  const [purchaseItems, setPurchaseItems] = useState([]);
  const [cashierSales, setCashierSales] = useState([]);
  const [cashierFrom, setCashierFrom] = useState('');
  const [cashierTo, setCashierTo] = useState('');
  const [cashierLoading, setCashierLoading] = useState(false);
  const [exportFrom, setExportFrom] = useState(firstOfMonth);
  const [exportTo, setExportTo] = useState(today);
  const [exportValidationError, setExportValidationError] = useState('');
  const [exportingSales, setExportingSales] = useState(false);
  const [exportingItems, setExportingItems] = useState(false);
  const [loading, setLoading] = useState(true);
  const [itemsLoading, setItemsLoading] = useState(false);
  const [error, setError] = useState('');

  const loadMonthly = useCallback(async () => {
    try {
      setLoading(true);
      setError('');
      const rows = await api.getMonthlyReport();
      const list = Array.isArray(rows) ? rows : [];
      setMonthly(list);
      if (list.length > 0) {
        const preferred =
          list.find((r) => String(r.month).startsWith('2026-11')) ||
          list[list.length - 1];
        setSelectedMonth((prev) => prev || String(preferred.month).slice(0, 7));
      }
    } catch (err) {
      setError(err.message || 'Failed to load monthly report');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadMonthly();
  }, [loadMonthly]);

  const loadPurchaseItems = useCallback(async (monthYm) => {
    if (!monthYm) return;
    try {
      setItemsLoading(true);
      const rows = await api.getPurchaseItemsReport({ month: monthYm });
      setPurchaseItems(Array.isArray(rows) ? rows : []);
    } catch (err) {
      setError(err.message || 'Failed to load item-wise purchases');
    } finally {
      setItemsLoading(false);
    }
  }, []);

  useEffect(() => {
    if (selectedMonth) {
      loadPurchaseItems(selectedMonth);
      const bounds = getMonthBounds(selectedMonth);
      setCashierFrom(bounds.from);
      setCashierTo(bounds.to);
    }
  }, [selectedMonth, loadPurchaseItems]);

  useEffect(() => {
    if (!cashierFrom && !cashierTo) return;
    if (cashierFrom && cashierTo && cashierFrom > cashierTo) {
      setError('Cashier sales from date cannot be after to date.');
      return;
    }
    let active = true;
    setError('');
    setCashierLoading(true);
    api
      .getCashierSalesReport({
        from: cashierFrom || undefined,
        to: cashierTo || undefined,
      })
      .then((rows) => {
        if (active) setCashierSales(Array.isArray(rows) ? rows : []);
      })
      .catch((err) => {
        if (active) setError(err.message || 'Failed to load cashier sales');
      })
      .finally(() => {
        if (active) setCashierLoading(false);
      });
    return () => {
      active = false;
    };
  }, [cashierFrom, cashierTo]);

  const monthlyTotals = useMemo(() => {
    return monthly.reduce(
      (acc, r) => ({
        orders: acc.orders + Number(r.orders || 0),
        sales: acc.sales + Number(r.sales || 0),
        purchases: acc.purchases + Number(r.purchases || 0),
        expenses: acc.expenses + Number(r.expenses || 0),
        profit:
          acc.profit +
          (r.profit !== undefined
            ? Number(r.profit)
            : Number(r.sales || 0) -
              Number(r.purchases || 0) -
              Number(r.expenses || 0)),
      }),
      { orders: 0, sales: 0, purchases: 0, expenses: 0, profit: 0 }
    );
  }, [monthly]);

  const chartMax = useMemo(() => {
    if (monthly.length === 0) return 1;
    return Math.max(
      1,
      ...monthly.map((r) =>
        Math.max(
          Number(r.sales || 0),
          Number(r.purchases || 0) + Number(r.expenses || 0)
        )
      )
    );
  }, [monthly]);

  const itemTotals = useMemo(() => {
    return purchaseItems.reduce((sum, r) => sum + Number(r.amount || 0), 0);
  }, [purchaseItems]);

  const handleExportRangeCsv = async () => {
    const errMsg = validateExportRange(exportFrom, exportTo, today);
    setExportValidationError(errMsg);
    if (errMsg) {
      toast.error(errMsg);
      return;
    }

    try {
      setExportingSales(true);
      let rows;

      if (api.isMock) {
        const list = await api.getMonthlyReport({ from: exportFrom, to: exportTo });
        const byMonth = new Map((Array.isArray(list) ? list : []).map((r) => [String(r.month).slice(0, 7), r]));
        rows = listMonthsInRange(exportFrom, exportTo).map((monthKey) => {
          const r = byMonth.get(monthKey.slice(0, 7));
          const orders = Number(r?.orders || 0);
          const sales = Number(r?.sales || 0);
          const purchases = Number(r?.purchases || 0);
          const expenses = Number(r?.expenses || 0);
          const profit =
            r?.profit !== undefined ? Number(r.profit) : sales - purchases - expenses;
          return { month: monthKey, orders, sales, purchases, expenses, profit };
        });
      } else {
        const [salesRes, expensesRes] = await Promise.all([
          api.getSalesReport({ from: exportFrom, to: exportTo }),
          api.getExpenses({ from: exportFrom, to: exportTo }),
        ]);

        const buckets = new Map();
        for (const mKey of listMonthsInRange(exportFrom, exportTo)) {
          buckets.set(mKey, {
            month: mKey,
            orders: 0,
            sales: 0,
            purchases: 0,
            expenses: 0,
            profit: 0,
          });
        }

        for (const d of salesRes?.daily_sales || []) {
          const mKey = `${String(d.day).slice(0, 7)}-01`;
          const b = buckets.get(mKey);
          if (b) {
            b.orders += Number(d.orders || 0);
            b.sales += Number(d.sales || 0);
          }
        }
        for (const p of salesRes?.daily_purchases || []) {
          const mKey = `${String(p.day).slice(0, 7)}-01`;
          const b = buckets.get(mKey);
          if (b) {
            b.purchases += Number(p.purchases || 0);
          }
        }
        for (const e of Array.isArray(expensesRes) ? expensesRes : []) {
          const mKey = `${String(e.expense_date).slice(0, 7)}-01`;
          const b = buckets.get(mKey);
          if (b) {
            b.expenses += Number(e.amount || 0);
          }
        }

        rows = Array.from(buckets.values()).map((b) => ({
          ...b,
          profit: Math.round((b.sales - b.purchases - b.expenses) * 100) / 100,
        }));
      }

      const totals = rows.reduce(
        (acc, r) => ({
          orders: acc.orders + Number(r.orders || 0),
          sales: acc.sales + Number(r.sales || 0),
          purchases: acc.purchases + Number(r.purchases || 0),
          expenses: acc.expenses + Number(r.expenses || 0),
          profit: acc.profit + Number(r.profit || 0),
        }),
        { orders: 0, sales: 0, purchases: 0, expenses: 0, profit: 0 }
      );

      downloadCsv(
        `sales-report_${exportFrom}_to_${exportTo}.csv`,
        ['Month', 'Orders', 'Sales (PKR)', 'Purchases (PKR)', 'Expenses (PKR)', 'Profit (PKR)'],
        [
          ...rows.map((r) => [
            formatMonthLabel(r.month),
            r.orders,
            r.sales,
            r.purchases,
            r.expenses,
            r.profit,
          ]),
          ['Total', totals.orders, totals.sales, totals.purchases, totals.expenses, totals.profit],
        ],
        { preambleRows: [['Date Range', `${exportFrom} to ${exportTo}`]] }
      );
      toast.success(`Exported sales-report_${exportFrom}_to_${exportTo}.csv`);
    } catch (err) {
      toast.error(err.message || 'Failed to export CSV');
    } finally {
      setExportingSales(false);
    }
  };

  const handleExportItemsCsv = async () => {
    const errMsg = validateExportRange(exportFrom, exportTo, today);
    setExportValidationError(errMsg);
    if (errMsg) {
      toast.error(errMsg);
      return;
    }

    try {
      setExportingItems(true);
      const list = await api.getPurchaseItemsReport({ from: exportFrom, to: exportTo });
      const rows = Array.isArray(list) ? list : [];
      const totalQty = rows.reduce((s, r) => s + Number(r.qty || 0), 0);
      const totalAmount = rows.reduce((s, r) => s + Number(r.amount || 0), 0);

      downloadCsv(
        `purchase-items-report_${exportFrom}_to_${exportTo}.csv`,
        ['Month', 'Item', 'Unit', 'Quantity', 'Amount (PKR)'],
        [
          ...rows.map((r) => [
            formatMonthLabel(r.month),
            r.item_name,
            r.unit,
            r.qty,
            r.amount,
          ]),
          ['Total', '', '', totalQty, totalAmount],
        ],
        { preambleRows: [['Date Range', `${exportFrom} to ${exportTo}`]] }
      );
      toast.success(`Exported purchase-items-report_${exportFrom}_to_${exportTo}.csv`);
    } catch (err) {
      toast.error(err.message || 'Failed to export purchase items CSV');
    } finally {
      setExportingItems(false);
    }
  };

  if (loading) {
    return (
      <div>
        <PageHeader
          title="Monthly Report"
          subtitle="Sales, purchases, expenses, net profit, and item-wise stock usage"
        />
        <LoadingSkeleton rows={6} />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Monthly Report"
        subtitle="Profit = Sales - Purchases - Expenses (cancelled orders excluded)"
        actions={
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-end gap-2">
              <div>
                <label
                  htmlFor="report-export-from"
                  className="block text-[11px] font-semibold text-[var(--pos-muted)] mb-0.5"
                >
                  From
                </label>
                <input
                  id="report-export-from"
                  type="date"
                  max={today}
                  value={exportFrom}
                  onChange={(e) => {
                    const nextFrom = e.target.value;
                    setExportFrom(nextFrom);
                    setExportValidationError(validateExportRange(nextFrom, exportTo, today));
                  }}
                  className="h-10 px-2.5 rounded-xl border border-[var(--pos-border)] bg-[var(--pos-surface)] text-xs sm:text-sm text-[var(--pos-text)]"
                />
              </div>
              <div>
                <label
                  htmlFor="report-export-to"
                  className="block text-[11px] font-semibold text-[var(--pos-muted)] mb-0.5"
                >
                  To
                </label>
                <input
                  id="report-export-to"
                  type="date"
                  max={today}
                  value={exportTo}
                  onChange={(e) => {
                    const nextTo = e.target.value;
                    setExportTo(nextTo);
                    setExportValidationError(validateExportRange(exportFrom, nextTo, today));
                  }}
                  className="h-10 px-2.5 rounded-xl border border-[var(--pos-border)] bg-[var(--pos-surface)] text-xs sm:text-sm text-[var(--pos-text)]"
                />
              </div>
              <Button
                variant="secondary"
                onClick={handleExportRangeCsv}
                disabled={exportingSales}
              >
                <Download className="w-4 h-4" />
                {exportingSales ? 'Exporting...' : 'Export CSV'}
              </Button>
            </div>
            {exportValidationError && (
              <p
                role="alert"
                className="text-xs font-semibold text-[#DC2626] dark:text-red-400"
              >
                {exportValidationError}
              </p>
            )}
          </div>
        }
      />

      <ErrorBanner message={error} onRetry={loadMonthly} />

      {/* Monthly Bar Chart: Sales vs Purchases + Expenses */}
      <Card
        title="Sales vs Purchases + Expenses by Month"
        subtitle="Visual comparison of revenue against total costs"
        action={
          <div className="flex items-center gap-3 text-xs font-semibold">
            <span className="inline-flex items-center gap-1.5">
              <span className="w-3 h-3 rounded bg-[#EA580C]" />
              Sales
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-3 h-3 rounded bg-[#0F172A] dark:bg-slate-400" />
              Purchases + Expenses
            </span>
          </div>
        }
      >
        {monthly.length === 0 ? (
          <p className="text-sm text-[var(--pos-muted)] py-8 text-center">
            No monthly report rows available.
          </p>
        ) : (
          <div className="overflow-x-auto pb-2">
            <div className="min-w-[420px] grid gap-4 items-end h-60 pt-4" style={{ gridTemplateColumns: `repeat(${monthly.length}, minmax(0, 1fr))` }}>
              {monthly.map((row) => {
                const sales = Number(row.sales || 0);
                const costs = Number(row.purchases || 0) + Number(row.expenses || 0);
                const salesPct = Math.max(4, Math.round((sales / chartMax) * 100));
                const costsPct = Math.max(4, Math.round((costs / chartMax) * 100));
                return (
                  <div
                    key={row.month}
                    className="flex flex-col items-center justify-end h-full gap-2"
                  >
                    <div className="flex items-end justify-center gap-1.5 w-full flex-1">
                      <div
                        title={`Sales: ${formatRs(sales)}`}
                        className="w-5 sm:w-7 rounded-t-lg bg-[#EA580C] transition-all duration-300"
                        style={{ height: `${salesPct}%` }}
                      />
                      <div
                        title={`Purchases + Expenses: ${formatRs(costs)}`}
                        className="w-5 sm:w-7 rounded-t-lg bg-[#0F172A] dark:bg-slate-400 transition-all duration-300"
                        style={{ height: `${costsPct}%` }}
                      />
                    </div>
                    <div className="text-center">
                      <p className="text-xs font-bold text-[var(--pos-text)] whitespace-nowrap">
                        {formatMonthLabel(row.month)}
                      </p>
                      <p className="text-[10px] text-[var(--pos-muted)]">
                        {formatRs(sales)}
                      </p>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </Card>

      {/* Monthly Table */}
      <Table
        keyField="month"
        columns={[
          {
            key: 'month',
            label: 'Month',
            nowrap: true,
            render: (row) => (
              <button
                type="button"
                onClick={() => setSelectedMonth(String(row.month).slice(0, 7))}
                className="font-bold text-left hover:text-[#EA580C] cursor-pointer underline-offset-2 hover:underline"
              >
                {formatMonthLabel(row.month)}
              </button>
            ),
          },
          {
            key: 'orders',
            label: 'Orders',
            align: 'right',
            nowrap: true,
          },
          {
            key: 'sales',
            label: 'Sales',
            align: 'right',
            nowrap: true,
            render: (row) => <span className="font-semibold">{formatRs(row.sales)}</span>,
          },
          {
            key: 'purchases',
            label: 'Purchases',
            align: 'right',
            nowrap: true,
            render: (row) => formatRs(row.purchases),
          },
          {
            key: 'expenses',
            label: 'Expenses',
            align: 'right',
            nowrap: true,
            render: (row) => formatRs(row.expenses),
          },
          {
            key: 'profit',
            label: 'Profit',
            align: 'right',
            nowrap: true,
            render: (row) => {
              const profit =
                row.profit !== undefined
                  ? Number(row.profit)
                  : Number(row.sales || 0) -
                    Number(row.purchases || 0) -
                    Number(row.expenses || 0);
              return (
                <span
                  className={`font-extrabold ${
                    profit >= 0
                      ? 'text-[#16A34A] dark:text-emerald-400'
                      : 'text-[#DC2626] dark:text-red-400'
                  }`}
                >
                  {formatRs(profit)}
                </span>
              );
            },
          },
        ]}
        data={monthly}
        emptyTitle="No monthly summary available"
        footerRow={
          monthly.length > 0 && (
            <tr>
              <td className="px-4 py-3 text-[var(--pos-muted)]">Total</td>
              <td className="px-4 py-3 text-right">{monthlyTotals.orders}</td>
              <td className="px-4 py-3 text-right">{formatRs(monthlyTotals.sales)}</td>
              <td className="px-4 py-3 text-right">{formatRs(monthlyTotals.purchases)}</td>
              <td className="px-4 py-3 text-right">{formatRs(monthlyTotals.expenses)}</td>
              <td
                className={`px-4 py-3 text-right ${
                  monthlyTotals.profit >= 0
                    ? 'text-[#16A34A] dark:text-emerald-400'
                    : 'text-[#DC2626] dark:text-red-400'
                }`}
              >
                {formatRs(monthlyTotals.profit)}
              </td>
            </tr>
          )
        }
      />

      {/* Item-wise Purchases Section */}
      <Card
        title="Item-wise Purchases by Month"
        subtitle="See total quantity and cost for Atta, Ghee, Oil, Chicken, etc."
        action={
          <div className="flex flex-wrap items-center gap-2">
            <input
              type="month"
              value={selectedMonth}
              onChange={(e) => setSelectedMonth(e.target.value)}
              aria-label="Select month for item-wise purchases"
              className="h-10 px-3 rounded-xl border border-[var(--pos-border)] bg-[var(--pos-surface)] text-sm text-[var(--pos-text)]"
            />
            <Button
              variant="secondary"
              size="sm"
              onClick={handleExportItemsCsv}
              disabled={exportingItems}
              title={`Export purchase items for ${exportFrom || '...'} to ${exportTo || '...'}`}
            >
              <Download className="w-4 h-4" />
              {exportingItems ? 'Exporting...' : 'Export Items CSV'}
            </Button>
          </div>
        }
        bodyClassName="p-0"
      >
        {itemsLoading ? (
          <div className="p-6 text-sm text-[var(--pos-muted)]">
            Loading item-wise purchases...
          </div>
        ) : (
          <Table
            keyField="item_name"
            columns={[
              {
                key: 'item_name',
                label: 'Item',
                render: (row) => <span className="font-bold">{row.item_name}</span>,
              },
              { key: 'unit', label: 'Unit', nowrap: true },
              {
                key: 'qty',
                label: 'Quantity',
                align: 'right',
                nowrap: true,
                render: (row) => Number(row.qty || 0).toLocaleString('en-PK'),
              },
              {
                key: 'amount',
                label: 'Amount',
                align: 'right',
                nowrap: true,
                render: (row) => (
                  <span className="font-bold text-[#EA580C]">
                    {formatRs(row.amount)}
                  </span>
                ),
              },
            ]}
            data={purchaseItems}
            emptyTitle={`No item purchases recorded for ${formatMonthLabel(
              selectedMonth ? `${selectedMonth}-01` : ''
            )}`}
            emptyDescription="Pick another month above or record a new purchase."
            footerRow={
              purchaseItems.length > 0 && (
                <tr>
                  <td colSpan={3} className="px-4 py-3 text-[var(--pos-muted)]">
                    Total ({purchaseItems.length} items)
                  </td>
                  <td className="px-4 py-3 text-right text-[#EA580C]">
                    {formatRs(itemTotals)}
                  </td>
                </tr>
              )
            }
          />
        )}
      </Card>

      {/* Sales by Cashier */}
      <CashierSalesCard
        title="Sales by Cashier"
        subtitle={
          cashierFrom || cashierTo
            ? `Showing ${cashierFrom || '...'} to ${cashierTo || '...'} (cancelled excluded from sales)`
            : 'Cancelled orders excluded from sales'
        }
        data={cashierSales}
        loading={cashierLoading}
        action={
          <div className="flex flex-wrap items-center gap-2">
            <input
              type="date"
              value={cashierFrom}
              onChange={(e) => setCashierFrom(e.target.value)}
              aria-label="Cashier sales from date"
              className="h-10 px-2.5 rounded-xl border border-[var(--pos-border)] bg-[var(--pos-surface)] text-xs sm:text-sm text-[var(--pos-text)]"
            />
            <span className="text-xs text-[var(--pos-muted)]">to</span>
            <input
              type="date"
              value={cashierTo}
              onChange={(e) => setCashierTo(e.target.value)}
              aria-label="Cashier sales to date"
              className="h-10 px-2.5 rounded-xl border border-[var(--pos-border)] bg-[var(--pos-surface)] text-xs sm:text-sm text-[var(--pos-text)]"
            />
          </div>
        }
      />
    </div>
  );
}
