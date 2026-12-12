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

test('Real-DB shift close blocks unpaid non-credit orders and exempts cancelled/credit orders', async () => {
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
  let createdAdminId = null;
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
    const uname = `shift_unpaid_${Date.now()}`;
    const uRow = await testPool.query(
      "INSERT INTO users (name, username, password_hash, role) VALUES ('Shift Unpaid Admin', $1, $2, 'admin') RETURNING id",
      [uname, hash]
    );
    createdAdminId = uRow.rows[0].id;
    const token = jwt.sign({ id: createdAdminId, role: 'admin', token_version: 0 }, config.jwtSecret, { expiresIn: '1h' });

    const api = async (p, { method = 'GET', body } = {}) => {
      const res = await fetch(`${baseUrl}${p}`, {
        method,
        headers: {
          Authorization: `Bearer ${token}`,
          ...(body ? { 'Content-Type': 'application/json' } : {}),
        },
        body: body ? JSON.stringify(body) : undefined,
      });
      return { status: res.status, data: await res.json() };
    };

    await api('/settings', { method: 'PUT', body: { allow_credit: true, auto_print: false, tax_percent: 0, service_charge_percent: 0, delivery_charge: 0 } });
    const vRow = await testPool.query('SELECT id FROM menu_item_variants WHERE price IS NOT NULL AND is_available = TRUE LIMIT 1');
    const variantId = vRow.rows[0].id;

    await testPool.query("UPDATE shifts SET status = 'closed', closed_at = now() WHERE status = 'open'");

    // (e) No orders -> close works as before
    const sh0 = await api('/shifts/open', { method: 'POST', body: { opening_cash: 100 } });
    assert.equal(sh0.status, 200);
    createdShiftIds.push(sh0.data.id);
    const close0 = await api('/shifts/close', { method: 'POST', body: { closing_cash: 100 } });
    assert.equal(close0.status, 200);

    // Open shift for (a)-(d)
    const sh1 = await api('/shifts/open', { method: 'POST', body: { opening_cash: 500 } });
    assert.equal(sh1.status, 200);
    createdShiftIds.push(sh1.data.id);

    // (a) Unpaid dine-in order (Pay Later: payment_method=null) -> close = 400, order_no listed, shift still open
    const o1 = await api('/orders', {
      method: 'POST',
      body: { order_type: 'dine_in', table_no: 'T1', payment_method: null, items: [{ variant_id: variantId, qty: 1 }] },
    });
    assert.equal(o1.status, 201);
    createdOrderIds.push(o1.data.id);

    const prev1 = await api('/shifts/preview');
    assert.equal(prev1.status, 200);
    assert.equal(prev1.data.unpaid_orders_count, 1);

    const closeBlocked = await api('/shifts/close', { method: 'POST', body: { closing_cash: 500 } });
    assert.equal(closeBlocked.status, 400);
    assert.equal(closeBlocked.data.error, '1 unpaid order(s) in this shift. Mark them paid or cancel them before closing.');
    assert.deepEqual(closeBlocked.data.unpaid_orders, [o1.data.order_no]);

    // (c) Cancelled unpaid order does not block
    const o2 = await api('/orders', {
      method: 'POST',
      body: { order_type: 'dine_in', table_no: 'T2', payment_method: null, items: [{ variant_id: variantId, qty: 1 }] },
    });
    createdOrderIds.push(o2.data.id);
    await api(`/orders/${o2.data.id}/status`, { method: 'PATCH', body: { status: 'cancelled' } });

    // (d) Credit (Udhar) unpaid order does not block
    const phone = `0388${String(Date.now()).slice(-7)}`;
    const cust = await api('/customers', { method: 'POST', body: { name: 'Udhar Exempt', phone } });
    createdCustomerIds.push(cust.data.id);
    const o3 = await api('/orders', {
      method: 'POST',
      body: { order_type: 'dine_in', table_no: 'T3', payment_method: 'credit', customer_id: cust.data.id, items: [{ variant_id: variantId, qty: 1 }] },
    });
    createdOrderIds.push(o3.data.id);

    // Still only o1 blocks
    const prev2 = await api('/shifts/preview');
    assert.equal(prev2.data.unpaid_orders_count, 1);

    // (b) Mark o1 paid -> close = 200
    const pay1 = await api(`/orders/${o1.data.id}/payment`, {
      method: 'PATCH',
      body: { payment_method: 'cash', payment_status: 'paid', amount_received: o1.data.total },
    });
    assert.equal(pay1.status, 200);

    const closeOk = await api('/shifts/close', { method: 'POST', body: { closing_cash: 500 + o1.data.total } });
    assert.equal(closeOk.status, 200);
  } finally {
    if (createdOrderIds.length > 0) {
      await testPool.query('DELETE FROM print_jobs WHERE order_id = ANY($1::int[])', [createdOrderIds]);
      await testPool.query('DELETE FROM order_items WHERE order_id = ANY($1::int[])', [createdOrderIds]);
      await testPool.query('DELETE FROM orders WHERE id = ANY($1::int[])', [createdOrderIds]);
    }
    if (createdCustomerIds.length > 0) {
      await testPool.query('DELETE FROM customers WHERE id = ANY($1::int[])', [createdCustomerIds]);
    }
    if (createdShiftIds.length > 0) {
      await testPool.query('DELETE FROM shifts WHERE id = ANY($1::int[])', [createdShiftIds]);
    }
    if (createdAdminId) {
      await testPool.query('DELETE FROM audit_log WHERE user_id = $1', [createdAdminId]);
      await testPool.query('DELETE FROM users WHERE id = $1', [createdAdminId]);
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
