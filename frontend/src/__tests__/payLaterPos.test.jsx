import { describe, it, expect, vi, beforeEach } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import PosPage from '../pages/pos/PosPage.jsx';
import { loadActiveCart, saveActiveCart } from '../pages/pos/activeCartStorage.js';

const mocks = vi.hoisted(() => ({
  getPublicSettings: vi.fn(),
  getCustomers: vi.fn(),
  getMenu: vi.fn(),
  getOrders: vi.fn(),
  getFailedPrintJobs: vi.fn(),
  createOrder: vi.fn(),
}));

vi.mock('../api', () => ({
  getLocalDateString: () => '2026-12-12',
  api: {
    getAuthUser: () => ({ id: 2, name: 'Cashier', username: 'cashier', role: 'cashier' }),
    getPublicSettings: (...args) => mocks.getPublicSettings(...args),
    getCustomers: (...args) => mocks.getCustomers(...args),
    getMenu: (...args) => mocks.getMenu(...args),
    getOrders: (...args) => mocks.getOrders(...args),
    getFailedPrintJobs: (...args) => mocks.getFailedPrintJobs(...args),
    createOrder: (...args) => mocks.createOrder(...args),
  },
}));

const sampleMenu = {
  categories: [
    {
      id: 1,
      name: 'BBQ',
      items: [
        {
          id: 10,
          name_en: 'Chicken Tikka',
          name_ur: '',
          is_available: true,
          variants: [{ id: 101, variant_name: 'Full', price: 1000, is_available: true }],
        },
      ],
    },
  ],
  deals: [],
};

describe('POS Pay Later (Baad mein) payment option & order type defaults', () => {
  beforeEach(() => {
    localStorage.clear();
    mocks.getPublicSettings.mockReset().mockResolvedValue({
      allow_credit: false,
      tax_percent: 0,
      service_charge_percent: 0,
      delivery_charge: 0,
      auto_print: true,
    });
    mocks.getCustomers.mockReset().mockResolvedValue([]);
    mocks.getMenu.mockReset().mockResolvedValue(sampleMenu);
    mocks.getOrders.mockReset().mockResolvedValue([]);
    mocks.getFailedPrintJobs.mockReset().mockResolvedValue([]);
    mocks.createOrder.mockReset().mockResolvedValue({
      id: 901,
      order_no: 45,
      serial_no: 45,
      order_type: 'dine_in',
      table_no: '5',
      total: 1000,
      payment_method: null,
      payment_status: 'unpaid',
      printing: 'auto',
      print_status: { receipt: 'printed', kitchen: 'printed' },
    });
  });

  it('defaults Dine-in to Pay Later, hides Amount Received, and switches defaults on Takeaway/Delivery', async () => {
    render(
      <MemoryRouter>
        <PosPage user={{ id: 2, name: 'Cashier', role: 'cashier' }} onLogout={vi.fn()} />
      </MemoryRouter>
    );

    const itemBtn = await screen.findByRole('button', { name: /Chicken Tikka/i });
    fireEvent.click(itemBtn);

    const payLaterBtn = screen.getByRole('button', { name: 'Pay Later' });
    const cashBtn = screen.getByRole('button', { name: 'Cash' });
    const onlineBtn = screen.getByRole('button', { name: 'Online' });

    expect(payLaterBtn.className).toContain('text-[#EA580C]');
    expect(screen.queryByLabelText(/Amount Received/i)).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Takeaway' }));
    expect(cashBtn.className).toContain('text-[#EA580C]');
    expect(screen.getByLabelText(/Amount Received/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Delivery' }));
    expect(onlineBtn.className).toContain('text-[#EA580C]');
    expect(screen.queryByLabelText(/Amount Received/i)).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Dine-in' }));
    expect(payLaterBtn.className).toContain('text-[#EA580C]');
    expect(screen.queryByLabelText(/Amount Received/i)).not.toBeInTheDocument();
  });

  it('shows Baad mein (Unpaid) in review modal and omits payment_method & amount_received on Pay Later submit', async () => {
    render(
      <MemoryRouter>
        <PosPage user={{ id: 2, name: 'Cashier', role: 'cashier' }} onLogout={vi.fn()} />
      </MemoryRouter>
    );

    const itemBtn = await screen.findByRole('button', { name: /Chicken Tikka/i });
    fireEvent.click(itemBtn);

    fireEvent.change(screen.getByLabelText(/Table Number/i), { target: { value: '5' } });
    fireEvent.click(screen.getByRole('button', { name: /Place Order · Rs 1,000/i }));

    const dialog = await screen.findByRole('dialog');
    expect(dialog).toHaveTextContent('Baad mein (Unpaid)');
    expect(dialog).not.toHaveTextContent(/Cash Received:/i);

    fireEvent.click(screen.getByRole('button', { name: /Confirm & Place Order/i }));

    await waitFor(() => {
      expect(mocks.createOrder).toHaveBeenCalledTimes(1);
    });

    const payload = mocks.createOrder.mock.calls[0][0];
    expect(payload.order_type).toBe('dine_in');
    expect(payload.table_no).toBe('5');
    expect('payment_method' in payload).toBe(false);
    expect('amount_received' in payload).toBe(false);
    expect('customer_id' in payload).toBe(false);
    expect('paid_now' in payload).toBe(false);
  });

  it('restores later in activeCartStorage and falls back unknown paymentMethod to orderType default', () => {
    const store = new Map();
    const storage = {
      getItem: (k) => (store.has(k) ? store.get(k) : null),
      setItem: (k, v) => store.set(k, v),
      removeItem: (k) => store.delete(k),
    };
    const user = { id: 2 };

    saveActiveCart(
      user,
      {
        items: [{ type: 'variant', variant_id: 101, qty: 1, notes: '' }],
        orderType: 'dine_in',
        paymentMethod: 'later',
      },
      storage,
      1000
    );
    expect(loadActiveCart(user, storage, 1000)?.paymentMethod).toBe('later');

    storage.setItem(
      'pos:active-cart:2',
      JSON.stringify({
        savedAt: 1000,
        items: [{ type: 'variant', variant_id: 101, qty: 1, notes: '' }],
        orderType: 'takeaway',
        paymentMethod: 'bogus_method',
      })
    );
    expect(loadActiveCart(user, storage, 1000)?.paymentMethod).toBe('cash');

    storage.setItem(
      'pos:active-cart:2',
      JSON.stringify({
        savedAt: 1000,
        items: [{ type: 'variant', variant_id: 101, qty: 1, notes: '' }],
        orderType: 'dine_in',
        paymentMethod: 'bogus_method',
      })
    );
    expect(loadActiveCart(user, storage, 1000)?.paymentMethod).toBe('later');
  });
});
