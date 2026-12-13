import { describe, it, expect, vi, beforeEach } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import OrderDetailModal from '../pages/pos/components/OrderDetailModal.jsx';

const mocks = vi.hoisted(() => ({
  getOrder: vi.fn(),
  updateOrderPayment: vi.fn(),
  convertOrderToCredit: vi.fn(),
  getCustomers: vi.fn(),
  createCustomer: vi.fn(),
  getPublicSettings: vi.fn(),
}));

vi.mock('../api', () => ({
  api: {
    getAuthUser: () => ({ id: 2, name: 'Cashier', role: 'cashier' }),
    getOrder: (...args) => mocks.getOrder(...args),
    updateOrderPayment: (...args) => mocks.updateOrderPayment(...args),
    convertOrderToCredit: (...args) => mocks.convertOrderToCredit(...args),
    getCustomers: (...args) => mocks.getCustomers(...args),
    createCustomer: (...args) => mocks.createCustomer(...args),
    getPublicSettings: (...args) => mocks.getPublicSettings(...args),
  },
}));

const unpaidOrder = {
  id: 50,
  order_no: 50,
  serial_no: 50,
  order_type: 'dine_in',
  table_no: '4',
  status: 'pending',
  payment_method: null,
  payment_status: 'unpaid',
  subtotal: 1000,
  discount: 0,
  tax_amount: 0,
  service_charge: 0,
  delivery_charge: 0,
  total: 1000,
  items: [{ id: 1, item_name: 'Karahi', variant_name: 'Half', qty: 1, line_total: 1000 }],
};

describe('OrderDetailModal Cash Amount Received and Baaqi Udhar', () => {
  beforeEach(() => {
    mocks.getOrder.mockReset().mockResolvedValue({ ...unpaidOrder });
    mocks.updateOrderPayment.mockReset();
    mocks.convertOrderToCredit.mockReset();
    mocks.getCustomers.mockReset().mockResolvedValue([
      { id: 7, name: 'Haji Akram', phone: '03001112233', balance: 500, is_active: true },
    ]);
    mocks.createCustomer.mockReset();
    mocks.getPublicSettings.mockReset().mockResolvedValue({ allow_credit: false });
  });

  it('shows Amount Received & live Change on Cash, disables Mark Paid when < total, sends amount_received, and hides on Card', async () => {
    mocks.updateOrderPayment.mockResolvedValue({
      ...unpaidOrder,
      payment_method: 'cash',
      payment_status: 'paid',
      amount_received: 1500,
    });

    render(
      <OrderDetailModal
        orderId={50}
        allowCredit={false}
        onClose={vi.fn()}
        onOrderUpdated={vi.fn()}
        onReprint={vi.fn()}
        onRepeatOrder={vi.fn()}
      />
    );

    const cashInput = await screen.findByLabelText(/Amount Received \(Rs\)/i);
    expect(screen.getByRole('button', { name: 'Exact' })).toBeInTheDocument();

    fireEvent.change(cashInput, { target: { value: '800' } });
    expect(screen.getByRole('alert')).toHaveTextContent('Amount received is less than total');
    expect(screen.getByRole('button', { name: 'Mark Paid' })).toBeDisabled();

    fireEvent.change(cashInput, { target: { value: '1500' } });
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(screen.getByText('Rs 500')).toBeInTheDocument();
    const markPaidBtn = screen.getByRole('button', { name: 'Mark Paid' });
    expect(markPaidBtn).toBeEnabled();

    // Switching to Card hides Amount Received
    fireEvent.click(screen.getByRole('button', { name: 'Card' }));
    expect(screen.queryByLabelText(/Amount Received \(Rs\)/i)).not.toBeInTheDocument();

    // Switch back to Cash and submit
    fireEvent.click(screen.getByRole('button', { name: 'Cash' }));
    fireEvent.change(screen.getByLabelText(/Amount Received \(Rs\)/i), {
      target: { value: '1500' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Mark Paid' }));

    await waitFor(() => {
      expect(mocks.updateOrderPayment).toHaveBeenCalledWith(50, {
        payment_method: 'cash',
        payment_status: 'paid',
        amount_received: 1500,
      });
    });
  });

  it('hides Baaqi Udhar when allowCredit is false, and on paid orders', async () => {
    render(
      <OrderDetailModal
        orderId={50}
        allowCredit={false}
        onClose={vi.fn()}
        onOrderUpdated={vi.fn()}
        onReprint={vi.fn()}
        onRepeatOrder={vi.fn()}
      />
    );

    await screen.findByRole('button', { name: 'Mark Paid' });
    expect(screen.queryByRole('button', { name: 'Baaqi Udhar' })).not.toBeInTheDocument();
  });

  it('converts unpaid order to Baaqi Udhar with customer + paid_now, shows 400 error in modal, and updates on success', async () => {
    mocks.convertOrderToCredit
      .mockRejectedValueOnce(new Error('Customer credit limit exceeded'))
      .mockResolvedValueOnce({
        ...unpaidOrder,
        payment_method: 'credit',
        payment_status: 'unpaid',
        customer_id: 7,
        customer_name: 'Haji Akram',
        credit_paid_now: 400,
        credit_paid_now_method: 'cash',
        credit_balance_due: 600,
        customer_balance_after: 1100,
      });

    const onOrderUpdated = vi.fn();
    render(
      <OrderDetailModal
        orderId={50}
        allowCredit={true}
        customers={[
          { id: 7, name: 'Haji Akram', phone: '03001112233', balance: 500, is_active: true },
        ]}
        onClose={vi.fn()}
        onOrderUpdated={onOrderUpdated}
        onReprint={vi.fn()}
        onRepeatOrder={vi.fn()}
      />
    );

    const baaqiBtn = await screen.findByRole('button', { name: 'Baaqi Udhar' });
    fireEvent.click(baaqiBtn);

    fireEvent.click(screen.getByText('Haji Akram'));
    fireEvent.change(screen.getByLabelText(/Abhi kitne paise de raha hai/i), {
      target: { value: '400' },
    });
    const cashBtns = screen.getAllByRole('button', { name: 'Cash' });
    fireEvent.click(cashBtns[cashBtns.length - 1]);

    expect(screen.getByTestId('convert-baqi-udhar')).toHaveTextContent('Rs 600');

    // First attempt -> 400 error stays in modal
    fireEvent.click(screen.getByRole('button', { name: 'Confirm Baaqi Udhar' }));
    expect(await screen.findByText('Customer credit limit exceeded')).toBeInTheDocument();

    // Second attempt -> success updates to credit view without Mark Paid
    fireEvent.click(screen.getByRole('button', { name: 'Confirm Baaqi Udhar' }));

    await waitFor(() => {
      expect(mocks.convertOrderToCredit).toHaveBeenLastCalledWith(50, {
        customer_id: 7,
        paid_now: 400,
        paid_now_method: 'cash',
      });
    });

    expect(await screen.findByText(/UDHAR – Haji Akram/i)).toBeInTheDocument();
    expect(screen.getByText('Balance due (this order)')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Mark Paid' })).not.toBeInTheDocument();
    expect(onOrderUpdated).toHaveBeenCalledTimes(1);
  });
});
