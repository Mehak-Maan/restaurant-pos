import { Router } from 'express';
import { query } from '../db.js';
import { requireAuth, requireRole } from '../middleware/auth.js';
import {
  getKarachiToday,
  handleRouteError,
  HttpError,
  isValidDateString,
  parsePositiveInt,
  resolveDateRange,
  roundMoney,
  toNumber,
} from '../utils/helpers.js';

const router = Router();

async function getTopItems(from, to, limit = 10) {
  const { rows } = await query(
    `SELECT item_name, variant_name, SUM(qty) AS qty, SUM(amount) AS amount
     FROM v_item_sales
     WHERE day BETWEEN $1::date AND $2::date
     GROUP BY item_name, variant_name
     ORDER BY amount DESC, qty DESC, item_name ASC
     LIMIT $3`,
    [from, to, limit]
  );

  return rows.map((row) => ({
    item_name: row.item_name,
    variant_name: row.variant_name,
    qty: toNumber(row.qty),
    amount: toNumber(row.amount),
  }));
}

function escapeCsvCell(value) {
  if (value === null || value === undefined) return '';
  const str = String(value);
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

function toCsv(headers, rows) {
  const lines = [headers.map(escapeCsvCell).join(',')];
  for (const row of rows) {
    lines.push(row.map(escapeCsvCell).join(','));
  }
  // UTF-8 BOM lets Excel render Urdu script properly
  return '\uFEFF' + lines.join('\r\n') + '\r\n';
}

router.get('/reports/sales', requireAuth, requireRole('admin'), async (req, res) => {
  try {
    const { from, to } = resolveDateRange(req.query.from, req.query.to);

    const [dailySalesRes, dailyPurchasesRes, topItems] = await Promise.all([
      query(
        `SELECT to_char(day, 'YYYY-MM-DD') AS day, orders, sales
         FROM v_daily_sales
         WHERE day BETWEEN $1::date AND $2::date
         ORDER BY day ASC`,
        [from, to]
      ),
      query(
        `SELECT to_char(day, 'YYYY-MM-DD') AS day, purchases
         FROM v_daily_purchases
         WHERE day BETWEEN $1::date AND $2::date
         ORDER BY day ASC`,
        [from, to]
      ),
      getTopItems(from, to, 10),
    ]);

    return res.json({
      daily_sales: dailySalesRes.rows.map((r) => ({
        day: r.day,
        orders: toNumber(r.orders),
        sales: toNumber(r.sales),
      })),
      daily_purchases: dailyPurchasesRes.rows.map((r) => ({
        day: r.day,
        purchases: toNumber(r.purchases),
      })),
      top_items: topItems,
    });
  } catch (err) {
    return handleRouteError(res, err, 'GET /reports/sales');
  }
});

router.get('/reports/top-items', requireAuth, requireRole('admin'), async (req, res) => {
  try {
    const { from, to } = resolveDateRange(req.query.from, req.query.to);
    const limit =
      req.query.limit !== undefined && req.query.limit !== ''
        ? parsePositiveInt(req.query.limit, 'limit')
        : 10;

    if (limit > 100) {
      throw new HttpError(400, 'limit cannot exceed 100');
    }

    const items = await getTopItems(from, to, limit);
    return res.json(items);
  } catch (err) {
    return handleRouteError(res, err, 'GET /reports/top-items');
  }
});

router.get('/reports/monthly', requireAuth, requireRole('admin'), async (req, res) => {
  try {
    const { from, to } = req.query;
    const conditions = [];
    const params = [];

    if (from !== undefined && from !== '') {
      if (!isValidDateString(String(from))) {
        throw new HttpError(400, 'from must be a valid YYYY-MM-DD date');
      }
      params.push(String(from));
      conditions.push(`month >= date_trunc('month', $${params.length}::date)::date`);
    }
    if (to !== undefined && to !== '') {
      if (!isValidDateString(String(to))) {
        throw new HttpError(400, 'to must be a valid YYYY-MM-DD date');
      }
      params.push(String(to));
      conditions.push(`month <= date_trunc('month', $${params.length}::date)::date`);
    }

    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
    const { rows } = await query(
      `SELECT to_char(month, 'YYYY-MM-DD') AS month, orders, sales, purchases, expenses, profit
       FROM v_monthly_summary
       ${whereClause}
       ORDER BY month ASC`,
      params
    );

    return res.json(
      rows.map((r) => ({
        month: r.month,
        orders: toNumber(r.orders),
        sales: toNumber(r.sales),
        purchases: toNumber(r.purchases),
        expenses: toNumber(r.expenses),
        profit: toNumber(r.profit),
      }))
    );
  } catch (err) {
    return handleRouteError(res, err, 'GET /reports/monthly');
  }
});

router.get('/reports/purchase-items', requireAuth, requireRole('admin'), async (req, res) => {
  try {
    let from;
    let to;

    if (req.query.from || req.query.to) {
      ({ from, to } = resolveDateRange(req.query.from, req.query.to));
    } else if (req.query.month) {
      const monthParam = String(req.query.month);
      if (!/^\d{4}-\d{2}$/.test(monthParam) || !isValidDateString(`${monthParam}-01`)) {
        throw new HttpError(400, 'month must be in YYYY-MM format');
      }
      const [year, month] = monthParam.split('-').map(Number);
      const lastDay = new Date(Date.UTC(year, month, 0)).getUTCDate();
      from = `${monthParam}-01`;
      to = `${monthParam}-${String(lastDay).padStart(2, '0')}`;
    } else {
      ({ from, to } = resolveDateRange(undefined, undefined));
    }

    const { rows } = await query(
      `SELECT to_char(date_trunc('month', p.purchase_date)::date, 'YYYY-MM-DD') AS month,
              MIN(trim(pi.item_name)) AS item_name,
              pi.unit,
              SUM(pi.qty) AS qty,
              SUM(pi.line_total) AS amount
       FROM purchase_items pi
       JOIN purchases p ON p.id = pi.purchase_id
       WHERE p.purchase_date BETWEEN $1::date AND $2::date
       GROUP BY date_trunc('month', p.purchase_date)::date, lower(trim(pi.item_name)), pi.unit
       ORDER BY month ASC, amount DESC, item_name ASC`,
      [from, to]
    );

    return res.json(
      rows.map((r) => ({
        month: r.month,
        item_name: r.item_name,
        unit: r.unit,
        qty: toNumber(r.qty),
        amount: toNumber(r.amount),
      }))
    );
  } catch (err) {
    return handleRouteError(res, err, 'GET /reports/purchase-items');
  }
});

router.get('/reports/purchases', requireAuth, requireRole('admin'), async (req, res) => {
  try {
    const { from, to } = resolveDateRange(req.query.from, req.query.to);

    const [dailyRes, supplierRes] = await Promise.all([
      query(
        `SELECT to_char(day, 'YYYY-MM-DD') AS day, purchases
         FROM v_daily_purchases
         WHERE day BETWEEN $1::date AND $2::date
         ORDER BY day ASC`,
        [from, to]
      ),
      query(
        `SELECT p.supplier_id,
                COALESCE(s.name, 'No Supplier') AS supplier_name,
                COUNT(*)::int AS purchase_count,
                COALESCE(SUM(p.total_amount), 0) AS total_amount,
                COALESCE(SUM(p.paid_amount), 0) AS paid_amount
         FROM purchases p
         LEFT JOIN suppliers s ON s.id = p.supplier_id
         WHERE p.purchase_date BETWEEN $1::date AND $2::date
         GROUP BY p.supplier_id, s.name
         ORDER BY total_amount DESC, supplier_name ASC`,
        [from, to]
      ),
    ]);

    return res.json({
      daily: dailyRes.rows.map((r) => ({
        day: r.day,
        purchases: toNumber(r.purchases),
      })),
      by_supplier: supplierRes.rows.map((r) => ({
        supplier_id: r.supplier_id,
        supplier_name: r.supplier_name,
        purchase_count: toNumber(r.purchase_count),
        total_amount: toNumber(r.total_amount),
        paid_amount: toNumber(r.paid_amount),
      })),
    });
  } catch (err) {
    return handleRouteError(res, err, 'GET /reports/purchases');
  }
});

router.get('/reports/profit', requireAuth, requireRole('admin'), async (req, res) => {
  try {
    const { from, to } = resolveDateRange(req.query.from, req.query.to);

    const [salesRes, purchasesRes, expensesRes] = await Promise.all([
      query(
        `SELECT COALESCE(SUM(total), 0) AS sales
         FROM orders
         WHERE status <> 'cancelled'
           AND order_date BETWEEN $1::date AND $2::date`,
        [from, to]
      ),
      query(
        `SELECT COALESCE(SUM(total_amount), 0) AS purchases
         FROM purchases
         WHERE purchase_date BETWEEN $1::date AND $2::date`,
        [from, to]
      ),
      query(
        `SELECT COALESCE(SUM(amount), 0) AS expenses
         FROM expenses
         WHERE expense_date BETWEEN $1::date AND $2::date`,
        [from, to]
      ),
    ]);

    const sales = roundMoney(toNumber(salesRes.rows[0].sales));
    const purchases = roundMoney(toNumber(purchasesRes.rows[0].purchases));
    const expenses = roundMoney(toNumber(expensesRes.rows[0].expenses));
    const profit = roundMoney(sales - purchases - expenses);

    return res.json({ sales, purchases, expenses, profit });
  } catch (err) {
    return handleRouteError(res, err, 'GET /reports/profit');
  }
});

router.get('/reports/cashier-sales', requireAuth, requireRole('admin'), async (req, res) => {
  try {
    const { from, to } = resolveDateRange(req.query.from, req.query.to);

    const { rows } = await query(
      `SELECT o.created_by AS user_id,
              u.name AS cashier_name,
              COUNT(*) FILTER (WHERE o.status <> 'cancelled')::int AS orders,
              COALESCE(SUM(o.total) FILTER (WHERE o.status <> 'cancelled'), 0) AS sales,
              COUNT(*) FILTER (WHERE o.status = 'cancelled')::int AS cancelled
       FROM orders o
       LEFT JOIN users u ON u.id = o.created_by
       WHERE o.order_date BETWEEN $1::date AND $2::date
       GROUP BY o.created_by, u.name
       ORDER BY sales DESC, orders DESC, cashier_name ASC`,
      [from, to]
    );

    return res.json(
      rows.map((r) => ({
        user_id: r.user_id === null ? null : toNumber(r.user_id),
        cashier_name: r.cashier_name ?? null,
        orders: toNumber(r.orders),
        sales: roundMoney(toNumber(r.sales)),
        cancelled: toNumber(r.cancelled),
      }))
    );
  } catch (err) {
    return handleRouteError(res, err, 'GET /reports/cashier-sales');
  }
});

router.get('/reports/export', requireAuth, requireRole('admin'), async (req, res) => {
  try {
    const type = String(req.query.type || '');
    if (!['sales', 'purchases', 'expenses'].includes(type)) {
      throw new HttpError(400, 'type must be one of: sales, purchases, expenses');
    }

    const { from, to } = resolveDateRange(req.query.from, req.query.to);

    let csv;
    if (type === 'sales') {
      const { rows } = await query(
        `SELECT to_char(order_date, 'YYYY-MM-DD') AS order_date, order_no, order_type,
                status, subtotal, discount, tax_amount, service_charge, delivery_charge,
                total, payment_method, payment_status, customer_name
         FROM orders
         WHERE status <> 'cancelled'
           AND order_date BETWEEN $1::date AND $2::date
         ORDER BY order_date ASC, order_no ASC`,
        [from, to]
      );
      csv = toCsv(
        [
          'order_date',
          'order_no',
          'order_type',
          'status',
          'subtotal',
          'discount',
          'tax_amount',
          'service_charge',
          'delivery_charge',
          'total',
          'payment_method',
          'payment_status',
          'customer_name',
        ],
        rows.map((r) => [
          r.order_date,
          r.order_no,
          r.order_type,
          r.status,
          r.subtotal,
          r.discount,
          r.tax_amount,
          r.service_charge,
          r.delivery_charge,
          r.total,
          r.payment_method,
          r.payment_status,
          r.customer_name,
        ])
      );
    } else if (type === 'purchases') {
      const { rows } = await query(
        `SELECT to_char(p.purchase_date, 'YYYY-MM-DD') AS purchase_date,
                COALESCE(s.name, '') AS supplier_name,
                p.total_amount, p.paid_amount, p.notes
         FROM purchases p
         LEFT JOIN suppliers s ON s.id = p.supplier_id
         WHERE p.purchase_date BETWEEN $1::date AND $2::date
         ORDER BY p.purchase_date ASC, p.id ASC`,
        [from, to]
      );
      csv = toCsv(
        ['purchase_date', 'supplier_name', 'total_amount', 'paid_amount', 'notes'],
        rows.map((r) => [
          r.purchase_date,
          r.supplier_name,
          r.total_amount,
          r.paid_amount,
          r.notes,
        ])
      );
    } else {
      const { rows } = await query(
        `SELECT to_char(expense_date, 'YYYY-MM-DD') AS expense_date,
                title, amount, notes
         FROM expenses
         WHERE expense_date BETWEEN $1::date AND $2::date
         ORDER BY expense_date ASC, id ASC`,
        [from, to]
      );
      csv = toCsv(
        ['expense_date', 'title', 'amount', 'notes'],
        rows.map((r) => [r.expense_date, r.title, r.amount, r.notes])
      );
    }

    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="${type}-${from}-to-${to}.csv"`
    );
    return res.send(Buffer.from(csv, 'utf8'));
  } catch (err) {
    return handleRouteError(res, err, 'GET /reports/export');
  }
});

export default router;
