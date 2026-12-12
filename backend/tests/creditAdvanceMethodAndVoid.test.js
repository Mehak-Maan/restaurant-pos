import test from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import { createCustomersRouter } from '../src/routes/customers.js';
import { loadFullOrders } from '../src/services/orders.js';

test('POST /customers/payments/:id/void blocks order-linked advances with exact 400 message while allowing standalone recovery void', async () => {
  const payments = new Map([
    [1, { id: 1, customer_id: 1, order_id: 42, amount: '200.00', method: 'cash', note: 'Paid at order #7', shift_id: 10, created_by: 2, created_at: '2026-12-12T10:00:00Z', voided_at: null, voided_by: null }],
    [2, { id: 2, customer_id: 1, order_id: null, amount: '300.00', method: 'cash', note: 'Recovery', shift_id: 10, created_by: 2, created_at: '2026-12-12T10:05:00Z', voided_at: null, voided_by: null }],
  ]);

  const client = {
    async query(sql, params = []) {
      const text = String(sql).trim();
      if (text.includes('FROM customer_payments') && text.includes('FOR UPDATE')) {
        const p = payments.get(params[0]);
        return { rows: p ? [{ ...p }] : [] };
      }
      if (text.includes('SELECT order_no FROM orders WHERE id = $1')) {
        return { rows: params[0] === 42 ? [{ order_no: 7 }] : [] };
      }
      if (text.includes("SELECT id FROM shifts WHERE status = 'open'")) {
        return { rows: [{ id: 10 }] };
      }
      if (text.startsWith('UPDATE customer_payments')) {
        const p = payments.get(params[1]);
        p.voided_at = '2026-12-12T10:10:00Z';
        p.voided_by = params[0];
        return { rows: [{ ...p }] };
      }
      return { rows: [] };
    },
  };

  const router = createCustomersRouter({
    withTransactionFn: async (fn) => fn(client),
    getCustomerBalanceSummaryFn: async () => ({ credit_orders_total: 1000, payments_total: 200, balance: 800 }),
    writeAuditLogFn: async () => {},
    requireAuthMw: (req, _res, next) => {
      req.user = { id: req.headers['x-role'] === 'admin' ? 1 : 2, role: req.headers['x-role'] || 'cashier' };
      next();
    },
    requireRoleMw: (...roles) => (req, res, next) => {
      if (!roles.includes(req.user.role)) return res.status(403).json({ error: 'Forbidden' });
      return next();
    },
  });

  const app = express();
  app.use(express.json());
  app.use('/api', router);

  const server = await new Promise((r) => { const s = app.listen(0, '127.0.0.1', () => r(s)); });
  const baseUrl = `http://127.0.0.1:${server.address().port}/api`;

  try {
    // Cashier -> 403
    let res = await fetch(`${baseUrl}/customers/payments/1/void`, { method: 'POST', headers: { 'x-role': 'cashier' } });
    assert.equal(res.status, 403);

    // Admin voiding order-linked advance -> 400 exact message
    res = await fetch(`${baseUrl}/customers/payments/1/void`, { method: 'POST', headers: { 'x-role': 'admin' } });
    assert.equal(res.status, 400);
    assert.equal((await res.json()).error, 'This payment was taken with order #7. Cancel the order to refund it.');

    // Admin voiding standalone recovery -> 200
    res = await fetch(`${baseUrl}/customers/payments/2/void`, { method: 'POST', headers: { 'x-role': 'admin' } });
    assert.equal(res.status, 200);
    assert.equal((await res.json()).balance_after, 800);
  } finally {
    await new Promise((r) => server.close(r));
  }
});

test('loadFullOrders populates credit_paid_now_method for cash/card/online advances and null otherwise', async () => {
  const client = {
    async query(sql) {
      const text = String(sql).trim();
      if (text.includes('FROM orders o')) {
        return {
          rows: [
            { id: 1, order_date: '2026-12-12', order_no: 1, serial_no: 1, order_type: 'dine_in', table_no: '1', customer_id: 1, customer_name: 'Ali', customer_phone: null, delivery_address: null, status: 'placed', subtotal: '500', discount: '0', tax_percent: '0', tax_amount: '0', service_charge: '0', delivery_charge: '0', total: '500', payment_method: 'credit', payment_status: 'unpaid', amount_received: null, customer_balance_after: '300', notes: null, cancellation_reason: null, cancelled_at: null, cancelled_shift_id: null, shift_id: 1, created_by: 1, cashier_name: 'A', created_at: '2026-12-12T10:00:00Z' },
            { id: 2, order_date: '2026-12-12', order_no: 2, serial_no: 2, order_type: 'dine_in', table_no: '2', customer_id: 1, customer_name: 'Ali', customer_phone: null, delivery_address: null, status: 'placed', subtotal: '500', discount: '0', tax_percent: '0', tax_amount: '0', service_charge: '0', delivery_charge: '0', total: '500', payment_method: 'credit', payment_status: 'unpaid', amount_received: null, customer_balance_after: '800', notes: null, cancellation_reason: null, cancelled_at: null, cancelled_shift_id: null, shift_id: 1, created_by: 1, cashier_name: 'A', created_at: '2026-12-12T10:01:00Z' },
            { id: 3, order_date: '2026-12-12', order_no: 3, serial_no: 3, order_type: 'dine_in', table_no: '3', customer_id: null, customer_name: null, customer_phone: null, delivery_address: null, status: 'placed', subtotal: '500', discount: '0', tax_percent: '0', tax_amount: '0', service_charge: '0', delivery_charge: '0', total: '500', payment_method: 'cash', payment_status: 'paid', amount_received: '500', customer_balance_after: null, notes: null, cancellation_reason: null, cancelled_at: null, cancelled_shift_id: null, shift_id: 1, created_by: 1, cashier_name: 'A', created_at: '2026-12-12T10:02:00Z' },
          ],
        };
      }
      if (text.includes('FROM customer_payments') && text.includes('GROUP BY order_id')) {
        return { rows: [{ order_id: 1, paid_now: '200.00', paid_now_method: 'online' }] };
      }
      if (text.includes('FROM customers c')) {
        return { rows: [{ id: 1, balance: '800.00' }] };
      }
      return { rows: [] };
    },
  };

  const list = await loadFullOrders(client, [1, 2, 3]);
  assert.equal(list[0].credit_paid_now, 200);
  assert.equal(list[0].credit_paid_now_method, 'online');
  assert.equal(list[1].credit_paid_now, 0);
  assert.equal(list[1].credit_paid_now_method, null);
  assert.equal(list[2].credit_paid_now, 0);
  assert.equal(list[2].credit_paid_now_method, null);
});
