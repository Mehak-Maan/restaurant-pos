// One place for every API call. Pages never read mock files directly.
// VITE_USE_MOCK=true  -> data comes from src/mock/*.json (no backend needed)
// VITE_USE_MOCK=false -> data comes from the real backend (/api/...)
import menu from '../mock/menu.json';
import initialOrders from '../mock/orders.json';
import reports from '../mock/reports.json';
import purchases from '../mock/purchases.json';

const USE_MOCK = import.meta.env.VITE_USE_MOCK !== 'false';
const MOCK_ADMIN_PIN = import.meta.env.VITE_ADMIN_PIN || '1234';
const wait = (data) => new Promise((resolve) => setTimeout(() => resolve(data), 200));

const TOKEN_STORAGE_KEY = 'token';
const USER_STORAGE_KEY = 'user';

// Auth state kept in memory and synced with localStorage so refreshes keep login
let authToken = localStorage.getItem(TOKEN_STORAGE_KEY) || null;
let authUser = (() => {
  try {
    const raw = localStorage.getItem(USER_STORAGE_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
})();

let unauthorizedHandler = null;

function setAuthSession(token, user) {
  authToken = token || null;
  authUser = user || null;
  if (authToken) {
    localStorage.setItem(TOKEN_STORAGE_KEY, authToken);
  } else {
    localStorage.removeItem(TOKEN_STORAGE_KEY);
  }
  if (authUser) {
    localStorage.setItem(USER_STORAGE_KEY, JSON.stringify(authUser));
  } else {
    localStorage.removeItem(USER_STORAGE_KEY);
  }
}

function clearAuthSession() {
  setAuthSession(null, null);
}

function notifyUnauthorized() {
  clearAuthSession();
  if (typeof unauthorizedHandler === 'function') {
    unauthorizedHandler();
  }
}

// In-memory stores for mock mode so orders and print jobs persist during the session
const mockOrders = initialOrders.map((order) => ({
  ...order,
  items: order.items ? order.items.map((item) => ({ ...item })) : [],
}));

// Simulated print_jobs store; mockPrintFailMode can be 'none' | 'kitchen' | 'cashier' | 'both'
const mockPrintJobs = [];
let mockPrintFailMode = 'none';
let nextPrintJobId = 1;

function shouldFailPrinter(printer) {
  if (mockPrintFailMode === 'both') return true;
  return mockPrintFailMode === printer;
}

export function getLocalDateString() {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function clonePrintJob(job) {
  return { ...job };
}

function getJobsForOrder(orderId) {
  return mockPrintJobs
    .filter((job) => Number(job.order_id) === Number(orderId))
    .sort((a, b) => b.id - a.id)
    .map(clonePrintJob);
}

function cloneOrder(order) {
  return {
    ...order,
    items: order.items ? order.items.map((item) => ({ ...item })) : [],
    print_jobs: getJobsForOrder(order.id),
  };
}

function buildMockCatalogLookup() {
  const variantsById = new Map();
  for (const category of menu.categories) {
    for (const item of category.items) {
      for (const variant of item.variants) {
        variantsById.set(variant.id, {
          item_name: item.name_en,
          variant_name: variant.variant_name,
          unit_price: Number(variant.price),
        });
      }
    }
  }

  const dealsById = new Map();
  for (const deal of menu.deals) {
    dealsById.set(deal.id, {
      item_name: deal.name,
      variant_name: null,
      unit_price: Number(deal.price),
    });
  }

  return { variantsById, dealsById };
}

function mockLogin(username, password) {
  if (!USE_MOCK) {
    return Promise.reject(new Error('Mock login disabled'));
  }

  // Test users exist ONLY in mock mode
  const mockTestUsers = [
    {
      id: 1,
      name: 'Admin',
      username: 'admin',
      pass: 'admin123',
      role: 'admin',
    },
    {
      id: 2,
      name: 'Rabia',
      username: 'cashier',
      pass: 'cashier123',
      role: 'cashier',
    },
  ];

  const cleanUsername = String(username || '').trim();
  const match = mockTestUsers.find(
    (u) => u.username === cleanUsername && u.pass === password
  );

  if (!match) {
    return new Promise((_, reject) =>
      setTimeout(() => reject(new Error('Invalid username or password')), 200)
    );
  }

  const user = {
    id: match.id,
    name: match.name,
    username: match.username,
    role: match.role,
  };
  const header = btoa(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
  const payload = btoa(
    JSON.stringify({
      id: user.id,
      role: user.role,
      exp: Math.floor(Date.now() / 1000) + 60 * 60 * 12,
    })
  );
  const token = `${header}.${payload}.mock-sig`;

  setAuthSession(token, user);
  return wait({ token, user });
}

function mockGetMe() {
  if (!USE_MOCK) {
    return Promise.reject(new Error('Mock auth disabled'));
  }

  if (!authToken) {
    notifyUnauthorized();
    return Promise.reject(new Error('Login required'));
  }

  try {
    const parts = authToken.split('.');
    if (parts.length === 3) {
      const payload = JSON.parse(atob(parts[1]));
      if (payload.exp && payload.exp * 1000 < Date.now()) {
        notifyUnauthorized();
        return Promise.reject(new Error('Session expired'));
      }
    }
  } catch {
    notifyUnauthorized();
    return Promise.reject(new Error('Invalid session token'));
  }

  if (!authUser) {
    notifyUnauthorized();
    return Promise.reject(new Error('Session user not found'));
  }

  return wait({ ...authUser });
}

function mockGetOrders({ date, status, type } = {}) {
  const filtered = mockOrders.filter((order) => {
    if (date && order.order_date !== date) return false;
    if (status) {
      const normalizedStatus = order.status === 'pending' ? 'placed' : order.status;
      const targetStatus = status === 'pending' ? 'placed' : status;
      if (normalizedStatus !== targetStatus) return false;
    }
    if (type && order.order_type !== type) return false;
    return true;
  });

  // Newest first (by created_at, then order_no, then id)
  filtered.sort((a, b) => {
    const timeA = a.created_at ? Date.parse(a.created_at) : 0;
    const timeB = b.created_at ? Date.parse(b.created_at) : 0;
    if (timeB !== timeA) return timeB - timeA;
    if ((b.order_no || 0) !== (a.order_no || 0)) {
      return (b.order_no || 0) - (a.order_no || 0);
    }
    return (b.id || 0) - (a.id || 0);
  });

  return wait(filtered.map(cloneOrder));
}

function mockGetOrder(id) {
  const found = mockOrders.find((order) => Number(order.id) === Number(id));
  if (!found) {
    return Promise.reject(new Error('Order not found'));
  }
  return wait(cloneOrder(found));
}

function mockCreateOrder(payload) {
  const { variantsById, dealsById } = buildMockCatalogLookup();
  const orderDate = getLocalDateString();

  const todaysOrderNos = mockOrders
    .filter((o) => o.order_date === orderDate)
    .map((o) => Number(o.order_no) || 0);
  const nextOrderNo =
    todaysOrderNos.length > 0 ? Math.max(...todaysOrderNos) + 1 : 1;

  const nextId =
    mockOrders.length > 0
      ? Math.max(...mockOrders.map((o) => Number(o.id) || 0)) + 1
      : 1;

  const resolvedItems = (payload.items || []).map((line) => {
    const info = line.deal_id
      ? dealsById.get(line.deal_id)
      : variantsById.get(line.variant_id);

    const unitPrice = info ? info.unit_price : 0;
    const qty = Number(line.qty) || 1;

    return {
      ...(line.deal_id ? { deal_id: line.deal_id } : { variant_id: line.variant_id }),
      item_name: info ? info.item_name : 'Unknown Item',
      variant_name: info ? info.variant_name : null,
      qty,
      unit_price: unitPrice,
      line_total: unitPrice * qty,
      notes: line.notes || null,
    };
  });

  const subtotal = resolvedItems.reduce((sum, item) => sum + item.line_total, 0);
  const discount = Math.max(0, Number(payload.discount) || 0);
  const total = Math.max(0, subtotal - discount);

  const created = {
    id: nextId,
    order_date: orderDate,
    order_no: nextOrderNo,
    order_type: payload.order_type,
    table_no: payload.order_type === 'dine_in' ? payload.table_no || null : null,
    customer_phone:
      payload.order_type === 'delivery' ? payload.customer_phone || null : null,
    delivery_address:
      payload.order_type === 'delivery' ? payload.delivery_address || null : null,
    status: 'placed',
    subtotal,
    discount,
    tax_percent: 0,
    tax_amount: 0,
    service_charge: 0,
    delivery_charge: 0,
    total,
    payment_method: payload.payment_method || 'cash',
    payment_status: payload.payment_method ? 'paid' : 'unpaid',
    created_at: new Date().toISOString(),
    items: resolvedItems,
  };

  mockOrders.push(created);

  // Queue 2 print jobs (cashier + kitchen) starting as pending, then resolve asynchronously
  const nowIso = new Date().toISOString();
  const createdJobs = ['cashier', 'kitchen'].map((printer) => {
    const job = {
      id: nextPrintJobId++,
      order_id: created.id,
      order_no: created.order_no,
      printer,
      is_reprint: false,
      status: 'pending',
      retries: 0,
      last_error: null,
      created_at: nowIso,
      printed_at: null,
    };
    mockPrintJobs.push(job);
    return job;
  });

  setTimeout(() => {
    for (const job of createdJobs) {
      if (shouldFailPrinter(job.printer)) {
        job.status = 'failed';
        job.last_error = `${
          job.printer === 'cashier' ? 'Cashier' : 'Kitchen'
        } printer offline (simulated failure)`;
      } else {
        job.status = 'printed';
        job.last_error = null;
        job.printed_at = new Date().toISOString();
      }
    }
  }, 700);

  return wait(cloneOrder(created));
}

function mockUpdateOrderStatus(id, status) {
  const index = mockOrders.findIndex((order) => Number(order.id) === Number(id));
  if (index === -1) {
    return Promise.reject(new Error('Order not found'));
  }
  mockOrders[index] = { ...mockOrders[index], status };
  return wait(cloneOrder(mockOrders[index]));
}

function mockUpdateOrderPayment(id, payment) {
  const index = mockOrders.findIndex((order) => Number(order.id) === Number(id));
  if (index === -1) {
    return Promise.reject(new Error('Order not found'));
  }
  mockOrders[index] = {
    ...mockOrders[index],
    ...(payment.payment_method !== undefined
      ? { payment_method: payment.payment_method }
      : {}),
    ...(payment.payment_status !== undefined
      ? { payment_status: payment.payment_status }
      : {}),
  };
  return wait(cloneOrder(mockOrders[index]));
}

function mockReprintOrder(orderId, printer) {
  const order = mockOrders.find((o) => Number(o.id) === Number(orderId));
  if (!order) {
    return Promise.reject(new Error('Order not found'));
  }
  if (printer !== 'cashier' && printer !== 'kitchen') {
    return Promise.reject(new Error('Invalid printer'));
  }

  const failed = shouldFailPrinter(printer);
  const errorMsg = failed
    ? `${printer === 'cashier' ? 'Cashier' : 'Kitchen'} printer not responding (simulated failure)`
    : null;

  const job = {
    id: nextPrintJobId++,
    order_id: order.id,
    order_no: order.order_no,
    printer,
    is_reprint: true,
    status: failed ? 'failed' : 'printed',
    retries: 0,
    last_error: errorMsg,
    created_at: new Date().toISOString(),
    printed_at: failed ? null : new Date().toISOString(),
  };
  mockPrintJobs.push(job);

  if (failed) {
    return new Promise((_, reject) =>
      setTimeout(() => reject(new Error(errorMsg)), 250)
    );
  }
  return wait(clonePrintJob(job));
}

function mockGetFailedPrintJobs() {
  const failed = mockPrintJobs
    .filter((job) => job.status === 'failed')
    .sort((a, b) => b.id - a.id)
    .map(clonePrintJob);
  return wait(failed);
}

function mockRetryPrintJob(jobId) {
  const job = mockPrintJobs.find((j) => Number(j.id) === Number(jobId));
  if (!job) {
    return Promise.reject(new Error('Print job not found'));
  }

  job.retries += 1;
  if (shouldFailPrinter(job.printer)) {
    job.status = 'failed';
    job.last_error = `${
      job.printer === 'cashier' ? 'Cashier' : 'Kitchen'
    } printer still offline (attempt #${job.retries})`;
    return new Promise((_, reject) =>
      setTimeout(() => reject(new Error(job.last_error)), 250)
    );
  }

  job.status = 'printed';
  job.last_error = null;
  job.printed_at = new Date().toISOString();
  return wait(clonePrintJob(job));
}

async function request(method, path, body) {
  const token = authToken || localStorage.getItem(TOKEN_STORAGE_KEY);
  const res = await fetch(`/api${path}`, {
    method,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });

  if (res.status === 401 && path !== '/auth/login') {
    notifyUnauthorized();
  }

  if (!res.ok) {
    throw new Error((await res.json().catch(() => ({}))).error || res.statusText);
  }
  return res.json();
}

export const api = {
  isMock: USE_MOCK,
  getAuthToken: () => authToken,
  getAuthUser: () => authUser,
  onUnauthorized: (handler) => {
    unauthorizedHandler = handler;
    return () => {
      if (unauthorizedHandler === handler) unauthorizedHandler = null;
    };
  },
  login: async (username, password) => {
    if (USE_MOCK) return mockLogin(username, password);
    const data = await request('POST', '/auth/login', { username, password });
    setAuthSession(data.token, data.user);
    return data;
  },
  getMe: async () => {
    if (USE_MOCK) return mockGetMe();
    const user = await request('GET', '/auth/me');
    setAuthSession(authToken, user);
    return user;
  },
  logout: () => {
    clearAuthSession();
  },
  getMockPrintFailMode: () => mockPrintFailMode,
  setMockPrintFailMode: (mode) => {
    mockPrintFailMode = mode;
  },
  getMenu: () => (USE_MOCK ? wait(menu) : request('GET', '/menu')),
  getOrders: (params = {}) => {
    if (USE_MOCK) return mockGetOrders(params);
    const qs = new URLSearchParams();
    if (params.date) qs.set('date', params.date);
    if (params.status) qs.set('status', params.status);
    if (params.type) qs.set('type', params.type);
    const query = qs.toString();
    return request('GET', `/orders${query ? `?${query}` : ''}`);
  },
  getOrder: (id) =>
    USE_MOCK ? mockGetOrder(id) : request('GET', `/orders/${id}`),
  createOrder: (order) =>
    USE_MOCK ? mockCreateOrder(order) : request('POST', '/orders', order),
  updateOrderStatus: (id, status) =>
    USE_MOCK
      ? mockUpdateOrderStatus(id, status)
      : request('PATCH', `/orders/${id}/status`, { status }),
  updateOrderPayment: (id, payment) =>
    USE_MOCK
      ? mockUpdateOrderPayment(id, payment)
      : request('PATCH', `/orders/${id}/payment`, payment),
  reprintOrder: (orderId, printer) =>
    USE_MOCK
      ? mockReprintOrder(orderId, printer)
      : request('POST', `/orders/${orderId}/reprint`, { printer }),
  getFailedPrintJobs: () =>
    USE_MOCK
      ? mockGetFailedPrintJobs()
      : request('GET', '/print-jobs?status=failed'),
  retryPrintJob: (jobId) =>
    USE_MOCK
      ? mockRetryPrintJob(jobId)
      : request('POST', `/print-jobs/${jobId}/retry`),
  verifyAdminPin: (pin) => {
    if (USE_MOCK) {
      return String(pin).trim() === MOCK_ADMIN_PIN
        ? wait({ ok: true })
        : new Promise((_, reject) =>
            setTimeout(() => reject(new Error('Incorrect admin PIN')), 150)
          );
    }
    return request('POST', '/auth/verify-pin', { pin });
  },
  getSalesReport: () => (USE_MOCK ? wait(reports) : request('GET', '/reports/sales')),
  getMonthlyReport: () => (USE_MOCK ? wait(reports.monthly) : request('GET', '/reports/monthly')),
  getPurchaseItemsReport: () => (USE_MOCK ? wait(reports.purchase_items) : request('GET', '/reports/purchase-items')),
  getPurchases: () => (USE_MOCK ? wait(purchases) : request('GET', '/purchases')),
  // TODO: add the rest of the calls from the API table in the plan doc, same pattern.
};
