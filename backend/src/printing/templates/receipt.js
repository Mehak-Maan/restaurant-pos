import {
  SLIP_WIDTH,
  centerWrapped,
  divider,
  formatMoney,
  formatOrderDateTime,
  formatOrderTypeLabel,
  formatSlipItemName,
  lrLine,
  toAscii,
  wrapText,
} from './format.js';

// OWNER: Zeenat. Customer receipt (cashier printer, Epson TM-T88V = SLIP_WIDTH characters per line).
// Input: an order object shaped like frontend/src/mock/orders.json, plus the settings object.
// Output: array of text lines (plain ASCII, max SLIP_WIDTH chars per line).

export function buildReceipt(order = {}, settings = {}) {
  const lines = [];
  const restaurantName = settings.restaurant_name || 'Khan Dera Restaurant & Fast Food';
  const address = settings.address || '';
  const phone = settings.phone || '';
  const footer = settings.receipt_footer || 'Thank you for dining with us!';

  // Header (centered)
  lines.push(...centerWrapped(restaurantName.toUpperCase()));
  if (address) lines.push(...centerWrapped(address));
  if (phone) lines.push(...centerWrapped(`Tel: ${phone}`));
  lines.push(divider('='));

  // Order metadata
  const dateTime = formatOrderDateTime(order);
  lines.push(lrLine(`Order #${order.order_no ?? '-'}`, dateTime));
  if (order.cashier_name) {
    lines.push(...wrapText(`Cashier: ${order.cashier_name}`));
  }

  const typeLabel = formatOrderTypeLabel(order.order_type);
  const tableOrGuest =
    order.order_type === 'dine_in' && order.table_no
      ? `Table: ${toAscii(order.table_no)}`
      : order.customer_name
        ? toAscii(order.customer_name)
        : '';
  lines.push(lrLine(`Type: ${typeLabel}`, tableOrGuest));

  if (order.customer_phone) {
    lines.push(...wrapText(`Phone: ${order.customer_phone}`));
  }
  if (order.delivery_address) {
    lines.push(...wrapText(`Address: ${order.delivery_address}`));
  }

  lines.push(divider('-'));
  lines.push(`${'ITEM'.padEnd(SLIP_WIDTH - 13, ' ')}QTY    AMOUNT`);
  lines.push(divider('-'));

  // Items
  for (const item of order.items || []) {
    const fullName = formatSlipItemName(item);
    const qtyStr = String(item.qty ?? 1).padStart(3, ' ');
    const amtStr = formatMoney(item.line_total ?? Number(item.qty || 1) * Number(item.unit_price || 0)).padStart(9, ' ');
    const rightCol = `${qtyStr} ${amtStr}`; // 13 chars
    const maxNameWidth = SLIP_WIDTH - rightCol.length - 1;

    if (fullName.length <= maxNameWidth) {
      lines.push(lrLine(fullName, rightCol));
    } else {
      const wrapped = wrapText(fullName, SLIP_WIDTH);
      for (let i = 0; i < wrapped.length - 1; i++) {
        lines.push(wrapped[i]);
      }
      const lastPart = wrapped[wrapped.length - 1];
      if (lastPart.length <= maxNameWidth) {
        lines.push(lrLine(lastPart, rightCol));
      } else {
        lines.push(lastPart);
        lines.push(lrLine('', rightCol));
      }
    }
  }

  lines.push(divider('-'));

  // Totals
  lines.push(lrLine('Subtotal', formatMoney(order.subtotal)));
  if (Number(order.discount || 0) > 0) {
    lines.push(lrLine('Discount', `-${formatMoney(order.discount)}`));
  }
  if (Number(order.tax_amount || 0) > 0) {
    const pct = Number(order.tax_percent || 0);
    lines.push(lrLine(pct > 0 ? `Tax (${pct}%)` : 'Tax', formatMoney(order.tax_amount)));
  }
  if (Number(order.service_charge || 0) > 0) {
    lines.push(lrLine('Service Charge', formatMoney(order.service_charge)));
  }
  if (Number(order.delivery_charge || 0) > 0) {
    lines.push(lrLine('Delivery Charge', formatMoney(order.delivery_charge)));
  }

  lines.push(divider('='));
  lines.push(lrLine('TOTAL', formatMoney(order.total)));
  lines.push(divider('='));

  if (order.payment_method) {
    const payMethod = toAscii(order.payment_method).toUpperCase();
    const payStatus = order.payment_status === 'paid' ? 'PAID' : 'UNPAID';
    lines.push(lrLine(`Payment: ${payMethod}`, `Status: ${payStatus}`));
  } else {
    lines.push(
      order.payment_status === 'paid'
        ? lrLine('Payment: Pending', 'Status: PAID')
        : 'Payment: Pending'
    );
  }

  lines.push(divider('-'));
  lines.push(...centerWrapped(footer));

  return lines.map((line) => line.slice(0, SLIP_WIDTH));
}
