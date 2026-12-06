import { describe, it, expect, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import MenuScreen from '../pages/pos/components/MenuScreen.jsx';
import VariantPickerModal from '../pages/pos/components/VariantPickerModal.jsx';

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

  it('hides null-price variants from quick-size buttons and tooltips so Rs 0 never appears', () => {
    const partialMenu = {
      categories: [
        {
          id: 20,
          name: 'Pizza Traditional',
          items: [
            {
              id: 201,
              category_id: 20,
              name_en: 'Special Pizza',
              name_ur: null,
              name_print: 'Special Pizza',
              is_available: true,
              variants: [
                { id: 2001, variant_name: 'S', price: 550 },
                { id: 2002, variant_name: 'M', price: 1000 },
                { id: 2003, variant_name: 'XL', price: null },
              ],
            },
          ],
        },
      ],
      deals: [],
    };

    render(
      <MenuScreen
        menu={partialMenu}
        orders={[]}
        cart={[]}
        search=""
        onSearchChange={vi.fn()}
        onSelectVariant={vi.fn()}
        onSelectDeal={vi.fn()}
      />
    );

    expect(screen.getByTitle('S — Rs 550')).toBeInTheDocument();
    expect(screen.getByTitle('M — Rs 1,000')).toBeInTheDocument();
    expect(screen.queryByTitle(/XL/)).not.toBeInTheDocument();
    expect(screen.queryByTitle(/Rs 0/)).not.toBeInTheDocument();
    expect(screen.queryByText('Rs 0')).not.toBeInTheDocument();
  });
});

describe('VariantPickerModal null-price handling', () => {
  it('hides null-price variants and never renders Rs 0', () => {
    const item = {
      id: 301,
      name_en: 'Tikka Pizza',
      variants: [
        { id: 1, variant_name: 'S', price: 550 },
        { id: 2, variant_name: 'L', price: null },
      ],
    };

    render(<VariantPickerModal item={item} onSelect={vi.fn()} onClose={vi.fn()} />);

    expect(screen.getByText('S')).toBeInTheDocument();
    expect(screen.getByText('Rs 550')).toBeInTheDocument();
    expect(screen.queryByText('L')).not.toBeInTheDocument();
    expect(screen.queryByText('Rs 0')).not.toBeInTheDocument();
  });

  it('handles an item whose variants are all unpriced without crashing or showing an empty grid', () => {
    const item = {
      id: 302,
      name_en: 'Unpriced Pizza',
      variants: [
        { id: 3, variant_name: 'M', price: null },
        { id: 4, variant_name: 'L', price: undefined },
      ],
    };

    render(<VariantPickerModal item={item} onSelect={vi.fn()} onClose={vi.fn()} />);

    expect(screen.getByText('Unpriced Pizza')).toBeInTheDocument();
    expect(
      screen.getByText(/No priced sizes are available for this item/i)
    ).toBeInTheDocument();
    expect(screen.queryByText('Rs 0')).not.toBeInTheDocument();
  });
});
