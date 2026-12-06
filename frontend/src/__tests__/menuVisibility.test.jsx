import { describe, it, expect, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import MenuScreen from '../pages/pos/components/MenuScreen.jsx';

const sampleMenu = {
  categories: [
    {
      id: 10,
      name: 'BBQ',
      items: [
        {
          id: 101,
          category_id: 10,
          name_en: 'Chicken Tikka',
          name_ur: null,
          name_print: 'Chicken Tikka',
          is_available: true,
          variants: [{ id: 1001, variant_name: 'Full', price: 450 }],
        },
        {
          id: 102,
          category_id: 10,
          name_en: 'Mystery Platter',
          name_ur: null,
          name_print: 'Mystery Platter',
          is_available: true,
          variants: [
            { id: 1002, variant_name: 'Regular', price: null },
            { id: 1003, variant_name: 'Large', price: undefined },
          ],
        },
      ],
    },
  ],
  deals: [],
};

describe('MenuScreen unpriced item filtering', () => {
  it('hides unpriced items in Popular, All Items, Category, and Search tabs, and counts only visible items', async () => {
    const user = userEvent.setup();
    render(
      <MenuScreen
        menu={sampleMenu}
        orders={[]}
        cart={[]}
        search=""
        onSearchChange={vi.fn()}
        onSelectVariant={vi.fn()}
        onSelectDeal={vi.fn()}
      />
    );

    // Popular tab (default)
    expect(screen.getByText('Chicken Tikka')).toBeInTheDocument();
    expect(screen.queryByText('Mystery Platter')).not.toBeInTheDocument();

    // Category sidebar count should be 1, not 2
    const nav = screen.getByRole('navigation', { name: 'Menu categories' });
    const bbqButton = within(nav).getByRole('button', { name: /BBQ/i });
    expect(within(bbqButton).getByText('1')).toBeInTheDocument();

    const allButton = within(nav).getByRole('button', { name: /All Items/i });
    expect(within(allButton).getByText('1')).toBeInTheDocument();

    // All Items tab
    await user.click(allButton);
    expect(screen.getByText('Chicken Tikka')).toBeInTheDocument();
    expect(screen.queryByText('Mystery Platter')).not.toBeInTheDocument();

    // Category tab
    await user.click(bbqButton);
    expect(screen.getByText('Chicken Tikka')).toBeInTheDocument();
    expect(screen.queryByText('Mystery Platter')).not.toBeInTheDocument();
  });

  it('hides unpriced items during search', () => {
    render(
      <MenuScreen
        menu={sampleMenu}
        orders={[]}
        cart={[]}
        search="Platter"
        onSearchChange={vi.fn()}
        onSelectVariant={vi.fn()}
        onSelectDeal={vi.fn()}
      />
    );

    expect(screen.queryByText('Mystery Platter')).not.toBeInTheDocument();
    expect(screen.getByText(/No items or deals match/i)).toBeInTheDocument();
  });
});
