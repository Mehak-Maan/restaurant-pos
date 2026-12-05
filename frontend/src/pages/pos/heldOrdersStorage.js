// Held orders used to live only in React state, so a page reload (or a crash)
// silently dropped every held order. They are stored in localStorage now and
// scoped per signed-in user, so two accounts on one terminal never see each
// other's holds.

const STORAGE_PREFIX = 'pos:held-orders';
const EMPTY_STATE = { heldOrders: [], nextHoldNo: 1 };

// Username is the stable, readable identity; fall back to the user id.
export function getHeldOrdersStorageKey(user) {
  const username = typeof user?.username === 'string' ? user.username.trim() : '';
  const identity = username || (user?.id != null ? String(user.id) : '');
  return identity ? `${STORAGE_PREFIX}:${identity}` : `${STORAGE_PREFIX}:guest`;
}

function toText(value, fallback = '') {
  return typeof value === 'string' ? value : fallback;
}

function isPlainObject(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

// Only shape-checked holds are restored: a hand-edited or half-written entry
// must never reach setCart() and crash the POS screen.
function normalizeHeldOrder(raw) {
  if (!isPlainObject(raw)) return null;

  const id = Number(raw.id);
  if (!Number.isFinite(id)) return null;

  const items = Array.isArray(raw.items) ? raw.items.filter(isPlainObject) : [];
  if (items.length === 0) return null;

  return {
    id,
    label: toText(raw.label).trim() || 'Held order',
    items: items.map((line) => ({ ...line })),
    orderType: toText(raw.orderType, 'dine_in'),
    tableNo: toText(raw.tableNo),
    customerPhone: toText(raw.customerPhone),
    customerName: toText(raw.customerName),
    deliveryAddress: toText(raw.deliveryAddress),
    paymentMethod: toText(raw.paymentMethod, 'cash'),
    cashReceived:
      typeof raw.cashReceived === 'number' ? raw.cashReceived : toText(raw.cashReceived),
  };
}

export function parseHeldOrdersState(rawText) {
  if (typeof rawText !== 'string' || rawText === '') return { ...EMPTY_STATE };

  let parsed;
  try {
    parsed = JSON.parse(rawText);
  } catch {
    return { ...EMPTY_STATE };
  }
  if (!isPlainObject(parsed)) return { ...EMPTY_STATE };

  const heldOrders = Array.isArray(parsed.heldOrders)
    ? parsed.heldOrders.map(normalizeHeldOrder).filter(Boolean)
    : [];

  const rawNext = Number(parsed.nextHoldNo);
  const nextHoldNo =
    Number.isFinite(rawNext) && rawNext >= 1 ? Math.floor(rawNext) : EMPTY_STATE.nextHoldNo;

  return { heldOrders, nextHoldNo };
}

function defaultStorage() {
  try {
    return globalThis.localStorage;
  } catch {
    return null;
  }
}

export function loadHeldOrders(user, storage = defaultStorage()) {
  try {
    return parseHeldOrdersState(storage?.getItem(getHeldOrdersStorageKey(user)));
  } catch {
    // Private mode / blocked storage: start empty instead of breaking the screen.
    return { ...EMPTY_STATE };
  }
}

export function saveHeldOrders(user, heldOrders, nextHoldNo, storage = defaultStorage()) {
  const key = getHeldOrdersStorageKey(user);
  try {
    if (!Array.isArray(heldOrders) || heldOrders.length === 0) {
      storage?.removeItem(key);
      return;
    }
    storage?.setItem(key, JSON.stringify({ heldOrders, nextHoldNo }));
  } catch {
    // Quota or blocked storage: held orders simply stay in memory.
  }
}
