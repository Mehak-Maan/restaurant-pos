import { describe, expect, test } from 'bun:test';
import {
  formatPrice,
  getPriceDisplay,
  isItemVisibleOnCashierMenu,
} from './menuPricing.js';

const variant = (id, price, name = 'Regular') => ({
  id,
  variant_name: name,
  price,
});

describe('isItemVisibleOnCashierMenu', () => {
  test('hides an item whose every variant has no price', () => {
    const item = {
      id: 1,
      variants: [variant(1, null), variant(2, null, 'Large')],
    };
    expect(isItemVisibleOnCashierMenu(item)).toBe(false);
  });

  test('hides an item with an empty variant list or none at all', () => {
    expect(isItemVisibleOnCashierMenu({ id: 2, variants: [] })).toBe(false);
    expect(isItemVisibleOnCashierMenu({ id: 3 })).toBe(false);
    expect(isItemVisibleOnCashierMenu(null)).toBe(false);
  });

  test('hides a variant whose price key is missing (undefined)', () => {
    expect(
      isItemVisibleOnCashierMenu({ id: 4, variants: [{ id: 9 }] })
    ).toBe(false);
  });

  test('shows an item when at least one variant is priced', () => {
    const item = {
      id: 5,
      variants: [variant(1, 250), variant(2, null, 'Large')],
    };
    expect(isItemVisibleOnCashierMenu(item)).toBe(true);
  });

  test('shows a genuinely free item priced at 0', () => {
    expect(isItemVisibleOnCashierMenu({ id: 6, variants: [variant(1, 0)] })).toBe(
      true
    );
  });
});

describe('getPriceDisplay', () => {
  test('returns nothing when no variant has a price', () => {
    expect(getPriceDisplay([variant(1, null)])).toBe('');
    expect(getPriceDisplay([])).toBe('');
    expect(getPriceDisplay(undefined)).toBe('');
  });

  test('shows the exact price when only one variant is priced', () => {
    expect(getPriceDisplay([variant(1, 250), variant(2, null, 'Large')])).toBe(
      'Rs 250'
    );
  });

  test('never shows "Rs 0" because of an unpriced variant', () => {
    const label = getPriceDisplay([variant(1, null), variant(2, 120)]);
    expect(label).toBe('Rs 120');
    expect(label).not.toContain('Rs 0');
  });

  test('shows "from" with the lowest priced variant', () => {
    expect(getPriceDisplay([variant(1, 550), variant(2, 1000)])).toBe(
      'from Rs 550'
    );
  });

  test('collapses equal priced variants into one price', () => {
    expect(getPriceDisplay([variant(1, 250), variant(2, 250)])).toBe('Rs 250');
  });

  test('handles numeric strings coming from a database', () => {
    expect(getPriceDisplay([variant(1, '250.00'), variant(2, '400.00')])).toBe(
      'from Rs 250'
    );
  });

  test('keeps a free item at Rs 0', () => {
    expect(getPriceDisplay([variant(1, 0)])).toBe('Rs 0');
  });
});

describe('formatPrice', () => {
  test('formats with the Rs prefix', () => {
    expect(formatPrice(1250)).toBe('Rs 1,250');
  });
});
