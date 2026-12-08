import assert from 'node:assert/strict';
import test from 'node:test';
import { calculateShiftZReport } from '../src/utils/zReportMath.js';
import { buildZReport } from '../src/printing/templates/zReport.js';

test('single cash order Rs 500 cancelled in same shift keeps expected_cash equal to opening_cash (no double deduction)', () => {
  const cashOrder = {
    id: 1,
    status: 'cancelled',
    payment_method: 'cash',
    payment_status: 'paid',
    total: '500.00',
    discount: '0.00',
  };

  const summary = calculateShiftZReport({
    shiftOrders: [cashOrder],
    cancelledOrdersInShift: [cashOrder],
    openingCash: 1000,
  });

  assert.equal(summary.salesTotal, 0);
  assert.equal(summary.cashSalesGross, 500);
  assert.equal(summary.cashRefunds, 500);
  assert.equal(summary.cardRefunds, 0);
  assert.equal(summary.expectedCash, 1000);
  assert.equal(summary.ordersCount, 0);
  assert.equal(summary.cancelledCount, 1);
});

test('cancelled-paid card and online orders increment cardRefunds and onlineRefunds without subtracting from cash drawer', () => {
  const cashOrder = {
    id: 1,
    status: 'completed',
    payment_method: 'cash',
    payment_status: 'paid',
    total: '1200.00',
    discount: '0.00',
  };
  const activeOnlineOrder = {
    id: 3,
    status: 'completed',
    payment_method: 'online',
    payment_status: 'paid',
    total: '650.00',
    discount: '0.00',
  };
  const cancelledCardOrder = {
    id: 2,
    status: 'cancelled',
    payment_method: 'card',
    payment_status: 'paid',
    total: '800.00',
    discount: '0.00',
  };
  const cancelledOnlineOrder = {
    id: 4,
    status: 'cancelled',
    payment_method: 'online',
    payment_status: 'paid',
    total: '450.00',
    discount: '0.00',
  };

  const summary = calculateShiftZReport({
    shiftOrders: [cashOrder, activeOnlineOrder, cancelledCardOrder, cancelledOnlineOrder],
    cancelledOrdersInShift: [cancelledCardOrder, cancelledOnlineOrder],
    openingCash: 500,
  });

  assert.equal(summary.salesTotal, 1850);
  assert.equal(summary.cashSalesGross, 1200);
  assert.equal(summary.onlineSales, 650);
  assert.equal(summary.cashRefunds, 0);
  assert.equal(summary.cardRefunds, 800);
  assert.equal(summary.onlineRefunds, 450);
  assert.equal(summary.expectedCash, 1700);
});

test('cross-shift refund: order paid in Shift 1 and cancelled in Shift 2 deducts cash_refunds in Shift 2 only', () => {
  const orderFromShift1 = {
    id: 10,
    status: 'cancelled',
    payment_method: 'cash',
    payment_status: 'paid',
    total: '500.00',
    discount: '0.00',
  };

  // Shift 1 collected the cash; no cancel happened during Shift 1
  const shift1 = calculateShiftZReport({
    shiftOrders: [{ ...orderFromShift1, status: 'completed' }],
    cancelledOrdersInShift: [],
    openingCash: 1000,
  });
  assert.equal(shift1.cashSalesGross, 500);
  assert.equal(shift1.cashRefunds, 0);
  assert.equal(shift1.expectedCash, 1500);

  // Shift 2 did NOT create the order, but cancelled it -> cash leaves Shift 2 drawer
  const shift2 = calculateShiftZReport({
    shiftOrders: [],
    cancelledOrdersInShift: [orderFromShift1],
    openingCash: 1500,
  });
  assert.equal(shift2.salesTotal, 0);
  assert.equal(shift2.cashSalesGross, 0);
  assert.equal(shift2.cashRefunds, 500);
  assert.equal(shift2.expectedCash, 1000);
});

test('cross-shift online refund: order paid online in Shift 1 and cancelled in Shift 2 records onlineRefunds in Shift 2 without touching cash drawer', () => {
  const onlineFromShift1 = {
    id: 11,
    status: 'cancelled',
    payment_method: 'online',
    payment_status: 'paid',
    total: '900.00',
    discount: '0.00',
  };

  const shift1 = calculateShiftZReport({
    shiftOrders: [{ ...onlineFromShift1, status: 'completed' }],
    cancelledOrdersInShift: [],
    openingCash: 1000,
  });
  assert.equal(shift1.onlineSales, 900);
  assert.equal(shift1.onlineRefunds, 0);
  assert.equal(shift1.expectedCash, 1000);

  const shift2 = calculateShiftZReport({
    shiftOrders: [],
    cancelledOrdersInShift: [onlineFromShift1],
    openingCash: 1000,
  });
  assert.equal(shift2.cashRefunds, 0);
  assert.equal(shift2.onlineRefunds, 900);
  assert.equal(shift2.expectedCash, 1000);
});

test('flag countCancelledPaidAsRefund=false keeps cash_refunds 0 for paid cancelled orders', () => {
  const cashOrder = {
    id: 20,
    status: 'cancelled',
    payment_method: 'cash',
    payment_status: 'paid',
    total: '500.00',
    discount: '0.00',
  };

  const summary = calculateShiftZReport({
    shiftOrders: [cashOrder],
    cancelledOrdersInShift: [cashOrder],
    openingCash: 1000,
    countCancelledPaidAsRefund: false,
  });

  assert.equal(summary.cashSalesGross, 500);
  assert.equal(summary.cashRefunds, 0);
  assert.equal(summary.expectedCash, 1500);
});

test('buildZReport print template includes cash sales gross, online sales, cash refunds, card refunds, and online refunds lines <= 42 chars', () => {
  const lines = buildZReport({
    opening_cash: 1000,
    closing_cash: 1000,
    orders_count: 1,
    cancelled_count: 3,
    sales_total: 650,
    cash_sales_gross: 500,
    card_sales: 0,
    online_sales: 650,
    cash_refunds: 500,
    card_refunds: 800,
    online_refunds: 450,
    discounts_total: 0,
    expected_cash: 1000,
    variance: 0,
  });

  const text = lines.join('\n');
  assert.ok(lines.every((l) => l.length <= 42));
  assert.match(text, /Cash Sales \(gross\)\s+Rs 500/);
  assert.match(text, /Online Sales\s+Rs 650/);
  assert.match(text, /Cash Refunds \(drawer\)\s+-Rs 500/);
  assert.match(text, /Card Refunds \(card\)\s+Rs 800/);
  assert.match(text, /Online Refunds \(online\)\s+Rs 450/);
  assert.match(text, /Card\/online refunds not cash drawer/);
});
