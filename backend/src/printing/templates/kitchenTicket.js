// OWNER: Zeenat. Kitchen ticket (kitchen printer). NO prices on this slip.
// Show: big order number, table / dine-in / takeaway / delivery, time, items with qty, notes.
// For deals, also print the deal contents (deal_items) under the deal line.

export function buildKitchenTicket(order) {
  // TODO (Zeenat): use item.name_print (short Roman/English name), not Urdu text.
  return [
    `ORDER #${order.order_no}`,
    '--- TODO: full kitchen ticket layout ---',
  ];
}
