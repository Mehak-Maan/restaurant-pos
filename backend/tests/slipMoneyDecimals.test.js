import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { formatMoney, SLIP_WIDTH } from '../src/printing/templates/format.js';
import { buildReceiptFormatted } from '../src/printing/templates/receipt.js';
import { buildZReport } from '../src/printing/templates/zReport.js';
import { buildCancelSlip } from '../src/printing/templates/cancelSlip.js';

const BACKEND_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

test('formatMoney preserves up to 2 decimals without trailing zeros and handles edge cases', () => {
  assert.equal(formatMoney(403), 'Rs 403');
  assert.equal(formatMoney(1234), 'Rs 1,234');
  assert.equal(formatMoney(17.5), 'Rs 17.5');
  assert.equal(formatMoney(402.5), 'Rs 402.5');
  assert.equal(formatMoney(17.25), 'Rs 17.25');
  assert.equal(formatMoney(17.50), 'Rs 17.5');
  assert.equal(formatMoney(1234.5), 'Rs 1,234.5');
  assert.equal(formatMoney(-17.5), '-Rs 17.5');
  assert.equal(formatMoney(-0.001), 'Rs 0');
  assert.equal(formatMoney(0), 'Rs 0');
  assert.equal(formatMoney(null), 'Rs 0');
  assert.equal(formatMoney(undefined), 'Rs 0');
  assert.equal(formatMoney(Number.NaN), 'Rs 0');
  assert.equal(formatMoney(402.49999999), 'Rs 402.5');
  assert.equal(formatMoney(0.1 + 0.2), 'Rs 0.3');
});

test('receipt prints fractional Tax, TOTAL, and Change for 350 dine-in order at 5% tax', () => {
  const { lines } = buildReceiptFormatted({
    order_no: 91,
    order_date: '2026-12-13',
    order_type: 'dine_in',
    table_no: '4',
    subtotal: 350,
    discount: 0,
    tax_percent: 5,
    tax_amount: 17.5,
    service_charge: 35,
    delivery_charge: 0,
    total: 402.5,
    payment_method: 'cash',
    payment_status: 'paid',
    amount_received: 500,
    items: [{ item_name: 'Chicken Karahi', variant_name: 'Quarter', qty: 1, unit_price: 350, line_total: 350 }],
  });

  assert.equal(lines.some((l) => l.includes('Tax (5%)') && l.endsWith('Rs 17.5')), true);
  assert.equal(lines.some((l) => l.startsWith('TOTAL') && l.endsWith('Rs 402.5')), true);
  assert.equal(lines.some((l) => l.startsWith('Change') && l.endsWith('Rs 97.5')), true);
  for (const line of lines) {
    assert.equal(line.length <= SLIP_WIDTH, true, `Line exceeded ${SLIP_WIDTH}: ${line}`);
  }
});

test('whole-rupee receipt with 0 tax remains unchanged and large fractional item totals stay <= SLIP_WIDTH', () => {
  const whole = buildReceiptFormatted({
    order_no: 92,
    order_date: '2026-12-13',
    order_type: 'takeaway',
    subtotal: 350,
    discount: 0,
    tax_percent: 0,
    tax_amount: 0,
    service_charge: 0,
    delivery_charge: 0,
    total: 350,
    payment_method: 'cash',
    payment_status: 'paid',
    amount_received: 350,
    items: [{ item_name: 'Biryani', variant_name: 'Full', qty: 1, unit_price: 350, line_total: 350 }],
  });
  assert.equal(whole.lines.some((l) => l.startsWith('TOTAL') && l.endsWith('Rs 350')), true);

  const largeFrac = buildReceiptFormatted({
    order_no: 93,
    order_date: '2026-12-13',
    order_type: 'takeaway',
    subtotal: 12345.75,
    total: 12345.75,
    payment_method: 'cash',
    payment_status: 'paid',
    items: [{ item_name: 'Party Platter Deluxe', qty: 1, unit_price: 12345.75, line_total: 12345.75 }],
  });
  assert.equal(largeFrac.lines.some((l) => l.includes('Rs 12,345.75')), true);
  for (const line of largeFrac.lines) {
    assert.equal(line.length <= SLIP_WIDTH, true, `Line exceeded ${SLIP_WIDTH}: ${line}`);
  }
});

