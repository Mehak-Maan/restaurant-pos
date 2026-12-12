import { describe, it, expect, vi, beforeEach } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import PosPage from '../pages/pos/PosPage.jsx';

const mocks = vi.hoisted(() => ({
  getPublicSettings: vi.fn(),
  getCustomers: vi.fn(),
  getMenu: vi.fn(),
  getOrders: vi.fn(),
  getFailedPrintJobs: vi.fn(),
  getShiftPreview: vi.fn(),
  closeShift: vi.fn(),
}));

vi.mock('../api', () => ({
  getLocalDateString: () => '2026-12-13',
  api: {
    getAuthUser: () => ({ id: 2, name: 'Cashier', username: 'cashier', role: 'cashier' }),
    getPublicSettings: (...args) => mocks.getPublicSettings(...args),
    getCustomers: (...args) => mocks.getCustomers(...args),
    getMenu: (...args) => mocks.getMenu(...args),
    getOrders: (...args) => mocks.getOrders(...args),
    getFailedPrintJobs: (...args) => mocks.getFailedPrintJobs(...args),
    getShiftPreview: (...args) => mocks.getShiftPreview(...args),
    closeShift: (...args) => mocks.closeShift(...args),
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

describe('Close Shift modal unpaid orders warning & error display', () => {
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
    mocks.getShiftPreview.mockReset().mockResolvedValue({
      openShift: { id: 1, opening_cash: 1000 },
      summary: {
        openingCash: 1000,
        salesTotal: 0,
        cashSalesGross: 0,
        cardSales: 0,
        onlineSales: 0,
        cashRefunds: 0,
        cardRefunds: 0,
        onlineRefunds: 0,
        expectedCash: 1000,
      },
      unpaid_orders_count: 0,
    });
    mocks.closeShift.mockReset();
  });

  it('shows unpaid_orders error alert in Close Shift modal, keeps modal open, and clears on reopen', async () => {
    const err = new Error(
      '2 unpaid order(s) in this shift. Mark them paid or cancel them before closing.'
    );
    err.status = 400;
    err.unpaid_orders = [12, 15];
    mocks.closeShift.mockRejectedValueOnce(err);

    render(
      <MemoryRouter>
        <PosPage user={{ id: 2, name: 'Cashier', role: 'cashier' }} onLogout={vi.fn()} />
      </MemoryRouter>
    );

    const openBtn = await screen.findByRole('button', { name: 'Close Shift' });
    fireEvent.click(openBtn);

    expect(await screen.findByText('Close Shift (Z-Report)')).toBeInTheDocument();
    expect(screen.queryByTestId('close-shift-unpaid-warning')).not.toBeInTheDocument();

    // Click Close Shift submit button inside modal (the last "Close Shift" button)
    const closeButtons = screen.getAllByRole('button', { name: 'Close Shift' });
    fireEvent.click(closeButtons[closeButtons.length - 1]);

    const alertBox = await screen.findByTestId('close-shift-error');
    expect(alertBox).toHaveTextContent(
      '2 unpaid order(s) in this shift. Mark them paid or cancel them before closing.'
    );
    expect(alertBox).toHaveTextContent('Order #12, #15');
    expect(alertBox).toHaveTextContent(
      "Today's Orders mein jaa kar Mark Paid ya Cancel karo, phir dobara Close Shift karo."
    );
    // Modal stays open
    expect(screen.getByText('Close Shift (Z-Report)')).toBeInTheDocument();

    // Cancel and reopen -> old error must be gone
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(screen.queryByText('Close Shift (Z-Report)')).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Close Shift' }));
    expect(await screen.findByText('Close Shift (Z-Report)')).toBeInTheDocument();
    expect(screen.queryByTestId('close-shift-error')).not.toBeInTheDocument();
  });

  it('shows preview warning when unpaid_orders_count > 0 and truncates > 10 unpaid orders with ...aur bhi', async () => {
    mocks.getShiftPreview.mockResolvedValue({
      openShift: { id: 1, opening_cash: 1000 },
      summary: {
        openingCash: 1000,
        salesTotal: 0,
        cashSalesGross: 0,
        cardSales: 0,
        onlineSales: 0,
        cashRefunds: 0,
        cardRefunds: 0,
        onlineRefunds: 0,
        expectedCash: 1000,
      },
      unpaid_orders_count: 3,
    });
    const err = new Error(
      '11 unpaid order(s) in this shift. Mark them paid or cancel them before closing.'
    );
    err.status = 400;
    err.unpaid_orders = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11];
    mocks.closeShift.mockRejectedValueOnce(err);

    render(
      <MemoryRouter>
        <PosPage user={{ id: 2, name: 'Cashier', role: 'cashier' }} onLogout={vi.fn()} />
      </MemoryRouter>
    );

    const openBtn = await screen.findByRole('button', { name: 'Close Shift' });
    fireEvent.click(openBtn);

    const warning = await screen.findByTestId('close-shift-unpaid-warning');
    expect(warning).toHaveTextContent(
      '3 unpaid order(s) hain. Close karne se pehle Mark Paid ya Cancel karo.'
    );

    const closeButtons = screen.getAllByRole('button', { name: 'Close Shift' });
    fireEvent.click(closeButtons[closeButtons.length - 1]);

    const alertBox = await screen.findByTestId('close-shift-error');
    await waitFor(() => {
      expect(alertBox).toHaveTextContent(
        'Order #1, #2, #3, #4, #5, #6, #7, #8, #9, #10 ...aur bhi'
      );
    });
  });
});
