import { useMemo, useState } from 'react';
import { Flame, Search, X } from 'lucide-react';
import VariantPickerModal from './VariantPickerModal.jsx';

const TAB_POPULAR = 'popular';
const TAB_DEALS = 'deals';
const TAB_ALL = 'all';

const FALLBACK_POPULAR_NAMES = [
  'tikka pizza',
  'chicken fajita pizza',
  'zinger burger',
  'chicken shawarma',
  'chicken karahi',
  'chicken biryani',
  'chicken tikka',
  'malai boti',
  'hot wings',
  'cold drink',
  'alfredo pasta',
  'french fries',
];

const CATEGORY_EMOJI_MAP = {
  'pizza traditional': '🍕',
  'special pizza': '🍕',
  pasta: '🍝',
  'fried items': '🍗',
  burger: '🍔',
  rolls: '🌯',
  wraps: '🥙',
  beverage: '🥤',
  'chicken karahi': '🍛',
  'mutton karahi': '🍖',
  beef: '🥩',
  rice: '🍚',
  bbq: '🍢',
  soup: '🍲',
  'daal / sabzi': '🥘',
  breakfast: '🍳',
  fish: '🐟',
  'qeema / qorma': '🍲',
};

function getCategoryEmoji(name) {
  if (!name) return '🍽️';
  return CATEGORY_EMOJI_MAP[name.trim().toLowerCase()] || '🍽️';
}

function formatPrice(amount) {
  return `Rs ${Number(amount).toLocaleString('en-PK')}`;
}

function getPriceDisplay(variants) {
  if (!variants || variants.length === 0) return '';
  if (variants.length === 1) return formatPrice(variants[0].price);

  const prices = variants.map((v) => Number(v.price));
  const min = Math.min(...prices);
  const max = Math.max(...prices);
  return min === max ? formatPrice(min) : `from ${formatPrice(min)}`;
}

