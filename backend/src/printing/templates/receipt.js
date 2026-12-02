// OWNER: Zeenat. Customer receipt (cashier printer), 80mm = 48 characters per line.
// Input: an order object shaped like frontend/src/mock/orders.json, plus the settings object.
// Output: array of text lines. Mehak's print worker sends these lines to the printer.

export function buildReceipt(order, settings) {
  // TODO (Zeenat): restaurant name/address/phone from settings, order no, date/time, items
  // (name, qty, price), subtotal, discount, tax, total, payment method, footer.
  return [
    settings.restaurant_name,
    `Order #${order.order_no}`,
    '--- TODO: full receipt layout ---',
  ];
}
