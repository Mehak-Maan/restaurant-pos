import { describe, expect, test } from 'bun:test';
import { renderToStaticMarkup } from 'react-dom/server';
import MenuScreen from './MenuScreen.jsx';

const menu = {
  categories: [
    {
      id: 1,
      name: 'Test Category',
      items: [
        {
          id: 1,
          category_id: 1,
          name_en: 'Unpriced Item',
          name_print: 'Unpriced',
          is_available: true,
          variants: [{ id: 1, variant_name: 'Regular', price: null }],
        },
        {
          id: 2,
          category_id: 1,
          name_en: 'Priced Item',
          name_print: 'Priced',
          is_available: true,
          variants: [
            { id: 2, variant_name: 'Regular', price: 250 },
            { id: 3, variant_name: 'Large', price: null },
          ],
        },
        {
          id: 3,
          category_id: 1,
          name_en: 'Free Item',
          name_print: 'Free',
          is_available: true,
          variants: [{ id: 4, variant_name: 'Regular', price: 0 }],
        },
      ],
    },
  ],
  deals: [],
};

function renderMenu(overrides = {}) {
  return renderToStaticMarkup(
    <MenuScreen
      menu={menu}
      orders={[]}
      cart={[]}
      search=""
      onSearchChange={() => {}}
      searchInputRef={{ current: null }}
      onSelectVariant={() => {}}
      onSelectDeal={() => {}}
      {...overrides}
    />
  );
}

describe('MenuScreen price visibility', () => {
  test('does not render an item whose variants all have no price', () => {
    const html = renderMenu();
    expect(html).not.toContain('Unpriced Item');
    expect(html).toContain('Priced Item');
  });

  test('renders the price label from priced variants only', () => {
    const html = renderMenu();
    expect(html).toContain('Rs 250');
    expect(html).not.toContain('from Rs 0');
  });

  test('keeps a genuinely free item visible at Rs 0', () => {
    const html = renderMenu();
    expect(html).toContain('Free Item');
  });

  test('search does not bring back an unpriced item', () => {
    const html = renderMenu({ search: 'Unpriced' });
    expect(html).not.toContain('Unpriced Item');
  });
});
