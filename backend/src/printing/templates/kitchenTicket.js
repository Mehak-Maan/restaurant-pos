import {
  SLIP_WIDTH,
  centerLine,
  divider,
  formatOrderDateTime,
  formatOrderTypeLabel,
  formatSlipItemName,
  lrLine,
  toAscii,
  wrapText,
} from './format.js';

// OWNER: Zeenat. Kitchen ticket (kitchen printer). NO prices on this slip.
// Show: big order number, table / dine-in / takeaway / delivery, time, items with qty, notes.
// For deals, also print the deal contents (deal_items) under the deal line.

// Urdu-only notes become empty after toAscii; print a marker so the kitchen knows there was an instruction
function noteLine(label, note) {
  const clean = toAscii(note);
  return clean ? `${label}: ${clean}` : `${label}: [non-English text]`;
}

export function buildKitchenTicket(order = {}) {
  const lines = [];

  lines.push(divider('='));
  lines.push(centerLine('*** KITCHEN ORDER TICKET ***'));
  lines.push(centerLine(`ORDER #${order.order_no ?? '-'}`));
  if (order.serial_no !== undefined && order.serial_no !== null) {
    lines.push(centerLine(`Serial #${order.serial_no}`));
  }
  lines.push(divider('='));

  const typeLabel = formatOrderTypeLabel(order.order_type);
  const timeLabel = formatOrderDateTime(order);
  const headerLeft =
    order.order_type === 'dine_in' && order.table_no
      ? `${typeLabel} | TABLE ${toAscii(order.table_no)}`
      : typeLabel;
  lines.push(lrLine(headerLeft, timeLabel));

  if (order.order_type === 'delivery') {
    if (order.customer_name) {
      lines.push(...wrapText(`Customer: ${order.customer_name}`));
    }
    if (order.customer_phone) {
      lines.push(...wrapText(`Phone: ${order.customer_phone}`));
    }
    if (order.delivery_address) {
      lines.push(...wrapText(`Address: ${order.delivery_address}`));
    }
  } else if (order.customer_name || order.customer_phone) {
    const info = [order.customer_name, order.customer_phone]
      .map(toAscii)
      .filter(Boolean)
      .join(' | ');
    if (info) lines.push(...wrapText(`Guest: ${info}`));
  }

  lines.push(divider('-'));
  lines.push('QTY  ITEM');
  lines.push(divider('-'));

  for (const item of order.items || []) {
    const qty = `${item.qty ?? 1}x`.padEnd(4, ' ');
    const indent = ' '.repeat(qty.length + 1);
    const displayName = formatSlipItemName(item);
    const wrappedName = wrapText(displayName, SLIP_WIDTH - indent.length);
    if (wrappedName.length > 0) {
      lines.push(`${qty} ${wrappedName[0]}`);
      for (let i = 1; i < wrappedName.length; i++) {
        lines.push(`${indent}${wrappedName[i]}`);
      }
    } else {
      lines.push(`${qty} Item`);
    }

    const dealContents = Array.isArray(item.deal_items)
      ? item.deal_items
      : Array.isArray(item.items)
        ? item.items
        : [];
    for (const subItem of dealContents) {
      lines.push(...wrapText(`- ${subItem}`, SLIP_WIDTH, indent));
    }

    if (item.notes) {
      lines.push(...wrapText(noteLine('NOTE', item.notes), SLIP_WIDTH, indent));
    }
  }

  if (order.notes) {
    lines.push(divider('-'));
    lines.push(...wrapText(noteLine('ORDER NOTE', order.notes)));
  }

  lines.push(divider('='));

  return lines.map((line) => line.slice(0, SLIP_WIDTH));
}
