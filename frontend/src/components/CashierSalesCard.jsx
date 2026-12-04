import Card from './Card.jsx';
import Table from './Table.jsx';
import { formatRs } from './format.js';

export default function CashierSalesCard({
  title = 'Sales by Cashier',
  subtitle = 'Cancelled orders excluded from sales',
  data = [],
  loading = false,
  action,
}) {
  const maxSales = Math.max(1, ...data.map((r) => Number(r.sales || 0)));
  const totals = data.reduce(
    (acc, r) => ({
      orders: acc.orders + Number(r.orders || 0),
      cancelled: acc.cancelled + Number(r.cancelled || 0),
      sales: acc.sales + Number(r.sales || 0),
    }),
    { orders: 0, cancelled: 0, sales: 0 }
  );

  return (
    <Card title={title} subtitle={subtitle} action={action} bodyClassName="p-0">
      {loading ? (
        <div className="p-6 text-sm text-[var(--pos-muted)]">
          Loading cashier sales...
        </div>
      ) : (
        <Table
          keyField="cashier_name"
          columns={[
            {
              key: 'cashier_name',
              label: 'Cashier',
              render: (row) => (
                <span className="font-bold">{row.cashier_name || 'Unassigned'}</span>
              ),
            },
            {
              key: 'orders',
              label: 'Orders',
              align: 'right',
              nowrap: true,
            },
            {
              key: 'cancelled',
              label: 'Cancelled',
              align: 'right',
              nowrap: true,
              render: (row) => (
                <span
                  className={
                    Number(row.cancelled || 0) > 0
                      ? 'text-[#DC2626] dark:text-red-400 font-semibold'
                      : 'text-[var(--pos-muted)]'
                  }
                >
                  {row.cancelled || 0}
                </span>
              ),
            },
            {
              key: 'bar',
              label: 'Share',
              render: (row) => {
                const pct = Math.max(
                  4,
                  Math.round((Number(row.sales || 0) / maxSales) * 100)
                );
                return (
                  <div className="w-28 sm:w-40 h-2.5 rounded-full bg-[var(--pos-surface)] overflow-hidden">
                    <div
                      className="h-full rounded-full bg-[#EA580C] transition-all duration-300"
                      style={{ width: `${Number(row.sales || 0) > 0 ? pct : 0}%` }}
                    />
                  </div>
                );
              },
            },
            {
              key: 'sales',
              label: 'Sales',
              align: 'right',
              nowrap: true,
              render: (row) => (
                <span className="font-extrabold text-[#EA580C]">
                  {formatRs(row.sales)}
                </span>
              ),
            },
          ]}
          data={data}
          emptyTitle="No cashier sales found"
          emptyDescription="No orders were placed in this date range."
          footerRow={
            data.length > 0 && (
              <tr>
                <td className="px-4 py-3 text-[var(--pos-muted)]">Total</td>
                <td className="px-4 py-3 text-right">{totals.orders}</td>
                <td className="px-4 py-3 text-right">{totals.cancelled}</td>
                <td className="px-4 py-3" />
                <td className="px-4 py-3 text-right text-[#EA580C]">
                  {formatRs(totals.sales)}
                </td>
              </tr>
            )
          }
        />
      )}
    </Card>
  );
}
