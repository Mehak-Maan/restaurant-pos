import {
  SLIP_WIDTH,
  divider,
  formatOrderDateTime,
  formatOrderTypeLabel,
  formatSlipItemName,
  lrOrWrapLines,
  toAscii,
  wrapText,
} from './format.js';

// Kitchen cancellation slip (42 chars wide, NO prices).
export function buildCancelSlip(order = {}, reason = null) {
  const lines = [];

  lines.push(divider('='));
  lines.push('## CANCELLED');
  lines.push(divider('='));

  const timeLabel = formatOrderDateTime(order);
  lines.push(...lrOrWrapLines(`Order #${order.order_no ?? '-'}`, timeLabel));

  const typeOrTable =
    order.order_type === 'dine_in' && order.table_no
      ? `Table: ${toAscii(order.table_no)}`
      : formatOrderTypeLabel(order.order_type);
  lines.push(...wrapText(typeOrTable));

  const rawReason = reason ?? order.cancellation_reason ?? order.cancel_reason;
  if (rawReason !== null && rawReason !== undefined && String(rawReason).trim()) {
    const cleanReason = toAscii(rawReason);
    lines.push(divider('-'));
    lines.push(
      ...wrapText(cleanReason ? `Reason: ${cleanReason}` : 'Reason: [non-English text]')
    );
  }

  const items = Array.isArray(order.items) ? order.items : [];
  if (items.length > 0) {
    lines.push(divider('-'));
    lines.push('Items (cancelled):');
    for (const item of items) {
      const qty = item.qty ?? 1;
      const name = formatSlipItemName(item) || 'Item';
      lines.push(
        ...wrapText(`${qty} x ${name}`, SLIP_WIDTH, '  ').map((line, idx) =>
          idx === 0 ? line.trimStart() : line
        )
      );
    }
  }

  lines.push(divider('='));

  return lines.map((line) => line.slice(0, SLIP_WIDTH));
}
