import { describe, expect, test } from 'bun:test';
import { buildReceipt } from './receipt.js';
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
