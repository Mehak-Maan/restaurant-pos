import assert from 'node:assert/strict';
import test from 'node:test';
import { buildReceipt, buildReceiptFormatted } from '../src/printing/templates/receipt.js';
import { buildKitchenTicket } from '../src/printing/templates/kitchenTicket.js';
import { buildZReport } from '../src/printing/templates/zReport.js';
import { buildEscPosBuffer } from '../src/printing/escpos.js';
import { SLIP_WIDTH } from '../src/printing/templates/format.js';

const baseOrder = {
  id: 1,
  order_no: 12,
  order_type: 'takeaway',
  status: 'placed',
  subtotal: 700,
  discount: 0,
  tax_percent: 0,
  tax_amount: 0,
  service_charge: 0,
  delivery_charge: 0,
  total: 700,
  payment_method: 'cash',
  payment_status: 'paid',
  items: [
    {
      item_name: 'Zinger Burger',
      variant_name: 'Regular',
      qty: 2,
      unit_price: 350,
      line_total: 700,
    },
  ],
};

test('receipt splits restaurant name into two centered lines and keeps all plain-text lines <= 42 chars', () => {
  const settings = {
    restaurant_name: 'Khan Dera Restaurant & Fast Food',
    address: 'Main Majhi Sultan Road, Near 482 Adda',
    phone: '0329-0187845',
  };
  const lines = buildReceipt({ ...baseOrder, amount_received: 1000 }, settings);

  assert.equal(lines[0].trim(), 'KHAN DERA');
  assert.equal(lines[1].trim(), 'RESTAURANT & FAST FOOD');
  assert.ok(lines.every((l) => l.length <= SLIP_WIDTH));
  assert.ok(lines.every((l) => !/[^\x20-\x7E]|^##/.test(l)));
  assert.ok(lines.includes('Cash Received                     Rs 1,000'));
  assert.ok(lines.includes('Change                              Rs 300'));
  assert.ok(lines.includes('Payment: CASH'));
  assert.equal(
    lines.some((l) => /Status:\s*PAID/i.test(l)),
    false
  );
});

test('Cash Received and Change appear only for paid cash orders, and Status: UNPAID shows for unpaid orders', () => {
  const unpaidCash = buildReceipt(
    { ...baseOrder, payment_method: 'cash', payment_status: 'unpaid', amount_received: 1000 },
    {}
  );
  assert.ok(unpaidCash.includes('Payment: CASH               Status: UNPAID'));
  assert.equal(
    unpaidCash.some((l) => /Cash Received|Change/.test(l)),
    false
  );
  assert.ok(unpaidCash.every((l) => l.length <= SLIP_WIDTH));

  const pending = buildReceipt(
    { ...baseOrder, payment_method: null, payment_status: 'unpaid' },
    {}
  );
  assert.ok(pending.includes('Payment: Pending'));

  for (const overrides of [
    { payment_method: 'card', payment_status: 'paid', amount_received: 1000 },
    { payment_method: 'online', payment_status: 'paid', amount_received: 1000 },
  ]) {
    const lines = buildReceipt({ ...baseOrder, ...overrides }, {});
    assert.equal(
      lines.some((l) => /Cash Received|Change|Status:\s*PAID/.test(l)),
      false
    );
    assert.ok(lines.every((l) => l.length <= SLIP_WIDTH));
  }
});

test('long restaurant names (>21 and >42 chars) never crash or overflow SLIP_WIDTH', () => {
  const over21 = buildReceiptFormatted(baseOrder, {
    restaurant_name: 'The Grand Royal Palace Restaurant & Grill',
  });
  assert.ok(over21.lines.every((l) => l.length <= SLIP_WIDTH));
  assert.equal(over21.styles[0]?.size, 'double-height');

  const over42Words = buildReceiptFormatted(baseOrder, {
    restaurant_name: 'Al Madina Royal Heritage Traditional Pakistani Restaurant & Grill House',
  });
  assert.ok(over42Words.lines.every((l) => l.length <= SLIP_WIDTH));

  const over42Word = buildReceiptFormatted(baseOrder, {
    restaurant_name: 'A'.repeat(55),
  });
  assert.ok(over42Word.lines.every((l) => l.length <= SLIP_WIDTH));
  assert.equal(over42Word.styles[0]?.size, 'double-height');
});

test('raw ESC/POS buffer turns size and bold ON/OFF around header, TOTAL, Cash Received, and Change', () => {
  const { lines, styles } = buildReceiptFormatted(
    { ...baseOrder, amount_received: 1000 },
    { restaurant_name: 'Khan Dera Restaurant & Fast Food' }
  );
  const buf = buildEscPosBuffer(lines, { lineStyles: styles });

  const BOLD_ON = Buffer.from([0x1b, 0x45, 0x01]);
  const BOLD_OFF = Buffer.from([0x1b, 0x45, 0x00]);
  const DOUBLE_ON = Buffer.from([0x1d, 0x21, 0x11]);
  const DOUBLE_OFF = Buffer.from([0x1d, 0x21, 0x00]);
  const ALIGN_CENTER = Buffer.from([0x1b, 0x61, 0x01]);
  const ALIGN_LEFT = Buffer.from([0x1b, 0x61, 0x00]);

  const headerLine0 = Buffer.concat([
    DOUBLE_ON,
    BOLD_ON,
    ALIGN_CENTER,
    Buffer.from('KHAN DERA\n', 'ascii'),
    ALIGN_LEFT,
    BOLD_OFF,
    DOUBLE_OFF,
  ]);
  assert.equal(buf.includes(headerLine0), true);

  const headerLine1 = Buffer.concat([
    BOLD_ON,
    Buffer.from(`${lines[1]}\n`, 'ascii'),
    BOLD_OFF,
  ]);
  assert.equal(buf.includes(headerLine1), true);

  for (const prefix of ['TOTAL', 'Cash Received', 'Change']) {
    const line = lines.find((l) => l.startsWith(prefix));
    assert.ok(line, `Expected line starting with ${prefix}`);
    const expected = Buffer.concat([BOLD_ON, Buffer.from(`${line}\n`, 'ascii'), BOLD_OFF]);
    assert.equal(buf.includes(expected), true);
  }

  const FONT_A = Buffer.from([0x1b, 0x4d, 0x00]);
  const FONT_B = Buffer.from([0x1b, 0x4d, 0x01]);
  const expectedCredit = Buffer.concat([
    ALIGN_CENTER,
    FONT_B,
    Buffer.from('Software by Gen-Z Tech | 0312-7413847\n', 'ascii'),
    FONT_A,
    ALIGN_LEFT,
  ]);
  assert.equal(buf.includes(expectedCredit), true);
});

test('appends one-line centered Font B Gen-Z Tech credit at the bottom of customer receipt only', () => {
  const { lines, styles } = buildReceiptFormatted(baseOrder, {});
  const n = lines.length;

  assert.equal(lines[n - 2], '');
  assert.equal(lines[n - 1], '  Software by Gen-Z Tech | 0312-7413847');
  assert.deepEqual(styles[n - 1], { font: 'B', align: 'center' });
  assert.ok(lines.every((l) => l.length <= SLIP_WIDTH));

  const kitchen = buildKitchenTicket(baseOrder);
  assert.equal(
    kitchen.some((l) => /Gen-Z Tech|0312-?7413847/.test(l)),
    false
  );

  const zReport = buildZReport({ opening_cash: 1000, closing_cash: 1000, expected_cash: 1000 }, {});
  assert.equal(
    zReport.some((l) => /Gen-Z Tech|0312-?7413847/.test(l)),
    false
  );
});

test('kitchen ticket remains untouched and has no prices', () => {
  const kitchen = buildKitchenTicket(baseOrder);
  assert.ok(kitchen.every((l) => l.length <= SLIP_WIDTH));
  assert.equal(
    kitchen.some((l) => /Rs\s/.test(l)),
    false
  );
});