export function MenuSkeleton() {
  return (
    <div className="flex-1 flex flex-col md:flex-row min-h-0 bg-[var(--pos-bg)] animate-pulse">
      <aside className="hidden md:flex md:w-56 shrink-0 flex-col bg-[var(--pos-card)] border-r border-[var(--pos-border)] p-3 space-y-2">
        <div className="h-4 w-24 rounded bg-slate-200 dark:bg-slate-700 mb-2" />
        {Array.from({ length: 10 }).map((_, idx) => (
          <div
            key={idx}
            className="h-11 rounded-xl bg-slate-100 dark:bg-slate-800"
          />
        ))}
      </aside>

      <div className="flex-1 flex flex-col min-w-0">
        <div className="bg-[var(--pos-card)] border-b border-[var(--pos-border)] p-4">
          <div className="h-12 max-w-2xl rounded-xl bg-slate-100 dark:bg-slate-800" />
        </div>
        <div className="md:hidden bg-[var(--pos-card)] border-b border-[var(--pos-border)] p-3 flex gap-2 overflow-hidden">
          {Array.from({ length: 4 }).map((_, idx) => (
            <div
              key={idx}
              className="h-11 w-28 shrink-0 rounded-xl bg-slate-100 dark:bg-slate-800"
            />
          ))}
        </div>
        <div className="p-4 grid grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3 sm:gap-4">
          {Array.from({ length: 8 }).map((_, idx) => (
            <div
              key={idx}
              className="h-40 rounded-2xl bg-[var(--pos-card)] border border-[var(--pos-border)] p-4 flex flex-col justify-between"
            >
              <div className="space-y-2">
                <div className="w-10 h-10 rounded-xl bg-slate-100 dark:bg-slate-800" />
                <div className="h-4 w-3/4 rounded bg-slate-200 dark:bg-slate-700" />
                <div className="h-4 w-1/2 rounded bg-slate-100 dark:bg-slate-800" />
              </div>
              <div className="h-5 w-20 rounded bg-orange-100 dark:bg-orange-950/60" />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

function MenuItemCard({
  item,
  categoryName,
  categoryEmoji,
  showCategory,
  soldQty,
  cartQty,
  qtyByVariantId,
  onTap,
  onQuickSelectVariant,
}) {
  const availableVariants = item.variants.filter((v) => v.is_available !== false);
  const isSoldOut = item.is_available === false || availableVariants.length === 0;
  const hasMultipleVariants = item.variants.length > 1;
  const singleVariant = item.variants.length === 1 ? item.variants[0] : null;

  return (
    <div
      role="button"
      tabIndex={isSoldOut ? -1 : 0}
      aria-disabled={isSoldOut}
      onClick={() => !isSoldOut && onTap(item)}
      onKeyDown={(e) => {
        if (!isSoldOut && (e.key === 'Enter' || e.key === ' ')) {
          e.preventDefault();
          onTap(item);
        }
      }}
      className={`group relative overflow-hidden min-w-0 flex flex-col justify-between text-left rounded-2xl border p-3.5 sm:p-4 min-h-[148px] transition duration-150 select-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#EA580C] ${
        isSoldOut
          ? 'border-[var(--pos-border)] bg-[var(--pos-surface)] text-[var(--pos-muted)] opacity-60 grayscale cursor-not-allowed'
          : cartQty > 0
          ? 'border-[#EA580C] bg-[var(--pos-card)] shadow-sm ring-1 ring-[#EA580C]/25 hover:shadow-md active:scale-[0.98] cursor-pointer'
          : 'border-[var(--pos-border)] bg-[var(--pos-card)] shadow-sm hover:shadow-md hover:border-[#EA580C] active:scale-[0.98] cursor-pointer'
      }`}
    >
      {isSoldOut && (
        <span
          aria-label="Sold out"
          className="absolute top-3 -right-7 rotate-45 bg-slate-700 text-white text-[10px] font-extrabold uppercase tracking-wider px-8 py-0.5 shadow-sm"
        >
          Sold out
        </span>
      )}

      <div className="w-full min-w-0">
        <div className="flex items-center justify-between gap-2 mb-2.5">
          <span
            aria-hidden="true"
            className="w-10 h-10 rounded-xl bg-[var(--pos-surface)] group-hover:bg-orange-50 dark:group-hover:bg-orange-950/40 flex items-center justify-center text-xl transition duration-150 shrink-0"
          >
            {categoryEmoji}
          </span>

          <div className="flex items-center gap-1.5 flex-wrap justify-end">
            {cartQty > 0 && !isSoldOut && (
              <span className="text-[11px] font-extrabold px-2 py-0.5 rounded-full bg-[#EA580C] text-white shadow-xs">
                ×{cartQty}
              </span>
            )}
            {!isSoldOut && soldQty > 0 ? (
              <span className="inline-flex items-center gap-1 text-[11px] font-bold px-2 py-0.5 rounded-full bg-orange-100 dark:bg-orange-950/60 text-[#EA580C] dark:text-orange-400">
                <Flame className="w-3 h-3" />
                <span>{soldQty} sold</span>
              </span>
            ) : (
              !isSoldOut &&
              !hasMultipleVariants &&
              singleVariant && (
                <span className="text-[11px] font-medium text-[var(--pos-muted)]">
                  {singleVariant.variant_name}
                </span>
              )
            )}
          </div>
        </div>

        <h3 className="text-sm sm:text-[15px] font-bold text-[var(--pos-text)] leading-snug break-words">
          {item.name_en}
        </h3>

        {item.name_ur && (
          <p
            dir="rtl"
            lang="ur"
            className="font-urdu text-base sm:text-lg text-[var(--pos-muted)] mt-0.5 break-words"
          >
            {item.name_ur}
          </p>
        )}

        {showCategory && categoryName && (
          <p className="text-xs font-medium text-[var(--pos-muted)] mt-1 truncate">
            {categoryName}
          </p>
        )}
      </div>

      <div className="w-full mt-3 pt-2.5 border-t border-[var(--pos-border)] space-y-2">
        <div className="flex items-baseline justify-between gap-2">
          <span className="text-base sm:text-lg font-extrabold text-[#EA580C]">
            {getPriceDisplay(item.variants)}
          </span>
          {hasMultipleVariants && !isSoldOut && (
            <span className="md:hidden text-[11px] font-semibold text-[var(--pos-muted)]">
              {item.variants.length} sizes
            </span>
          )}
        </div>

        {/* 1-tap inline quick-size buttons on tablet/desktop */}
        {hasMultipleVariants && !isSoldOut && (
          <div
            className="hidden md:flex flex-wrap gap-1.5"
            onClick={(e) => e.stopPropagation()}
          >
            {item.variants.map((variant) => {
              const vAvailable = variant.is_available !== false;
              const vQty = qtyByVariantId.get(variant.id) || 0;
              return (
                <button
                  key={variant.id}
                  type="button"
                  disabled={!vAvailable}
                  onClick={() => onQuickSelectVariant(item, variant)}
                  title={`${variant.variant_name} — ${formatPrice(variant.price)}`}
                  className={`min-h-[34px] px-2.5 py-1 rounded-lg text-[11px] font-bold transition duration-150 active:scale-95 cursor-pointer ${
                    !vAvailable
                      ? 'bg-[var(--pos-surface)] text-[var(--pos-muted)] opacity-50 cursor-not-allowed line-through'
                      : vQty > 0
                      ? 'bg-[#EA580C] text-white shadow-xs'
                      : 'bg-[var(--pos-surface)] hover:bg-orange-100 dark:hover:bg-orange-950/60 text-[var(--pos-text)] hover:text-[#EA580C] border border-[var(--pos-border)]'
                  }`}
                >
                  {variant.variant_name}
                  {vQty > 0 ? ` (${vQty})` : ''}
                </button>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}

function DealCard({ deal, cartQty, onTap }) {
  const isSoldOut = deal.is_available === false;

  return (
    <button
      type="button"
      disabled={isSoldOut}
      onClick={() => onTap(deal)}
      className={`group relative overflow-hidden min-w-0 flex flex-col justify-between text-left rounded-2xl border-2 p-4 min-h-[156px] transition duration-150 select-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#EA580C] ${
        isSoldOut
          ? 'border-[var(--pos-border)] bg-[var(--pos-surface)] text-[var(--pos-muted)] opacity-60 grayscale cursor-not-allowed'
          : cartQty > 0
          ? 'border-[#EA580C] bg-gradient-to-br from-amber-50 to-yellow-50/90 dark:from-amber-950/40 dark:to-yellow-950/20 shadow-md active:scale-[0.98] cursor-pointer'
          : 'border-amber-300 dark:border-amber-600/70 bg-gradient-to-br from-amber-50 to-yellow-50/90 dark:from-amber-950/40 dark:to-yellow-950/20 shadow-sm hover:shadow-md hover:border-amber-500 active:scale-[0.98] cursor-pointer'
      }`}
    >
      {isSoldOut && (
        <span className="absolute top-3 -right-7 rotate-45 bg-slate-700 text-white text-[10px] font-extrabold uppercase tracking-wider px-8 py-0.5 shadow-sm">
          Sold out
        </span>
      )}

      <div className="w-full min-w-0">
        <div className="flex items-center justify-between gap-2 mb-2.5">
          <span
            aria-hidden="true"
            className="w-10 h-10 rounded-xl bg-amber-200/80 dark:bg-amber-800/60 flex items-center justify-center text-xl"
          >
            🎁
          </span>

          <div className="flex items-center gap-1.5">
            {cartQty > 0 && !isSoldOut && (
              <span className="text-[11px] font-extrabold px-2 py-0.5 rounded-full bg-[#EA580C] text-white">
                ×{cartQty}
              </span>
            )}
            {!isSoldOut && (
              <span className="text-[11px] font-extrabold uppercase tracking-wider px-2.5 py-1 rounded-full bg-amber-400 text-slate-950">
                DEAL
              </span>
            )}
          </div>
        </div>

        <h3 className="text-base font-bold text-[var(--pos-text)] leading-snug break-words">
          {deal.name}
        </h3>

        {deal.name_ur && (
          <p
            dir="rtl"
            lang="ur"
            className="font-urdu text-base sm:text-lg text-[var(--pos-muted)] mt-0.5 break-words"
          >
            {deal.name_ur}
          </p>
        )}

        {deal.items && deal.items.length > 0 && (
          <ul className="mt-2 space-y-0.5 text-xs text-[var(--pos-muted)]">
            {deal.items.map((line, idx) => (
              <li key={idx} className="truncate">
                • {line}
              </li>
            ))}
          </ul>
        )}
      </div>

      <div className="w-full mt-3 pt-2.5 border-t border-amber-200/70 dark:border-amber-800/60 flex items-center justify-between">
        <span className="text-lg font-extrabold text-amber-700 dark:text-amber-400">
          {formatPrice(deal.price)}
        </span>
        {!isSoldOut && (
          <span className="text-xs font-semibold text-amber-800 dark:text-amber-300">
            Tap to add
          </span>
        )}
      </div>
    </button>
  );
}

export default function MenuScreen({
  menu,
  orders = [],
  cart = [],
  search,
  onSearchChange,
  searchInputRef,
  onSelectVariant,
  onSelectDeal,
}) {
  const [activeTab, setActiveTab] = useState(
    menu.categories.length > 0 ? TAB_POPULAR : TAB_DEALS
  );
  const [pickerItem, setPickerItem] = useState(null);

  const { qtyByVariantId, qtyByDealId } = useMemo(() => {
    const vMap = new Map();
    const dMap = new Map();
    for (const line of cart) {
      if (line.type === 'deal' && line.deal_id) {
        dMap.set(line.deal_id, (dMap.get(line.deal_id) || 0) + line.qty);
      } else if (line.variant_id) {
        vMap.set(line.variant_id, (vMap.get(line.variant_id) || 0) + line.qty);
      }
    }
    return { qtyByVariantId: vMap, qtyByDealId: dMap };
  }, [cart]);

  const normalizedQuery = search.trim().toLowerCase();
  const isSearching = normalizedQuery.length > 0;

  const allItemsWithCategory = useMemo(
    () =>
      menu.categories.flatMap((category) =>
        category.items
          // Items with no price set must not appear on the cashier menu
          .filter((item) => (item.variants || []).some((v) => v.price != null))
          .map((item) => ({
            ...item,
            _categoryName: category.name,
            _categoryEmoji: getCategoryEmoji(category.name),
          }))
      ),
    [menu.categories]
  );

  // Build top-selling counts from order history (excluding cancelled)
  const soldQtyByItemId = useMemo(() => {
    const variantToItemId = new Map();
    const nameToItemId = new Map();
    for (const item of allItemsWithCategory) {
      nameToItemId.set(item.name_en.trim().toLowerCase(), item.id);
      for (const variant of item.variants) {
        variantToItemId.set(variant.id, item.id);
      }
    }

    const counts = new Map();
    for (const order of orders) {
      if (order.status === 'cancelled') continue;
      for (const line of order.items || []) {
        let itemId = line.variant_id
          ? variantToItemId.get(line.variant_id)
          : undefined;
        if (!itemId && line.item_name) {
          itemId = nameToItemId.get(line.item_name.trim().toLowerCase());
        }
        if (itemId) {
          counts.set(itemId, (counts.get(itemId) || 0) + Number(line.qty || 0));
        }
      }
    }
    return counts;
  }, [allItemsWithCategory, orders]);

  const popularItems = useMemo(() => {
    const topSellers = allItemsWithCategory
      .filter((item) => (soldQtyByItemId.get(item.id) || 0) > 0)
      .sort(
        (a, b) =>
          (soldQtyByItemId.get(b.id) || 0) - (soldQtyByItemId.get(a.id) || 0)
      );

    const topIds = new Set(topSellers.map((i) => i.id));
    const fallbackFill = allItemsWithCategory.filter(
      (item) =>
        !topIds.has(item.id) &&
        FALLBACK_POPULAR_NAMES.includes(item.name_en?.trim().toLowerCase())
    );

    const combined = [...topSellers, ...fallbackFill];
    if (combined.length > 0) return combined.slice(0, 12);
    return allItemsWithCategory.slice(0, 12);
  }, [allItemsWithCategory, soldQtyByItemId]);

  const filteredItems = useMemo(() => {
    if (isSearching) {
      return allItemsWithCategory.filter((item) => {
        const en = item.name_en?.toLowerCase() || '';
        const ur = item.name_ur?.toLowerCase() || '';
        const print = item.name_print?.toLowerCase() || '';
        const cat = item._categoryName.toLowerCase();
        return (
          en.includes(normalizedQuery) ||
          ur.includes(normalizedQuery) ||
          print.includes(normalizedQuery) ||
          cat.includes(normalizedQuery)
        );
      });
    }

    if (activeTab === TAB_POPULAR) return popularItems;
    if (activeTab === TAB_ALL) return allItemsWithCategory;
    if (activeTab === TAB_DEALS) return [];

    const selectedCategory = menu.categories.find(
      (c) => String(c.id) === activeTab
    );
    return selectedCategory
      ? selectedCategory.items.map((item) => ({
          ...item,
          _categoryName: selectedCategory.name,
          _categoryEmoji: getCategoryEmoji(selectedCategory.name),
        }))
      : [];
  }, [
    activeTab,
    allItemsWithCategory,
    isSearching,
    menu.categories,
    normalizedQuery,
    popularItems,
  ]);

  const filteredDeals = useMemo(() => {
    if (isSearching) {
      return menu.deals.filter((deal) => {
        const name = deal.name?.toLowerCase() || '';
        const ur = deal.name_ur?.toLowerCase() || '';
        const contents = (deal.items || []).join(' ').toLowerCase();
        return (
          name.includes(normalizedQuery) ||
          ur.includes(normalizedQuery) ||
          contents.includes(normalizedQuery)
        );
      });
    }

    return activeTab === TAB_DEALS ? menu.deals : [];
  }, [activeTab, isSearching, menu.deals, normalizedQuery]);

  const handleItemTap = (item) => {
    const availableVariants = item.variants.filter((v) => v.is_available !== false);
    if (item.is_available === false || availableVariants.length === 0) return;

    if (item.variants.length === 1) {
      onSelectVariant(item, item.variants[0]);
      return;
    }

    setPickerItem(item);
  };

  const handleVariantPicked = (item, variant) => {
    setPickerItem(null);
    onSelectVariant(item, variant);
  };

  const showDeals = isSearching ? filteredDeals.length > 0 : activeTab === TAB_DEALS;
  const showItems = isSearching ? filteredItems.length > 0 : activeTab !== TAB_DEALS;
  const hasNoResults =
    isSearching && filteredItems.length === 0 && filteredDeals.length === 0;

  // Popular shown first, then Deals, All Items, and categories
  const categoryEntries = [
    {
      id: TAB_POPULAR,
      label: 'Popular',
      emoji: '⭐',
      count: popularItems.length,
      isDeals: false,
    },
    {
      id: TAB_DEALS,
      label: 'Deals',
      emoji: '🎁',
      count: menu.deals.length,
      isDeals: true,
    },
    {
      id: TAB_ALL,
      label: 'All Items',
      emoji: '🍽️',
      count: allItemsWithCategory.length,
      isDeals: false,
    },
    ...menu.categories.map((cat) => ({
      id: String(cat.id),
      label: cat.name,
      emoji: getCategoryEmoji(cat.name),
      count: cat.items.length,
      isDeals: false,
    })),
  ];

  return (
    <div className="flex-1 flex flex-col md:flex-row min-h-0 bg-[var(--pos-bg)]">
      {/* Desktop / tablet slim vertical category sidebar */}
      <aside className="hidden md:flex md:w-52 lg:w-56 shrink-0 flex-col bg-[var(--pos-card)] border-r border-[var(--pos-border)] min-h-0">
        <div className="px-4 py-3 border-b border-[var(--pos-border)]">
          <p className="text-xs font-bold uppercase tracking-wider text-[var(--pos-muted)]">
            Categories
          </p>
        </div>
        <nav
          aria-label="Menu categories"
          className="flex-1 overflow-y-auto p-2 space-y-1"
        >
          {categoryEntries.map((cat) => {
            const active = !isSearching && activeTab === cat.id;
            return (
              <button
                key={cat.id}
                type="button"
                onClick={() => {
                  onSearchChange('');
                  setActiveTab(cat.id);
                }}
                className={`w-full min-h-[44px] px-3 py-2 rounded-xl text-left text-sm font-semibold flex items-center justify-between gap-2 transition duration-150 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#EA580C] cursor-pointer ${
                  active
                    ? cat.isDeals
                      ? 'bg-amber-400 text-slate-950 shadow-sm'
                      : 'bg-[#EA580C] text-white shadow-sm shadow-orange-600/20'
                    : cat.isDeals
                    ? 'bg-amber-50 dark:bg-amber-950/40 text-amber-900 dark:text-amber-300 hover:bg-amber-100 dark:hover:bg-amber-900/50'
                    : 'text-[var(--pos-text)] hover:bg-[var(--pos-surface)]'
                }`}
              >
                <span className="flex items-center gap-2.5 min-w-0">
                  <span aria-hidden="true" className="text-base shrink-0">
                    {cat.emoji}
                  </span>
                  <span className="truncate">{cat.label}</span>
                </span>
                <span
                  className={`text-[11px] font-bold px-2 py-0.5 rounded-full shrink-0 ${
                    active
                      ? cat.isDeals
                        ? 'bg-amber-500/40 text-slate-950'
                        : 'bg-white/20 text-white'
                      : 'bg-[var(--pos-surface)] text-[var(--pos-muted)]'
                  }`}
                >
                  {cat.count}
                </span>
              </button>
            );
          })}
        </nav>
      </aside>

      {/* Center column: sticky search bar + phone horizontal chip bar + item grid */}
      <div className="flex-1 flex flex-col min-w-0 min-h-0">
        {/* Sticky search bar */}
        <div className="sticky top-0 z-10 bg-[var(--pos-card)] border-b border-[var(--pos-border)] px-3 sm:px-5 py-3 shrink-0">
          <div className="flex items-center justify-between gap-3">
            <div className="relative flex-1 max-w-2xl">
              <Search
                aria-hidden="true"
                className="w-5 h-5 text-[var(--pos-muted)] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
              />
              <input
                ref={searchInputRef}
                type="search"
                value={search}
                onChange={(e) => onSearchChange(e.target.value)}
                placeholder="Search items, Urdu name, or deals..."
                className="w-full h-12 pl-11 pr-12 rounded-xl border border-[var(--pos-border)] bg-[var(--pos-surface)] text-base text-[var(--pos-text)] placeholder:text-[var(--pos-muted)] focus:outline-none focus:ring-2 focus:ring-[#EA580C] focus:border-[#EA580C] focus:bg-[var(--pos-card)] transition duration-150"
              />
              {isSearching && (
                <button
                  type="button"
                  onClick={() => onSearchChange('')}
                  className="absolute right-1 top-1/2 -translate-y-1/2 w-11 h-11 flex items-center justify-center rounded-lg text-[var(--pos-muted)] hover:text-[var(--pos-text)] hover:bg-slate-200/60 dark:hover:bg-slate-700/60 cursor-pointer transition duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#EA580C]"
                  aria-label="Clear search"
                >
                  <X className="w-5 h-5" />
                </button>
              )}
            </div>

            <div className="hidden lg:flex items-center gap-2 text-[11px] text-[var(--pos-muted)] shrink-0">
              <kbd className="px-1.5 py-0.5 rounded bg-[var(--pos-surface)] border border-[var(--pos-border)] font-mono font-bold">
                /
              </kbd>
              <span>Search</span>
              <kbd className="px-1.5 py-0.5 rounded bg-[var(--pos-surface)] border border-[var(--pos-border)] font-mono font-bold">
                Esc
              </kbd>
              <span>Clear</span>
              <kbd className="px-1.5 py-0.5 rounded bg-[var(--pos-surface)] border border-[var(--pos-border)] font-mono font-bold">
                Ctrl+Enter
              </kbd>
              <span>Review</span>
            </div>
          </div>

          {isSearching && (
            <p className="text-xs font-medium text-[var(--pos-muted)] mt-1.5">
              Searching all categories &amp; deals ({filteredItems.length} items,{' '}
              {filteredDeals.length} deals)
            </p>
          )}
        </div>

        {/* Phone horizontal category chip bar */}
        {!isSearching && (
          <div className="md:hidden bg-[var(--pos-card)] border-b border-[var(--pos-border)] px-3 py-2.5 shrink-0">
            <div className="flex items-center gap-2 overflow-x-auto pb-0.5">
              {categoryEntries.map((cat) => {
                const active = activeTab === cat.id;
                return (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => setActiveTab(cat.id)}
                    className={`shrink-0 h-11 px-3.5 rounded-xl text-sm font-semibold flex items-center gap-1.5 transition duration-150 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#EA580C] cursor-pointer ${
                      active
                        ? cat.isDeals
                          ? 'bg-amber-400 text-slate-950 shadow-sm'
                          : 'bg-[#EA580C] text-white shadow-sm'
                        : cat.isDeals
                        ? 'bg-amber-50 dark:bg-amber-950/40 text-amber-900 dark:text-amber-300 border border-amber-200 dark:border-amber-800'
                        : 'bg-[var(--pos-surface)] text-[var(--pos-text)] border border-[var(--pos-border)]'
                    }`}
                  >
                    <span aria-hidden="true">{cat.emoji}</span>
                    <span>{cat.label}</span>
                    <span
                      className={`text-[11px] font-bold px-1.5 py-0.5 rounded-full ${
                        active
                          ? cat.isDeals
                            ? 'bg-amber-500/40 text-slate-950'
                            : 'bg-white/20 text-white'
                          : 'bg-[var(--pos-card)] text-[var(--pos-muted)]'
                      }`}
                    >
                      {cat.count}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Item & deal card grid */}
        <div className="flex-1 overflow-y-auto pos-scroll p-3 pb-24 sm:p-5 md:pb-5 space-y-6">
          {hasNoResults && (
            <div className="text-center py-12 bg-[var(--pos-card)] rounded-2xl border border-[var(--pos-border)] shadow-sm">
              <p className="text-base font-semibold text-[var(--pos-text)]">
                No items or deals match &ldquo;{search}&rdquo;
              </p>
              <button
                type="button"
                onClick={() => onSearchChange('')}
                className="mt-3 min-h-[44px] px-5 rounded-xl bg-[#EA580C] text-white font-semibold text-sm hover:bg-[#C2410C] cursor-pointer transition duration-150 active:scale-[0.98]"
              >
                Clear search
              </button>
            </div>
          )}

          {showDeals && (
            <section>
              {isSearching && (
                <h2 className="text-xs font-bold uppercase tracking-wider text-[var(--pos-muted)] mb-3">
                  Deals ({filteredDeals.length})
                </h2>
              )}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 sm:gap-4">
                {filteredDeals.map((deal) => (
                  <DealCard
                    key={deal.id}
                    deal={deal}
                    cartQty={qtyByDealId.get(deal.id) || 0}
                    onTap={onSelectDeal}
                  />
                ))}
              </div>
            </section>
          )}

          {showItems && (
            <section>
              {isSearching && (
                <h2 className="text-xs font-bold uppercase tracking-wider text-[var(--pos-muted)] mb-3">
                  Menu Items ({filteredItems.length})
                </h2>
              )}
              <div className="grid grid-cols-2 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3 sm:gap-4">
                {filteredItems.map((item) => {
                  const totalItemQty = item.variants.reduce(
                    (sum, v) => sum + (qtyByVariantId.get(v.id) || 0),
                    0
                  );
                  return (
                    <MenuItemCard
                      key={item.id}
                      item={item}
                      categoryName={item._categoryName}
                      categoryEmoji={item._categoryEmoji}
                      showCategory={
                        isSearching || activeTab === TAB_ALL || activeTab === TAB_POPULAR
                      }
                      soldQty={
                        activeTab === TAB_POPULAR && !isSearching
                          ? soldQtyByItemId.get(item.id) || 0
                          : 0
                      }
                      cartQty={totalItemQty}
                      qtyByVariantId={qtyByVariantId}
                      onTap={handleItemTap}
                      onQuickSelectVariant={onSelectVariant}
                    />
                  );
                })}
              </div>
            </section>
          )}
        </div>
      </div>

      <VariantPickerModal
        item={pickerItem}
        onSelect={handleVariantPicked}
        onClose={() => setPickerItem(null)}
      />
    </div>
  );
}
