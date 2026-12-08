import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import ZReportCard, { normalizeZReport } from '../components/ZReportCard.jsx';

describe('ZReportCard & normalizeZReport', () => {
  it('shows cash sales gross, cash refunds deducted from drawer, and card refunds separately', () => {
    render(
      <ZReportCard
        report={{
          openingCash: 1000,
          salesTotal: 0,
          cashSalesGross: 500,
          cardSales: 0,
          cashRefunds: 500,
          cardRefunds: 800,
          expectedCash: 1000,
          closingCash: 1000,
          variance: 0,
          ordersCount: 0,
          cancelledCount: 2,
        }}
      />
    );

    expect(screen.getByTestId('zreport-opening-cash')).toHaveTextContent('Rs 1,000');
    expect(screen.getByTestId('zreport-sales-total')).toHaveTextContent('Rs 0');
    expect(screen.getByTestId('zreport-cash-sales-gross')).toHaveTextContent('Rs 500');
    expect(screen.getByTestId('zreport-cash-refunds')).toHaveTextContent('-Rs 500');
    expect(screen.getByTestId('zreport-card-refunds')).toHaveTextContent('Rs 800');
    expect(screen.getByTestId('zreport-expected-cash')).toHaveTextContent('Rs 1,000');
    expect(screen.getByTestId('zreport-variance')).toHaveTextContent('Rs 0');
  });

  it('tracks online sales and online refunds without adding or deducting from cash drawer', () => {
    render(
      <ZReportCard
        report={{
          openingCash: 1000,
          salesTotal: 3400,
          cashSalesGross: 2000,
          cardSales: 0,
          onlineSales: 1400,
          cashRefunds: 0,
          cardRefunds: 0,
          onlineRefunds: 500,
          expectedCash: 3000,
          ordersCount: 2,
          cancelledCount: 1,
        }}
      />
    );

    expect(screen.getByTestId('zreport-online-sales')).toHaveTextContent('Rs 1,400');
    expect(screen.getByTestId('zreport-online-refunds')).toHaveTextContent('Rs 500');
    expect(screen.getByTestId('zreport-expected-cash')).toHaveTextContent('Rs 3,000');
  });

  it('normalizes snake_case shift payload from GET /shifts including summary fallback', () => {
    const normalized = normalizeZReport({
      id: 4,
      opening_cash: '2000.00',
      sales_total: '1500.00',
      cash_sales: '2000.00',
      card_sales: '0.00',
      refunds_total: '500.00',
      summary: {
        cashSalesGross: 2000,
        cashRefunds: 500,
        cardRefunds: 300,
        expectedCash: 3500,
      },
      orders_count: 3,
      cancelled_count: 1,
    });

    expect(normalized.cashSalesGross).toBe(2000);
    expect(normalized.cashRefunds).toBe(500);
    expect(normalized.cardRefunds).toBe(300);
    expect(normalized.expectedCash).toBe(3500);
  });
});
