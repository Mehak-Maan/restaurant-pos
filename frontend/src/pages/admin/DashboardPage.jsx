import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Flame,
  Receipt,
  ShoppingBag,
  TrendingUp,
  Wallet,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { api, getLocalDateString } from '../../api';
import {
  Button,
  Card,
  CashierSalesCard,
  ErrorBanner,
  LoadingSkeleton,
  PageHeader,
  formatMonthLabel,
  formatRs,
} from '../../components';

export default function DashboardPage() {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [todayOrders, setTodayOrders] = useState([]);
  const [cashierSales, setCashierSales] = useState([]);
  const [salesReport, setSalesReport] = useState(null);
  const [monthly, setMonthly] = useState([]);

  const today = getLocalDateString();
  const sevenDaysAgo = useMemo(() => {
    const d = new Date();
    d.setDate(d.getDate() - 6);
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  }, []);
  const currentMonthPrefix = today.slice(0, 7);

  const loadData = useCallback(async () => {
    try {
      setLoading(true);
      setError('');
      const [ordersRes, cashierRes, salesRes, monthlyRes] = await Promise.all([
        api.getOrders({ date: today }),
        api.getCashierSalesReport({ from: today, to: today }),
        api.getSalesReport({ from: sevenDaysAgo, to: today }),
        api.getMonthlyReport(),
      ]);
      setTodayOrders(Array.isArray(ordersRes) ? ordersRes : []);
      setCashierSales(Array.isArray(cashierRes) ? cashierRes : []);
      setSalesReport(salesRes || null);
      setMonthly(Array.isArray(monthlyRes) ? monthlyRes : []);
    } catch (err) {
      setError(err.message || 'Failed to load dashboard data');
    } finally {
      setLoading(false);
    }
  }, [today, sevenDaysAgo]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const todayStats = useMemo(() => {
    const active = todayOrders.filter((o) => o.status !== 'cancelled');
    const sales = active.reduce((sum, o) => sum + Number(o.total || 0), 0);
    return { count: active.length, sales };
  }, [todayOrders]);

  const currentMonthRow = useMemo(() => {
    const exact = monthly.find((m) =>
      String(m.month || '').startsWith(currentMonthPrefix)
    );
    if (exact) return exact;
    return monthly.length > 0 ? monthly[monthly.length - 1] : null;
  }, [monthly, currentMonthPrefix]);

  const last7Days = useMemo(() => {
    const list = salesReport?.daily_sales || [];
    return list.slice(-7);
  }, [salesReport]);

  const maxDailySales = useMemo(() => {
    if (last7Days.length === 0) return 1;
    return Math.max(1, ...last7Days.map((d) => Number(d.sales || 0)));
  }, [last7Days]);

  const topItems = useMemo(() => {
    return (salesReport?.top_items || []).slice(0, 5);
  }, [salesReport]);

  if (loading) {
    return (
      <div>
        <PageHeader title="Dashboard" subtitle="Overview of sales, purchases and expenses" />
        <LoadingSkeleton rows={5} />
      </div>
    );
  }

  const monthSales = Number(currentMonthRow?.sales || 0);
  const monthPurchases = Number(currentMonthRow?.purchases || 0);
  const monthExpenses = Number(currentMonthRow?.expenses || 0);
  const monthProfit =
    currentMonthRow?.profit !== undefined
      ? Number(currentMonthRow.profit)
      : monthSales - monthPurchases - monthExpenses;
  const monthMax = Math.max(1, monthSales, monthPurchases + monthExpenses);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Dashboard"
        subtitle={`Overview for ${today}`}
        actions={
          <>
            <Link to="/admin/purchases">
              <Button variant="secondary" size="md">
                + Record Purchase
              </Button>
            </Link>
            <Link to="/admin/reports">
              <Button variant="primary" size="md">
                Monthly Report
              </Button>
            </Link>
          </>
        }
      />

      <ErrorBanner message={error} onRetry={loadData} />

      {/* Top KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="rounded-2xl border border-[var(--pos-border)] bg-[var(--pos-card)] p-4 shadow-sm">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-bold uppercase tracking-wider text-[var(--pos-muted)]">
              Today&apos;s Sales
            </span>
            <span className="w-9 h-9 rounded-xl bg-orange-100 dark:bg-orange-950/60 text-[#EA580C] flex items-center justify-center">
              <TrendingUp className="w-4 h-4" />
            </span>
          </div>
          <p className="text-2xl font-extrabold text-[#EA580C] mt-2">
            {formatRs(todayStats.sales)}
          </p>
          <p className="text-xs text-[var(--pos-muted)] mt-1">
            {todayStats.count} active {todayStats.count === 1 ? 'order' : 'orders'} today ({today})
          </p>
        </div>

        <div className="rounded-2xl border border-[var(--pos-border)] bg-[var(--pos-card)] p-4 shadow-sm">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-bold uppercase tracking-wider text-[var(--pos-muted)]">
              Month Sales
            </span>
            <span className="w-9 h-9 rounded-xl bg-emerald-100 dark:bg-emerald-950/60 text-[#16A34A] flex items-center justify-center">
              <Receipt className="w-4 h-4" />
            </span>
          </div>
          <p className="text-2xl font-extrabold text-[var(--pos-text)] mt-2">
            {formatRs(monthSales)}
          </p>
          <p className="text-xs text-[var(--pos-muted)] mt-1">
            {currentMonthRow ? `${formatMonthLabel(currentMonthRow.month)} · ${currentMonthRow.orders} orders` : 'No monthly data'}
          </p>
        </div>

        <div className="rounded-2xl border border-[var(--pos-border)] bg-[var(--pos-card)] p-4 shadow-sm">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-bold uppercase tracking-wider text-[var(--pos-muted)]">
              Month Purchases
            </span>
            <span className="w-9 h-9 rounded-xl bg-slate-100 dark:bg-slate-800 text-[var(--pos-text)] flex items-center justify-center">
              <ShoppingBag className="w-4 h-4" />
            </span>
          </div>
          <p className="text-2xl font-extrabold text-[var(--pos-text)] mt-2">
            {formatRs(monthPurchases)}
          </p>
          <p className="text-xs text-[var(--pos-muted)] mt-1">
            Raw ingredients &amp; stock
          </p>
        </div>

        <div className="rounded-2xl border border-[var(--pos-border)] bg-[var(--pos-card)] p-4 shadow-sm">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-bold uppercase tracking-wider text-[var(--pos-muted)]">
              Month Expenses
            </span>
            <span className="w-9 h-9 rounded-xl bg-amber-100 dark:bg-amber-950/60 text-[#D97706] flex items-center justify-center">
              <Wallet className="w-4 h-4" />
            </span>
          </div>
          <p className="text-2xl font-extrabold text-[var(--pos-text)] mt-2">
            {formatRs(monthExpenses)}
          </p>
          <p
            className={`text-xs font-bold mt-1 ${
              monthProfit >= 0
                ? 'text-[#16A34A] dark:text-emerald-400'
                : 'text-[#DC2626] dark:text-red-400'
            }`}
          >
            Net profit: {formatRs(monthProfit)}
          </p>
        </div>
      </div>

      {/* This Month Comparison Bar */}
      {currentMonthRow && (
        <Card
          title={`This Month Breakdown (${formatMonthLabel(currentMonthRow.month)})`}
          subtitle="Sales compared against purchases and operating expenses"
        >
          <div className="space-y-3">
            <div>
              <div className="flex justify-between text-xs font-semibold mb-1">
                <span className="text-[var(--pos-text)]">Sales</span>
                <span className="text-[#EA580C] font-bold">{formatRs(monthSales)}</span>
              </div>
              <div className="h-3 rounded-full bg-[var(--pos-surface)] overflow-hidden">
                <div
                  className="h-full rounded-full bg-[#EA580C] transition-all duration-300"
                  style={{ width: `${Math.round((monthSales / monthMax) * 100)}%` }}
                />
              </div>
            </div>

            <div>
              <div className="flex justify-between text-xs font-semibold mb-1">
                <span className="text-[var(--pos-text)]">Purchases</span>
                <span className="text-[var(--pos-text)] font-bold">{formatRs(monthPurchases)}</span>
              </div>
              <div className="h-3 rounded-full bg-[var(--pos-surface)] overflow-hidden">
                <div
                  className="h-full rounded-full bg-[#0F172A] dark:bg-slate-400 transition-all duration-300"
                  style={{ width: `${Math.round((monthPurchases / monthMax) * 100)}%` }}
                />
              </div>
            </div>

            <div>
              <div className="flex justify-between text-xs font-semibold mb-1">
                <span className="text-[var(--pos-text)]">Expenses</span>
                <span className="text-[#D97706] font-bold">{formatRs(monthExpenses)}</span>
              </div>
              <div className="h-3 rounded-full bg-[var(--pos-surface)] overflow-hidden">
                <div
                  className="h-full rounded-full bg-[#D97706] transition-all duration-300"
                  style={{ width: `${Math.round((monthExpenses / monthMax) * 100)}%` }}
                />
              </div>
            </div>
          </div>
        </Card>
      )}

      {/* Charts & Top Items */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        <Card
          className="lg:col-span-2"
          title="Last 7 Days Sales"
          subtitle="Daily revenue in PKR"
        >
          {last7Days.length === 0 ? (
            <p className="text-sm text-[var(--pos-muted)] py-8 text-center">
              No daily sales data available yet.
            </p>
          ) : (
            <div className="pt-2">
              <div className="grid grid-cols-7 gap-2 sm:gap-3 items-end h-56">
                {last7Days.map((day) => {
                  const val = Number(day.sales || 0);
                  const pct = Math.max(6, Math.round((val / maxDailySales) * 100));
                  const shortDate = String(day.day || '').slice(5);
                  return (
                    <div
                      key={day.day}
                      className="flex flex-col items-center justify-end h-full gap-1.5 min-w-0"
                    >
                      <span className="text-[10px] sm:text-xs font-bold text-[var(--pos-text)] truncate max-w-full">
                        {val >= 1000 ? `${(val / 1000).toFixed(1)}k` : val}
                      </span>
                      <div className="w-full max-w-[44px] flex-1 flex items-end">
                        <div
                          title={`${day.day}: ${formatRs(val)} (${day.orders} orders)`}
                          className="w-full rounded-t-xl bg-[#EA580C] hover:bg-[#C2410C] transition-all duration-300"
                          style={{ height: `${pct}%` }}
                        />
                      </div>
                      <div className="text-center">
                        <p className="text-[11px] font-semibold text-[var(--pos-text)]">
                          {shortDate}
                        </p>
                        <p className="text-[10px] text-[var(--pos-muted)]">
                          {day.orders} ord
                        </p>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </Card>

        <Card
          title="Top 5 Selling Items"
          subtitle="By revenue & quantity"
          action={<Flame className="w-4 h-4 text-[#EA580C]" />}
        >
          {topItems.length === 0 ? (
            <p className="text-sm text-[var(--pos-muted)] py-8 text-center">
              No item sales data yet.
            </p>
          ) : (
            <div className="space-y-3">
              {topItems.map((item, idx) => (
                <div
                  key={`${item.item_name}-${item.variant_name || idx}`}
                  className="flex items-center justify-between gap-3 p-2.5 rounded-xl bg-[var(--pos-surface)] border border-[var(--pos-border)]"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span className="w-7 h-7 rounded-lg bg-[#EA580C] text-white text-xs font-extrabold flex items-center justify-center shrink-0">
                      {idx + 1}
                    </span>
                    <div className="min-w-0">
                      <p className="text-sm font-bold text-[var(--pos-text)] truncate">
                        {item.item_name}
                      </p>
                      <p className="text-xs text-[var(--pos-muted)]">
                        {item.variant_name ? `${item.variant_name} · ` : ''}
                        {item.qty} sold
                      </p>
                    </div>
                  </div>
                  <span className="text-sm font-extrabold text-[#EA580C] whitespace-nowrap">
                    {formatRs(item.amount)}
                  </span>
                </div>
              ))}
            </div>
          )}
        </Card>
      </div>

      {/* Sales by Cashier (Today) */}
      <CashierSalesCard
        title={`Sales by Cashier (Today · ${today})`}
        subtitle="Today's orders and revenue per cashier (cancelled excluded from sales)"
        data={cashierSales}
      />
    </div>
  );
}
