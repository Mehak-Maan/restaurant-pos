// Price rules shared by the cashier menu (and unit-tested in menuPricing.test.js).

export function formatPrice(amount) {
  return `Rs ${Number(amount).toLocaleString('en-PK')}`;
}

// A price counts only when it is set. `0` is a real (free) price and stays;
// null / undefined means "not priced yet".
export function isPricedVariant(variant) {
  return variant != null && variant.price != null;
}

// An item is shown on the cashier menu only if at least one variant has a price.
export function isItemVisibleOnCashierMenu(item) {
  return (item?.variants || []).some(isPricedVariant);
}

// Label uses only priced variants so an unset price never turns into "Rs 0".
export function getPriceDisplay(variants) {
  const priced = (variants || []).filter(isPricedVariant);
  if (priced.length === 0) return '';
  if (priced.length === 1) return formatPrice(priced[0].price);

  const prices = priced.map((v) => Number(v.price));
  const min = Math.min(...prices);
  const max = Math.max(...prices);
  return min === max ? formatPrice(min) : `from ${formatPrice(min)}`;
}
