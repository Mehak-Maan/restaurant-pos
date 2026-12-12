import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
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

test('Real-DB credit order cancel voids linked paid_now advance (same-shift, cross-shift, no-advance, non-credit, double-cancel)', async () => {
  const dbUrl = getTestDbUrl();
  // Ensure restaurant_pos_test has all migrations (001-016)
  execFileSync('node', ['scripts/migrate.js'], {
    cwd: path.resolve(process.cwd()),
    env: { ...process.env, DATABASE_URL: dbUrl },
    encoding: 'utf8',
  });

  // Point the shared pool? No, pool is already created from config.databaseUrl;
  // use a dedicated test server only if config.databaseUrl points to restaurant_pos_test,
  // OR swap pool.query/pool.connect to a dedicated Pool for restaurant_pos_test.
  const testPool = new pg.Pool({ connectionString: dbUrl });
  const origQuery = pool.query.bind(pool);
  const origConnect = pool.connect.bind(pool);
  pool.query = (...args) => testPool.query(...args);
  pool.connect = (...args) => testPool.connect(...args);

  const createdCustomerIds = [];
  const createdOrderIds = [];
  const createdShiftIds = [];
  let createdAdminId = null;
  let createdVariantId = null;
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
    // Save & set settings
    const sRes = await testPool.query("SELECT key, value FROM settings WHERE key IN ('allow_credit', 'auto_print')");
    for (const r of sRes.rows) {
      if (r.key === 'allow_credit') prevAllowCredit = r.value;
      if (r.key === 'auto_print') prevAutoPrint = r.value;
    }

    const hash = await bcrypt.hash('TestPass123!', 10);
    const uname = `realdb_admin_${Date.now()}`;
    const uRow = await testPool.query(
      "INSERT INTO users (name, username, password_hash, role) VALUES ('RealDB Admin', $1, $2, 'admin') RETURNING id",
      [uname, hash]
    );
    createdAdminId = uRow.rows[0].id;
    const adminToken = jwt.sign({ id: createdAdminId, role: 'admin', token_version: 0 }, config.jwtSecret, { expiresIn: '1h' });

    const api = async (p, { method = 'GET', body } = {}) => {
      const res = await fetch(`${baseUrl}${p}`, {
        method,
        headers: {
          Authorization: `Bearer ${adminToken}`,
          ...(body ? { 'Content-Type': 'application/json' } : {}),
        },
        body: body ? JSON.stringify(body) : undefined,
      });
      return { status: res.status, data: await res.json() };
    };

    await api('/settings', { method: 'PUT', body: { allow_credit: true, auto_print: false, tax_percent: 0, service_charge_percent: 0, delivery_charge: 0 } });

    // Ensure a variant priced at 1150 exists (or use an existing priced variant)
    const vRow = await testPool.query('SELECT id, price FROM menu_item_variants WHERE price IS NOT NULL AND is_available = TRUE LIMIT 1');
    createdVariantId = vRow.rows[0].id;
    const origPrice = vRow.rows[0].price;
    await testPool.query('UPDATE menu_item_variants SET price = 1150 WHERE id = $1', [createdVariantId]);

    try {
      // Close any existing open shift in restaurant_pos_test before starting
      await testPool.query("UPDATE shifts SET status = 'closed', closed_at = now() WHERE status = 'open'");

      // Open Shift A
      const shA = await api('/shifts/open', { method: 'POST', body: { opening_cash: 500 } });
      assert.equal(shA.status, 200);
      createdShiftIds.push(shA.data.id);

      const phone = `0399${String(Date.now()).slice(-7)}`;
      const cust = await api('/customers', { method: 'POST', body: { name: 'RealDB Udhar', phone, credit_limit: 5000 } });
      assert.equal(cust.status, 201);
      const cid = cust.data.id;
      createdCustomerIds.push(cid);

      // (a) Same shift: credit order total 1150, paid_now 1000 cash -> admin cancel -> payment voided, credit_advance_refunded=1000, balance=0
      const o1 = await api('/orders', {
        method: 'POST',
        body: { order_type: 'dine_in', table_no: 'T1', payment_method: 'credit', customer_id: cid, paid_now: 1000, paid_now_method: 'cash', items: [{ variant_id: createdVariantId, qty: 1 }] },
      });
      assert.equal(o1.status, 201);
      createdOrderIds.push(o1.data.id);

      const c1 = await api(`/orders/${o1.data.id}/status`, { method: 'PATCH', body: { status: 'cancelled', reason: 'Same shift cancel' } });
      assert.equal(c1.status, 200);
      assert.equal(c1.data.credit_advance_refunded, 1000);
      assert.equal(c1.data.customer_balance_current, 0);

      const p1Rows = await testPool.query('SELECT voided_at FROM customer_payments WHERE order_id = $1', [o1.data.id]);
      assert.ok(p1Rows.rows[0].voided_at !== null);

      const stmt1 = await api(`/customers/${cid}`);
      assert.equal(stmt1.data.balance, 0);

      // (b) Cross shift: advance 1000 cash in Shift A, close Shift A, cancel in Shift B
      const o2 = await api('/orders', {
        method: 'POST',
        body: { order_type: 'dine_in', table_no: 'T2', payment_method: 'credit', customer_id: cid, paid_now: 1000, paid_now_method: 'cash', items: [{ variant_id: createdVariantId, qty: 1 }] },
      });
      assert.equal(o2.status, 201);
      createdOrderIds.push(o2.data.id);

      const prevA = await api('/shifts/preview');
      const closeA = await api('/shifts/close', { method: 'POST', body: { actual_cash: prevA.data.summary.expectedCash } });
      assert.equal(closeA.status, 200);
      assert.equal(closeA.data.summary.creditRecoveriesCash, 1000);

      const shB = await api('/shifts/open', { method: 'POST', body: { opening_cash: 2000 } });
      assert.equal(shB.status, 200);
      createdShiftIds.push(shB.data.id);

      const c2 = await api(`/orders/${o2.data.id}/status`, { method: 'PATCH', body: { status: 'cancelled', reason: 'Cross shift cancel' } });
      assert.equal(c2.status, 200);
      assert.equal(c2.data.credit_advance_refunded, 1000);

      const prevB = await api('/shifts/preview');
      assert.equal(prevB.data.summary.cashRefunds, 1000);
      assert.equal(prevB.data.summary.expectedCash, 1000); // 2000 - 1000

      // (c) Credit order WITHOUT advance -> cancel -> credit_advance_refunded = 0, balance back to 0
      const o3 = await api('/orders', {
        method: 'POST',
        body: { order_type: 'dine_in', table_no: 'T3', payment_method: 'credit', customer_id: cid, items: [{ variant_id: createdVariantId, qty: 1 }] },
      });
      assert.equal(o3.status, 201);
      createdOrderIds.push(o3.data.id);

      const c3 = await api(`/orders/${o3.data.id}/status`, { method: 'PATCH', body: { status: 'cancelled' } });
      assert.equal(c3.status, 200);
      assert.equal(c3.data.credit_advance_refunded, 0);
      assert.equal(c3.data.customer_balance_current, 0);

      // (d) Non-credit paid cash order cancel -> was_paid true
      const o4 = await api('/orders', {
        method: 'POST',
        body: { order_type: 'dine_in', table_no: 'T4', payment_method: 'cash', amount_received: 1200, items: [{ variant_id: createdVariantId, qty: 1 }] },
      });
      assert.equal(o4.status, 201);
      createdOrderIds.push(o4.data.id);

      const c4 = await api(`/orders/${o4.data.id}/status`, { method: 'PATCH', body: { status: 'cancelled' } });
      assert.equal(c4.status, 200);
      assert.equal(c4.data.was_paid, true);

      // (e) Cancel twice -> 400 "Cancelled order cannot be changed"
      const c4Again = await api(`/orders/${o4.data.id}/status`, { method: 'PATCH', body: { status: 'cancelled' } });
      assert.equal(c4Again.status, 400);
      assert.equal(c4Again.data.error, 'Cancelled order cannot be changed');
    } finally {
      await testPool.query('UPDATE menu_item_variants SET price = $1 WHERE id = $2', [origPrice, createdVariantId]);
    }
  } finally {
    // Cleanup test rows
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
