import { describe, expect, test } from 'bun:test';
import {
  getHeldOrdersStorageKey,
  loadHeldOrders,
  parseHeldOrdersState,
  saveHeldOrders,
} from './heldOrdersStorage.js';

function fakeStorage(initial = {}) {
  const map = new Map(Object.entries(initial));
  return {
    getItem: (key) => (map.has(key) ? map.get(key) : null),
    setItem: (key, value) => map.set(key, String(value)),
    removeItem: (key) => map.delete(key),
    has: (key) => map.has(key),
    size: () => map.size,
  };
}

const held = (id, overrides = {}) => ({
  id,
  label: `Table ${id}`,
  items: [{ itemId: 7, variantId: 8, name: 'Chicken Biryani', qty: 2, price: 350 }],
  orderType: 'dine_in',
  tableNo: '4',
  customerPhone: '',
  customerName: 'Ali',
  deliveryAddress: '',
  paymentMethod: 'cash',
  cashReceived: '1000',
  ...overrides,
});

const cashier = { id: 2, username: 'cashier', role: 'cashier' };

describe('getHeldOrdersStorageKey', () => {
  test('scopes the key by username', () => {
    expect(getHeldOrdersStorageKey(cashier)).toBe('pos:held-orders:cashier');
  });

  test('falls back to the user id, then to guest', () => {
    expect(getHeldOrdersStorageKey({ id: 9 })).toBe('pos:held-orders:9');
    expect(getHeldOrdersStorageKey(null)).toBe('pos:held-orders:guest');
  });
});

describe('saveHeldOrders / loadHeldOrders', () => {
  test('round-trips held orders and the next hold number', () => {
    const storage = fakeStorage();
    saveHeldOrders(cashier, [held(1), held(2)], 3, storage);

    expect(loadHeldOrders(cashier, storage)).toEqual({
      heldOrders: [held(1), held(2)],
      nextHoldNo: 3,
    });
  });

  test('keeps each user separate on a shared terminal', () => {
    const storage = fakeStorage();
    const admin = { id: 1, username: 'admin', role: 'admin' };
    saveHeldOrders(cashier, [held(1)], 2, storage);
    saveHeldOrders(admin, [held(2)], 2, storage);

    expect(loadHeldOrders(cashier, storage).heldOrders.map((h) => h.id)).toEqual([1]);
    expect(loadHeldOrders(admin, storage).heldOrders.map((h) => h.id)).toEqual([2]);
  });

  test('removes the stored entry when no orders are held', () => {
    const storage = fakeStorage();
    saveHeldOrders(cashier, [held(1)], 2, storage);
    saveHeldOrders(cashier, [], 2, storage);

    expect(loadHeldOrders(cashier, storage)).toEqual({ heldOrders: [], nextHoldNo: 1 });
    expect(storage.size()).toBe(0);
  });

  test('survives storage that throws (blocked storage or full quota)', () => {
    const broken = {
      getItem: () => {
        throw new Error('blocked');
      },
      setItem: () => {
        throw new Error('quota');
      },
      removeItem: () => {
        throw new Error('blocked');
      },
    };

    expect(loadHeldOrders(cashier, broken)).toEqual({ heldOrders: [], nextHoldNo: 1 });
    expect(() => saveHeldOrders(cashier, [held(1)], 2, broken)).not.toThrow();
  });
});

describe('parseHeldOrdersState', () => {
  test('falls back to an empty state for missing or corrupt data', () => {
    expect(parseHeldOrdersState(null)).toEqual({ heldOrders: [], nextHoldNo: 1 });
    expect(parseHeldOrdersState('')).toEqual({ heldOrders: [], nextHoldNo: 1 });
    expect(parseHeldOrdersState('{ not json')).toEqual({ heldOrders: [], nextHoldNo: 1 });
    expect(parseHeldOrdersState('"text"')).toEqual({ heldOrders: [], nextHoldNo: 1 });
  });

  test('drops entries that could crash the cart', () => {
    const raw = JSON.stringify({
      heldOrders: [held(1), { id: 'x', items: [] }, { id: 2, items: [] }, null],
      nextHoldNo: 4,
    });

    expect(parseHeldOrdersState(raw)).toEqual({ heldOrders: [held(1)], nextHoldNo: 4 });
  });

  test('repairs missing optional fields and an invalid next hold number', () => {
    const raw = JSON.stringify({
      heldOrders: [{ id: 5, items: [{ itemId: 1, qty: 1 }] }],
      nextHoldNo: -3,
    });

    const state = parseHeldOrdersState(raw);
    expect(state.heldOrders[0]).toMatchObject({
      id: 5,
      label: 'Held order',
      orderType: 'dine_in',
      paymentMethod: 'cash',
      cashReceived: '',
      tableNo: '',
      customerName: '',
    });
    expect(state.nextHoldNo).toBe(1);
  });
});
