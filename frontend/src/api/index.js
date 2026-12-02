// One place for every API call. Pages never read mock files directly.
// VITE_USE_MOCK=true  -> data comes from src/mock/*.json (no backend needed)
// VITE_USE_MOCK=false -> data comes from the real backend (/api/...)
import menu from '../mock/menu.json';
import orders from '../mock/orders.json';
import reports from '../mock/reports.json';
import purchases from '../mock/purchases.json';

const USE_MOCK = import.meta.env.VITE_USE_MOCK !== 'false';
const wait = (data) => new Promise((resolve) => setTimeout(() => resolve(data), 200));

async function request(method, path, body) {
  const token = localStorage.getItem('token');
  const res = await fetch(`/api${path}`, {
    method,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error || res.statusText);
  return res.json();
}

export const api = {
  getMenu: () => (USE_MOCK ? wait(menu) : request('GET', '/menu')),
  getOrders: () => (USE_MOCK ? wait(orders) : request('GET', '/orders')),
  createOrder: (order) =>
    USE_MOCK ? wait({ ...order, id: Date.now(), order_no: orders.length + 1 }) : request('POST', '/orders', order),
  getSalesReport: () => (USE_MOCK ? wait(reports) : request('GET', '/reports/sales')),
  getMonthlyReport: () => (USE_MOCK ? wait(reports.monthly) : request('GET', '/reports/monthly')),
  getPurchaseItemsReport: () => (USE_MOCK ? wait(reports.purchase_items) : request('GET', '/reports/purchase-items')),
  getPurchases: () => (USE_MOCK ? wait(purchases) : request('GET', '/purchases')),
  // TODO: add the rest of the calls from the API table in the plan doc, same pattern.
};