test('Udhar receipt, Z-report, and cancel slip handle fractional amounts within SLIP_WIDTH', () => {
  const credit = buildReceiptFormatted({
    order_no: 94,
    order_date: '2026-12-13',
    order_type: 'takeaway',
    subtotal: 402.5,
    total: 402.5,
    payment_method: 'credit',
    payment_status: 'unpaid',
    customer_name: 'Haji Akram',
    credit_paid_now: 100,
    credit_paid_now_method: 'cash',
    credit_balance_due: 302.5,
    customer_balance_after: 1234.5,
    items: [{ item_name: 'Tikka', qty: 1, unit_price: 402.5, line_total: 402.5 }],
  });
  assert.equal(credit.lines.some((l) => l.startsWith('BALANCE DUE') && l.endsWith('Rs 302.5')), true);
  assert.equal(credit.lines.some((l) => l.startsWith('Total Udhar Balance') && l.endsWith('Rs 1,234.5')), true);
  for (const line of credit.lines) {
    assert.equal(line.length <= SLIP_WIDTH, true);
  }

  const zLines = buildZReport({
    opening_cash: 1000,
    closing_cash: 1402.5,
    sales_total: 402.5,
    cash_sales_gross: 402.5,
    card_sales: 0,
    online_sales: 0,
    expected_cash: 1402.5,
  });
  assert.equal(zLines.some((l) => l.includes('Rs 402.5')), true);
  assert.equal(zLines.some((l) => l.includes('Rs 1,402.5')), true);
  for (const line of zLines) {
    assert.equal(line.length <= SLIP_WIDTH, true);
  }

  const cancelLines = buildCancelSlip(
    {
      order_no: 94,
      order_type: 'takeaway',
      items: [{ item_name: 'Tikka', qty: 1 }],
    },
    'Customer cancelled'
  );
  assert.ok(cancelLines.length > 0);
  for (const line of cancelLines) {
    assert.equal(line.length <= SLIP_WIDTH, true);
  }
});

test('fractional amounts (17.5, 402.5, 97.5, 1,234,567.5) render intact and <= width at both SLIP_WIDTH=32 and 42', () => {
  const script = `
    import { SLIP_WIDTH } from './src/printing/templates/format.js';
    import { buildReceiptFormatted } from './src/printing/templates/receipt.js';
    import { buildKitchenTicket } from './src/printing/templates/kitchenTicket.js';
    import { buildCancelSlip } from './src/printing/templates/cancelSlip.js';
    import { buildZReport } from './src/printing/templates/zReport.js';

    const cashOrder = {
      order_no: 91,
      order_date: '2026-12-13',
      order_type: 'dine_in',
      table_no: '4',
      subtotal: 350,
      discount: 0,
      tax_percent: 5,
      tax_amount: 17.5,
      service_charge: 35,
      delivery_charge: 0,
      total: 402.5,
      payment_method: 'cash',
      payment_status: 'paid',
      amount_received: 500,
      items: [{ item_name: 'Chicken Karahi', variant_name: 'Quarter', qty: 1, unit_price: 350, line_total: 350 }],
    };
    const creditOrder = {
      ...cashOrder,
      order_no: 95,
      payment_method: 'credit',
      payment_status: 'unpaid',
      amount_received: null,
      customer_name: 'Haji Akram',
      credit_paid_now: 100,
      credit_paid_now_method: 'cash',
      credit_balance_due: 302.5,
      customer_balance_after: 1234567.5,
    };
    const zReport = buildZReport({
      opening_cash: 1000,
      closing_cash: 1402.5,
      sales_total: 402.5,
      cash_sales_gross: 402.5,
      card_sales: 0,
      online_sales: 0,
      expected_cash: 1402.5,
    });

    console.log(JSON.stringify({
      SLIP_WIDTH,
      cashReceipt: buildReceiptFormatted(cashOrder).lines,
      creditReceipt: buildReceiptFormatted(creditOrder).lines,
      kitchen: buildKitchenTicket(cashOrder),
      cancel: buildCancelSlip(cashOrder, 'Customer changed order'),
      zReport,
    }));
  `;

  for (const w of [32, 42]) {
    const out = execFileSync(process.execPath, ['--input-type=module', '-e', script], {
      cwd: BACKEND_DIR,
      env: { ...process.env, SLIP_WIDTH: String(w) },
      encoding: 'utf8',
    });
    const res = JSON.parse(out);
    assert.equal(res.SLIP_WIDTH, w);

    for (const [name, lines] of [
      ['cashReceipt', res.cashReceipt],
      ['creditReceipt', res.creditReceipt],
      ['kitchen', res.kitchen],
      ['cancel', res.cancel],
      ['zReport', res.zReport],
    ]) {
      assert.ok(lines.length > 0);
      for (const line of lines) {
        assert.equal(line.length <= w, true, `${name} line > ${w}: "${line}"`);
      }
    }

    assert.equal(res.cashReceipt.some((l) => l.includes('Tax (5%)') && l.endsWith('Rs 17.5')), true);
    assert.equal(res.cashReceipt.some((l) => l.startsWith('TOTAL') && l.endsWith('Rs 402.5')), true);
    assert.equal(res.cashReceipt.some((l) => l.startsWith('Change') && l.endsWith('Rs 97.5')), true);
    assert.equal(res.creditReceipt.some((l) => l.includes('Rs 302.5')), true);
    assert.equal(res.creditReceipt.some((l) => l.includes('Rs 1,234,567.5')), true);
    assert.equal(res.zReport.some((l) => l.includes('Rs 402.5')), true);
    assert.equal(res.zReport.some((l) => l.includes('Rs 1,402.5')), true);
  }
});
