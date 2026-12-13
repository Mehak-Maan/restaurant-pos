import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import path from 'node:path';
import pg from 'pg';
import bcrypt from 'bcryptjs';
import express from 'express';
import jwt from 'jsonwebtoken';
import { config } from '../src/config.js';
import { pool } from '../src/db.js';
import ordersRouter from '../src/routes/orders.js';
import customersRouter from '../src/routes/customers.js';
import shiftsRouter from '../src/routes/shifts.js';
import settingsRouter from '../src/routes/settings.js';

function getTestDbUrl() {
  const envUrl = process.env.DATABASE_URL || config.databaseUrl;
  const u = new URL(envUrl);
  u.pathname = '/restaurant_pos_test';
  return u.toString();
}

test('Real-DB POST /orders/:id/convert-to-credit covers scenarios a-h', async () => {
  const dbUrl = getTestDbUrl();
  execFileSync('node', ['scripts/migrate.js'], {
    cwd: path.resolve(process.cwd()),
    env: { ...process.env, DATABASE_URL: dbUrl },
    encoding: 'utf8',
  });

  const testPool = new pg.Pool({ connectionString: dbUrl });
  const origQuery = pool.query.bind(pool);
  const origConnect = pool.connect.bind(pool);
  pool.query = (...args) => testPool.query(...args);
  pool.connect = (...args) => testPool.connect(...args);

  const createdOrderIds = [];
  const createdCustomerIds = [];
  const createdShiftIds = [];
  const createdUserIds = [];
  let variantId = null;
  let origPrice = null;
  let prevAllowCredit = null;
  let prevAutoPrint = null;

  const app = express();
  app.use(express.json());
  app.use('/api', settingsRouter);
  app.use('/api', customersRouter);
  app.use('/api', ordersRouter);
  app.use('/api', shiftsRouter);

  const server = await new Promise((r) => { const s = app.listen(0, '127.0.0.1', () => r(s)); });
  const baseUrl = `http://127.0.0.1:${server.address().port}/api`;

  try {
    const sRes = await testPool.query("SELECT key, value FROM settings WHERE key IN ('allow_credit', 'auto_print')");
    for (const r of sRes.rows) {
      if (r.key === 'allow_credit') prevAllowCredit = r.value;
      if (r.key === 'auto_print') prevAutoPrint = r.value;
    }

    const hash = await bcrypt.hash('TestPass123!', 10);
    const ts = Date.now();
    const uAdmin = await testPool.query(
      "INSERT INTO users (name, username, password_hash, role) VALUES ('Conv Admin', $1, $2, 'admin') RETURNING id",
      [`conv_admin_${ts}`, hash]
    );
    const uCash = await testPool.query(
      "INSERT INTO users (name, username, password_hash, role) VALUES ('Conv Cash', $1, $2, 'cashier') RETURNING id",
      [`conv_cash_${ts}`, hash]
    );
    createdUserIds.push(uAdmin.rows[0].id, uCash.rows[0].id);

    const adminToken = jwt.sign({ id: uAdmin.rows[0].id, role: 'admin', token_version: 0 }, config.jwtSecret, { expiresIn: '1h' });
    const cashToken = jwt.sign({ id: uCash.rows[0].id, role: 'cashier', token_version: 0 }, config.jwtSecret, { expiresIn: '1h' });

    const api = async (p, { method = 'GET', token = adminToken, body } = {}) => {
      const res = await fetch(`${baseUrl}${p}`, {
        method,
        headers: {
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
          ...(body ? { 'Content-Type': 'application/json' } : {}),
        },
        body: body ? JSON.stringify(body) : undefined,
      });
      return { status: res.status, data: await res.json() };
    };

    await api('/settings', { method: 'PUT', body: { allow_credit: true, auto_print: false, tax_percent: 0, service_charge_percent: 0, delivery_charge: 0 } });
    const vRow = await testPool.query('SELECT id, price FROM menu_item_variants WHERE price IS NOT NULL AND is_available = TRUE LIMIT 1');
    variantId = vRow.rows[0].id;
    origPrice = vRow.rows[0].price;
    await testPool.query('UPDATE menu_item_variants SET price = 1150 WHERE id = $1', [variantId]);

    await testPool.query("UPDATE shifts SET status = 'closed', closed_at = now() WHERE status = 'open'");
    const sh1 = await api('/shifts/open', { method: 'POST', body: { opening_cash: 500 } });
    assert.equal(sh1.status, 200);
    createdShiftIds.push(sh1.data.id);

    const cust = await api('/customers', { method: 'POST', body: { name: 'Conv Customer', phone: `0377${String(ts).slice(-7)}`, credit_limit: 2000 } });
    assert.equal(cust.status, 201);
    const cid = cust.data.id;
    createdCustomerIds.push(cid);

    const inactiveCust = await api('/customers', { method: 'POST', body: { name: 'Inactive Conv', phone: `0366${String(ts).slice(-7)}` } });
    createdCustomerIds.push(inactiveCust.data.id);
    await api(`/customers/${inactiveCust.data.id}`, { method: 'PATCH', body: { is_active: false } });

    // (a) Unpaid dine-in 1150 -> convert with customer, no advance
    const oA = await api('/orders', {
      method: 'POST',
      token: cashToken,
      body: { order_type: 'dine_in', table_no: 'T1', payment_method: null, items: [{ variant_id: variantId, qty: 1 }] },
    });
    createdOrderIds.push(oA.data.id);
    const convA = await api(`/orders/${oA.data.id}/convert-to-credit`, {
      method: 'POST',
      token: cashToken,
      body: { customer_id: cid },
    });
    assert.equal(convA.status, 200);
    assert.equal(convA.data.payment_method, 'credit');
    assert.equal(convA.data.payment_status, 'unpaid');
    assert.equal(convA.data.customer_balance_after, 1150);
    assert.equal(convA.data.customer_balance_current, 1150);
    assert.equal(convA.data.credit_paid_now, 0);
    assert.equal(convA.data.credit_paid_now_method, null);

    // (b) Convert with paid_now 1000 cash -> balance 1300 (1150 + 1150 - 1000), Z-report expectedCash +1000, creditSales +1150
    const oB = await api('/orders', {
      method: 'POST',
      token: cashToken,
      body: { order_type: 'dine_in', table_no: 'T2', payment_method: null, items: [{ variant_id: variantId, qty: 1 }] },
    });
    createdOrderIds.push(oB.data.id);
    const convB = await api(`/orders/${oB.data.id}/convert-to-credit`, {
      method: 'POST',
      token: cashToken,
      body: { customer_id: cid, paid_now: 1000, paid_now_method: 'cash' },
    });
    assert.equal(convB.status, 200);
    assert.equal(convB.data.credit_paid_now, 1000);
    assert.equal(convB.data.credit_paid_now_method, 'cash');
    assert.equal(convB.data.credit_balance_due, 150);
    assert.equal(convB.data.customer_balance_after, 1300);

    const prev1 = await api('/shifts/preview');
    assert.equal(prev1.data.summary.creditRecoveriesCash, 1000);
    assert.equal(prev1.data.summary.expectedCash, 1500); // 500 + 1000
    assert.equal(prev1.data.summary.creditSales, 2300); // 1150 + 1150

    // (c) Limit exceeded -> 400, order stays unpaid, no payment row
    const oC = await api('/orders', {
      method: 'POST',
      token: cashToken,
      body: { order_type: 'dine_in', table_no: 'T3', payment_method: null, items: [{ variant_id: variantId, qty: 1 }] },
    });
    createdOrderIds.push(oC.data.id);
    const convC = await api(`/orders/${oC.data.id}/convert-to-credit`, {
      method: 'POST',
      token: cashToken,
      body: { customer_id: cid },
    });
    assert.equal(convC.status, 400);
    const oCGet = await api(`/orders/${oC.data.id}`);
    assert.equal(oCGet.data.payment_status, 'unpaid');
    assert.equal(oCGet.data.payment_method, null);

    // (d) allow_credit OFF -> 400; already credit -> 400; inactive customer -> 400
    await api('/settings', { method: 'PUT', body: { allow_credit: false } });
    const convOff = await api(`/orders/${oC.data.id}/convert-to-credit`, { method: 'POST', body: { customer_id: cid } });
    assert.equal(convOff.status, 400);
    assert.equal(convOff.data.error, 'Udhar (credit) is turned off');
    await api('/settings', { method: 'PUT', body: { allow_credit: true } });

    const convAlready = await api(`/orders/${oA.data.id}/convert-to-credit`, { method: 'POST', body: { customer_id: cid } });
    assert.equal(convAlready.status, 400);

    const convInactive = await api(`/orders/${oC.data.id}/convert-to-credit`, { method: 'POST', body: { customer_id: inactiveCust.data.id } });
    assert.equal(convInactive.status, 400);

    // (g) unauthenticated 401, paid_now >= total 400, paid_now without method 400
    const unauth = await api(`/orders/${oC.data.id}/convert-to-credit`, { method: 'POST', token: null, body: { customer_id: cid } });
    assert.equal(unauth.status, 401);
    const badPaidEq = await api(`/orders/${oC.data.id}/convert-to-credit`, { method: 'POST', body: { customer_id: cid, paid_now: 1150, paid_now_method: 'cash' } });
    assert.equal(badPaidEq.status, 400);
    const badNoMethod = await api(`/orders/${oC.data.id}/convert-to-credit`, { method: 'POST', body: { customer_id: cid, paid_now: 100 } });
    assert.equal(badNoMethod.status, 400);

    // (f) After convert, admin cancels oB -> advance voided, credit_advance_refunded=1000, balance back to 1150
    const cancelB = await api(`/orders/${oB.data.id}/status`, { method: 'PATCH', body: { status: 'cancelled' } });
    assert.equal(cancelB.status, 200);
    assert.equal(cancelB.data.credit_advance_refunded, 1000);
    assert.equal(cancelB.data.customer_balance_current, 1150);

    // (h) Concurrency: two converts on oC at once -> only one succeeds (raise limit first)
    await api(`/customers/${cid}`, { method: 'PATCH', body: { credit_limit: 10000 } });
    const [r1, r2] = await Promise.all([
      api(`/orders/${oC.data.id}/convert-to-credit`, { method: 'POST', token: cashToken, body: { customer_id: cid } }),
      api(`/orders/${oC.data.id}/convert-to-credit`, { method: 'POST', token: cashToken, body: { customer_id: cid } }),
    ]);
    const statuses = [r1.status, r2.status].sort();
    assert.deepEqual(statuses, [200, 400]);

    // (e) Order from a closed shift -> 400
    const oClosed = await api('/orders', {
      method: 'POST',
      token: cashToken,
      body: { order_type: 'dine_in', table_no: 'T4', payment_method: null, items: [{ variant_id: variantId, qty: 1 }] },
    });
    createdOrderIds.push(oClosed.data.id);
    // Cancel oClosed? No, mark paid? No, close shift via SQL for test speed, then open sh2
    await testPool.query("UPDATE shifts SET status = 'closed', closed_at = now() WHERE id = $1", [sh1.data.id]);
    const sh2 = await api('/shifts/open', { method: 'POST', body: { opening_cash: 500 } });
    createdShiftIds.push(sh2.data.id);
    const convClosedShift = await api(`/orders/${oClosed.data.id}/convert-to-credit`, { method: 'POST', body: { customer_id: cid } });
    assert.equal(convClosedShift.status, 400);
    assert.equal(convClosedShift.data.error, 'Order belongs to a closed shift');
  } finally {
    if (variantId && origPrice !== null) {
      await testPool.query('UPDATE menu_item_variants SET price = $1 WHERE id = $2', [origPrice, variantId]);
    }
    if (createdOrderIds.length > 0) {
      await testPool.query('DELETE FROM customer_payments WHERE order_id = ANY($1::int[])', [createdOrderIds]);
      await testPool.query('DELETE FROM print_jobs WHERE order_id = ANY($1::int[])', [createdOrderIds]);
      await testPool.query('DELETE FROM order_items WHERE order_id = ANY($1::int[])', [createdOrderIds]);
      await testPool.query('DELETE FROM orders WHERE id = ANY($1::int[])', [createdOrderIds]);
    }
    if (createdCustomerIds.length > 0) {
      await testPool.query('DELETE FROM customer_payments WHERE customer_id = ANY($1::int[])', [createdCustomerIds]);
      await testPool.query('DELETE FROM customers WHERE id = ANY($1::int[])', [createdCustomerIds]);
    }
    if (createdShiftIds.length > 0) {
      await testPool.query('DELETE FROM shifts WHERE id = ANY($1::int[])', [createdShiftIds]);
    }
    if (createdUserIds.length > 0) {
      await testPool.query('DELETE FROM audit_log WHERE user_id = ANY($1::int[])', [createdUserIds]);
      await testPool.query('DELETE FROM users WHERE id = ANY($1::int[])', [createdUserIds]);
    }
    if (prevAllowCredit !== null) {
      await testPool.query("UPDATE settings SET value = $1 WHERE key = 'allow_credit'", [prevAllowCredit]);
    }
    if (prevAutoPrint !== null) {
      await testPool.query("UPDATE settings SET value = $1 WHERE key = 'auto_print'", [prevAutoPrint]);
    }
    pool.query = origQuery;
    pool.connect = origConnect;
    await new Promise((r) => server.close(r));
    await testPool.end();
  }
});
