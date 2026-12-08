import { describe, expect, test } from 'bun:test';
import { buildReceipt } from './receipt.js';
import { buildKitchenTicket } from './kitchenTicket.js';
import { SLIP_WIDTH } from './format.js';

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
  items: [],
};

function linesFor(order) {
  return buildReceipt({ ...baseOrder, ...order }, {});
}

describe('receipt cash tender lines', () => {
  test('prints cash received and the change when the customer pays more', () => {
    const lines = linesFor({ amount_received: 1000 });

    expect(lines).toContain('Cash Received                     Rs 1,000');
    expect(lines).toContain('Change                              Rs 300');
  });

  test('prints cash received without a change line when the amount is exact', () => {
    const lines = linesFor({ amount_received: 700 });

    expect(lines.some((line) => line.includes('Cash Received'))).toBe(true);
    expect(lines.some((line) => line.includes('Change'))).toBe(false);
  });

  test('adds no cash lines when the cashier left the amount blank', () => {
    const lines = linesFor({ amount_received: null });

    expect(lines.some((line) => /Cash Received|Change/.test(line))).toBe(false);
  });

  test('keeps every line within the printer width', () => {
    const lines = linesFor({ amount_received: 123456 });

    expect(lines.every((line) => line.length <= SLIP_WIDTH)).toBe(true);
  });
});

describe('receipt unit price lines for qty > 1', () => {
  const multiQtyOrder = {
    order_no: 44,
    subtotal: 11900,
    total: 11900,
    items: [
      {
        variant_id: 80,
        item_name: 'Cold Drink',
        variant_name: '1.5 Litre',
        qty: 1,
        unit_price: 200,
        line_total: 200,
      },
      {
        variant_id: 59,
        item_name: 'Zinger Burger',
        variant_name: 'Regular',
        qty: 2,
        unit_price: 350,
        line_total: 700,
      },
      {
        variant_id: 102,
        item_name: 'Tikka Pizza',
        variant_name: 'Large',
        qty: 3,
        unit_price: 1000,
        line_total: 3000,
      },
      {
        variant_id: 999,
        item_name: 'Khan Dera Special Stuffed Crust Malai Boti Pizza',
        variant_name: 'XL',
        qty: 2,
        unit_price: 1950,
        line_total: 3900,
      },
      {
        deal_id: 4,
        item_name: 'Deal 4',
        variant_name: 'Deal',
        qty: 2,
        unit_price: 2050,
        line_total: 4100,
        deal_items: ['2 Medium Pizza', '1 Litre Drink'],
      },
    ],
  };

  test('prints indented "@ Rs X each" after wrapped/amount lines only when qty > 1', () => {
    const lines = linesFor(multiQtyOrder);

    expect(lines.some((line) => line.includes('@ Rs 200 each'))).toBe(false);
    expect(lines).toContain('  @ Rs 350 each');
    expect(lines).toContain('  @ Rs 1,000 each');
    expect(lines).toContain('  @ Rs 1,950 each');
    expect(lines).toContain('  @ Rs 2,050 each');

    const wrapTailIdx = lines.indexOf('Crust Malai Boti Pizza (XL)');
    expect(wrapTailIdx).toBeGreaterThan(-1);
    expect(lines[wrapTailIdx + 1]).toBe('  @ Rs 1,950 each');

    expect(lines.every((line) => line.length <= SLIP_WIDTH)).toBe(true);
  });

  test('kitchen ticket does not include any unit or line prices', () => {
    const kitchenLines = buildKitchenTicket({ ...baseOrder, ...multiQtyOrder });
    expect(kitchenLines.some((line) => /Rs\s|@\sRs|each/.test(line))).toBe(false);
    expect(kitchenLines.every((line) => line.length <= SLIP_WIDTH)).toBe(true);
  });
});

describe('receipt online and card payment lines', () => {
  test('prints Payment: ONLINE without Cash Received or Change lines', () => {
    const lines = linesFor({
      payment_method: 'online',
      payment_status: 'paid',
      amount_received: 2000,
    });

    expect(lines).toContain('Payment: ONLINE               Status: PAID');
    expect(lines.some((line) => /Cash Received|Change/.test(line))).toBe(false);
    expect(lines.every((line) => line.length <= SLIP_WIDTH)).toBe(true);
  });

  test('prints Payment: CARD without Cash Received or Change lines', () => {
    const lines = linesFor({
      payment_method: 'card',
      payment_status: 'paid',
      amount_received: 2000,
    });

    expect(lines).toContain('Payment: CARD                 Status: PAID');
    expect(lines.some((line) => /Cash Received|Change/.test(line))).toBe(false);
    expect(lines.every((line) => line.length <= SLIP_WIDTH)).toBe(true);
  });
});
