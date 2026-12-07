import { describe, expect, test } from 'bun:test';
import { buildCancelSlip } from './cancelSlip.js';
import { SLIP_WIDTH } from './format.js';

describe('buildCancelSlip', () => {
  test('renders ## CANCELLED, order number, table, time, and reason with max width 42 and no prices', () => {
    const lines = buildCancelSlip(
      {
        order_no: 42,
        order_type: 'dine_in',
        table_no: 'T-05',
        created_at: '2026-12-07T14:30:00Z',
        total: 1500,
        subtotal: 1500,
        amount_received: 2000,
      },
      'customer left before cooking'
    );

    expect(lines).toContain('## CANCELLED');
    expect(lines.some((line) => line.includes('Order #42'))).toBe(true);
    expect(lines).toContain('Table: T-05');
    expect(lines.some((line) => line.includes('Reason: customer left before cooking'))).toBe(true);
    expect(lines.every((line) => line.length <= SLIP_WIDTH)).toBe(true);
    expect(lines.some((line) => /Rs|1,500|1500|2,000|2000/.test(line))).toBe(false);
  });

  test('prints order type instead of table for non-dine-in orders and omits empty reason', () => {
    const lines = buildCancelSlip({
      order_no: 7,
      order_type: 'takeaway',
      table_no: null,
      order_date: '2026-12-07',
    });

    expect(lines).toContain('## CANCELLED');
    expect(lines.some((line) => line.includes('Order #7'))).toBe(true);
    expect(lines).toContain('TAKEAWAY');
    expect(lines.some((line) => line.includes('Table:'))).toBe(false);
    expect(lines.some((line) => line.includes('Reason:'))).toBe(false);
    expect(lines.every((line) => line.length <= SLIP_WIDTH)).toBe(true);
  });

  test('handles long reasons and non-English reasons safely within SLIP_WIDTH', () => {
    const longLines = buildCancelSlip(
      { order_no: 99, order_type: 'delivery', order_date: '2026-12-07' },
      'Customer waited too long at the counter and asked us to cancel the entire delivery order right away'
    );
    expect(longLines).toContain('DELIVERY');
    expect(longLines.every((line) => line.length <= SLIP_WIDTH)).toBe(true);

    const urduLines = buildCancelSlip(
      { order_no: 100, order_type: 'dine_in', table_no: '3', order_date: '2026-12-07' },
      'گاہک چلا گیا'
    );
    expect(urduLines).toContain('Reason: [non-English text]');
    expect(urduLines.every((line) => line.length <= SLIP_WIDTH)).toBe(true);
  });
});
