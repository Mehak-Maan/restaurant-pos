import { describe, it, expect, vi, beforeEach } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { ToastProvider } from '../components';
import SalesHistoryPage from '../pages/admin/SalesHistoryPage.jsx';

const mocks = vi.hoisted(() => ({
  getOrders: vi.fn(),
  getUsers: vi.fn(),
  getShiftPreview: vi.fn(),
  getShifts: vi.fn(),
}));

vi.mock('../api', () => ({
  api: {
    getOrders: (...args) => mocks.getOrders(...args),
    getUsers: (...args) => mocks.getUsers(...args),
    getShiftPreview: (...args) => mocks.getShiftPreview(...args),
    getShifts: (...args) => mocks.getShifts(...args),
  },
}));

describe('SalesHistoryPage Serial column and order detail modal', () => {
  beforeEach(() => {
    mocks.getUsers.mockResolvedValue([]);
    mocks.getShiftPreview.mockResolvedValue({ openShift: null, summary: null });
    mocks.getShifts.mockResolvedValue([]);
    mocks.getOrders.mockResolvedValue([
      {
        id: 1,
        serial_no: 1534,
        order_no: 7,
        order_date: '2026-12-09',
        cashier_name: 'Rabia',
        order_type: 'dine_in',
        table_no: '5',
        payment_status: 'paid',
        payment_method: 'cash',
        status: 'completed',
        subtotal: 700,
        discount: 0,
        tax_amount: 0,
        service_charge: 0,
        delivery_charge: 0,
        total: 700,
        items: [{ item_name: 'Zinger Burger', qty: 2, unit_price: 350, line_total: 700 }],
      },
      {
        id: 2,
        serial_no: null,
        order_no: 1,
        order_date: '2026-11-01',
        cashier_name: 'Ali',
        order_type: 'takeaway',
        payment_status: 'unpaid',
        status: 'placed',
        subtotal: 350,
        discount: 0,
        tax_amount: 0,
        service_charge: 0,
        delivery_charge: 0,
        total: 350,
        items: [{ item_name: 'Zinger Burger', qty: 1, unit_price: 350, line_total: 350 }],
      },
    ]);
  });

  it('renders Serial column before Order # and displays "-" when serial_no is missing', async () => {
    render(
      <ToastProvider>
        <SalesHistoryPage />
      </ToastProvider>
    );

    await waitFor(() => {
      expect(screen.getByText('#1534')).toBeInTheDocument();
    });

    const headers = screen.getAllByRole('columnheader').map((th) => th.textContent.trim());
    const serialIdx = headers.indexOf('Serial');
    const orderIdx = headers.indexOf('Order #');
    expect(serialIdx).toBeGreaterThan(-1);
    expect(orderIdx).toBeGreaterThan(-1);
    expect(serialIdx).toBeLessThan(orderIdx);

    const rows = screen.getAllByRole('row').slice(1);
    const firstCells = within(rows[0]).getAllByRole('cell');
    expect(firstCells[serialIdx].textContent.trim()).toBe('#1534');
    expect(firstCells[orderIdx].textContent.trim()).toBe('#7');

    const secondCells = within(rows[1]).getAllByRole('cell');
    expect(secondCells[serialIdx].textContent.trim()).toBe('-');
    expect(secondCells[orderIdx].textContent.trim()).toBe('#1');

    // Clicking the first row opens the Order Detail Modal with Serial #1534 · Order #7
    fireEvent.click(rows[0]);
    expect(await screen.findByText('Serial #1534 · Order #7')).toBeInTheDocument();
  });
});
