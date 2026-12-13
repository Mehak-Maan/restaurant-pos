import { describe, it, expect, vi, beforeEach } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import CashierCustomersModal from '../pages/pos/components/CashierCustomersModal.jsx';
import CustomersPage from '../pages/admin/CustomersPage.jsx';

const mocks = vi.hoisted(() => ({
  getCustomers: vi.fn(),
  getCustomer: vi.fn(),
  recordCustomerPayment: vi.fn(),
}));

vi.mock('../api', () => ({
  api: {
    getCustomers: (...args) => mocks.getCustomers(...args),
    getCustomer: (...args) => mocks.getCustomer(...args),
    recordCustomerPayment: (...args) => mocks.recordCustomerPayment(...args),
    createCustomer: vi.fn(),
    updateCustomer: vi.fn(),
    voidCustomerPayment: vi.fn(),
  },
}));

vi.mock('../components', async (importOriginal) => {
  const actual = await importOriginal();
  return {
    ...actual,
    useToast: () => ({
      success: vi.fn(),
      error: vi.fn(),
    }),
  };
});

describe('WapsiPaymentForm in CashierCustomersModal and CustomersPage', () => {
  beforeEach(() => {
    mocks.getCustomers.mockReset().mockResolvedValue([
      { id: 7, name: 'Haji Akram', phone: '03001112233', balance: 1250.5, is_active: true },
    ]);
    mocks.getCustomer.mockReset().mockResolvedValue({
      id: 7,
      name: 'Haji Akram',
      phone: '03001112233',
      balance: 1250.5,
      credit_orders_total: 1250.5,
      payments_total: 0,
      credit_orders: [],
      payments: [],
    });
    mocks.recordCustomerPayment.mockReset().mockResolvedValue({ ok: true });
  });

  it('does not show >0 error on load, fills Poora balance, computes Cash change, blocks < amount, hides on Card, and omits cash_received', async () => {
    render(<CashierCustomersModal open={true} onClose={vi.fn()} onShowToast={vi.fn()} />);

    fireEvent.click(await screen.findByText('Haji Akram'));
    const amountInput = await screen.findByLabelText(/Amount \(Rs\)/i);

    // Error must NOT be shown initially when empty
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();

    // Poora balance fills 1250.5
    fireEvent.click(screen.getByRole('button', { name: /Poora balance/i }));
    expect(amountInput).toHaveValue(1250.5);

    // Cash received field & quick buttons
    const cashInput = screen.getByLabelText(/Customer ne kitne diye \(Rs\)/i);
    fireEvent.change(cashInput, { target: { value: '1000' } });
    expect(screen.getByRole('alert')).toHaveTextContent('Cash received amount se kam hai');
    expect(screen.getByRole('button', { name: 'Record Payment' })).toBeDisabled();

    // Quick button 2,000 -> Change = Rs 749.5
    fireEvent.click(screen.getByRole('button', { name: '2,000' }));
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(screen.getByTestId('wapsi-cash-change')).toHaveTextContent('Rs 749.5');
    expect(screen.getByRole('button', { name: 'Record Payment' })).toBeEnabled();

    // Card hides Cash Received
    fireEvent.click(screen.getByRole('button', { name: 'Card' }));
    expect(screen.queryByLabelText(/Customer ne kitne diye \(Rs\)/i)).not.toBeInTheDocument();

    // Switch back to Cash and submit -> payload must NOT include cash_received
    fireEvent.click(screen.getByRole('button', { name: 'Cash' }));
    fireEvent.change(screen.getByLabelText(/Customer ne kitne diye \(Rs\)/i), {
      target: { value: '2000' },
    });
    fireEvent.change(screen.getByPlaceholderText(/Optional note/i), {
      target: { value: 'full wapsi' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Record Payment' }));

    await waitFor(() => {
      expect(mocks.recordCustomerPayment).toHaveBeenCalledWith(7, {
        amount: 1250.5,
        method: 'cash',
        note: 'full wapsi',
      });
    });
    const sentPayload = mocks.recordCustomerPayment.mock.calls[0][1];
    expect('cash_received' in sentPayload).toBe(false);

    // Form resets after success
    await waitFor(() => {
      expect(screen.getByLabelText(/Amount \(Rs\)/i)).toHaveValue(null);
      expect(screen.getByLabelText(/Customer ne kitne diye \(Rs\)/i)).toHaveValue(null);
      expect(screen.getByPlaceholderText(/Optional note/i)).toHaveValue('');
    });
  });

  it('renders Poora balance and Cash Received in Admin CustomersPage ledger modal', async () => {
    render(<CustomersPage />);

    const ledgerBtn = await screen.findByRole('button', { name: /Ledger/i });
    fireEvent.click(ledgerBtn);

    expect(await screen.findByRole('button', { name: /Poora balance/i })).toBeInTheDocument();
    expect(screen.getByLabelText(/Customer ne kitne diye \(Rs\)/i)).toBeInTheDocument();
  });
});
