import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import path from 'node:path';

const BACKEND_DIR = path.resolve(process.cwd());

function renderAtWidth(width) {
  const script = `
    import { SLIP_WIDTH } from './src/printing/templates/format.js';
    import { buildReceipt } from './src/printing/templates/receipt.js';
    import { buildKitchenTicket } from './src/printing/templates/kitchenTicket.js';
    import { buildCancelSlip } from './src/printing/templates/cancelSlip.js';
    import { buildZReport } from './src/printing/templates/zReport.js';

    const creditOrder = {
      order_no: 15,
      order_date: '2026-12-13',
      created_at: '2026-12-13T18:00:00Z',
      order_type: 'dine_in',
      table_no: 'T4',
      payment_method: 'credit',
      payment_status: 'unpaid',
      customer_name: 'Omar Farooq',
      credit_paid_now: 200,
      credit_paid_now_method: 'cash',
      credit_balance_due: 950,
      customer_balance_after: 1234567.5,
      subtotal: 1150,
      discount: 0,
      tax_amount: 0,
      service_charge: 0,
      delivery_charge: 0,
      total: 1150,
      items: [
        { item_name: 'Special Chicken Makhni Handi Full', variant_name: 'Full', qty: 1, unit_price: 1150, line_total: 1150 },
      ],
    };
    const settings = { restaurant_name: 'Khan Dera Restaurant & Fast Food', phone: '0300-1234567' };
    const receipt = buildReceipt(creditOrder, settings);
    const kitchen = buildKitchenTicket(creditOrder, settings);
    const cancel = buildCancelSlip({ ...creditOrder, cancellation_reason: 'Customer changed order' }, settings);
    const zReport = buildZReport({
      closed_at: '2026-12-13T22:00:00Z',
      closed_by_name: 'Admin',
      opening_cash: 1000,
      closing_cash: 2200,
      orders_count: 3,
      cancelled_count: 1,
      sales_total: 2500,
      cash_sales_gross: 1500,
      card_sales: 0,
      online_sales: 0,
      credit_sales: 1000,
      credit_recoveries_cash: 200,
      credit_recoveries_card: 0,
      credit_recoveries_online: 0,
      cash_refunds: 500,
      card_refunds: 0,
      online_refunds: 0,
      expected_cash: 1200,
      variance: 1000,
    }, settings);

    console.log(JSON.stringify({ SLIP_WIDTH, receipt, kitchen, cancel, zReport }));
  `;

  const out = execFileSync('node', ['--input-type=module', '-e', script], {
    cwd: BACKEND_DIR,
    env: { ...process.env, SLIP_WIDTH: String(width) },
    encoding: 'utf8',
  });
  return JSON.parse(out);
}

test('SLIP_WIDTH 24, 32, 42, 48, 64 render all slips within width and never cut amounts', () => {
  for (const w of [24, 32, 42, 48, 64]) {
    const res = renderAtWidth(w);
    assert.equal(res.SLIP_WIDTH, w);
    for (const [name, lines] of [
      ['receipt', res.receipt],
      ['kitchen', res.kitchen],
      ['cancel', res.cancel],
      ['zReport', res.zReport],
    ]) {
      assert.ok(lines.length > 0, `${name} should have lines at width ${w}`);
      for (const line of lines) {
        assert.ok(line.length <= w, `${name} line exceeds ${w}: "${line}" (${line.length})`);
      }
    }
    const receiptText = res.receipt.join('\n');
    assert.ok(receiptText.includes('1,234,567.5'), `Big balance cut at width ${w}`);
    assert.ok(
      receiptText.includes('Special') && receiptText.includes('Makhni') && receiptText.includes('Full'),
      `Item name cut instead of wrapped at width ${w}`
    );
  }
});
