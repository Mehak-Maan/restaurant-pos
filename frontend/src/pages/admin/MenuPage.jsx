import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Check,
  Edit3,
  Plus,
  Search,
  Tag,
  Trash2,
  UtensilsCrossed,
  X,
} from 'lucide-react';
import { api } from '../../api';
import {
  Badge,
  Button,
  Card,
  ErrorBanner,
  Input,
  LoadingSkeleton,
  Modal,
  PageHeader,
  Select,
  formatRs,
  useToast,
} from '../../components';

const EMPTY_ITEM_FORM = {
  id: null,
  category_id: '',
  name_en: '',
  name_ur: '',
  name_print: '',
  is_available: true,
  variants: [{ variant_name: 'Regular', price: '' }],
};

const EMPTY_DEAL_FORM = {
  id: null,
  name: '',
  name_ur: '',
  price: '',
  is_available: true,
  items: [''],
};

export default function MenuPage() {
  const toast = useToast();
  const [tab, setTab] = useState('items'); // 'items' | 'deals'
  const [menu, setMenu] = useState({ categories: [], deals: [] });
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');

  const [selectedCategory, setSelectedCategory] = useState('all');
  const [search, setSearch] = useState('');

  // Inline price editing: { variantId, price }
  const [editingVariant, setEditingVariant] = useState(null);
  const [savingVariantId, setSavingVariantId] = useState(null);

  // Category modal
  const [catModalOpen, setCatModalOpen] = useState(false);
  const [catName, setCatName] = useState('');
  const [editingCategory, setEditingCategory] = useState(null);
  const [catSaving, setCatSaving] = useState(false);

  // Item add/edit modal
  const [itemModalOpen, setItemModalOpen] = useState(false);
  const [itemForm, setItemForm] = useState(EMPTY_ITEM_FORM);
  const [itemFormError, setItemFormError] = useState('');
  const [itemSaving, setItemSaving] = useState(false);

  // Delete confirmation modal
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);

  // Deal modal
  const [dealModalOpen, setDealModalOpen] = useState(false);
  const [dealForm, setDealForm] = useState(EMPTY_DEAL_FORM);
  const [dealFormError, setDealFormError] = useState('');
  const [dealSaving, setDealSaving] = useState(false);

  const loadMenu = useCallback(async () => {
    try {
      setLoading(true);
      setLoadError('');
      const data = await api.getMenu();
      setMenu({
        categories: data?.categories || [],
        deals: data?.deals || [],
      });
    } catch (err) {
      setLoadError(err.message || 'Failed to load menu');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadMenu();
  }, [loadMenu]);

  const flattenedItems = useMemo(() => {
    const q = search.trim().toLowerCase();
    const rows = [];
    for (const cat of menu.categories) {
      if (selectedCategory !== 'all' && Number(cat.id) !== Number(selectedCategory)) {
        continue;
      }
      for (const item of cat.items || []) {
        if (q) {
          const hay = `${item.name_en || ''} ${item.name_ur || ''} ${
            item.name_print || ''
          } ${cat.name || ''}`.toLowerCase();
          if (!hay.includes(q)) continue;
        }
        rows.push({ ...item, category_id: cat.id, category_name: cat.name });
      }
    }
    return rows;
  }, [menu.categories, selectedCategory, search]);

  const filteredDeals = useMemo(() => {
    const q = search.trim().toLowerCase();
    return (menu.deals || []).filter((d) => {
      if (!q) return true;
      return `${d.name || ''} ${d.name_ur || ''} ${(d.items || []).join(' ')}`
        .toLowerCase()
        .includes(q);
    });
  }, [menu.deals, search]);

  const handleToggleAvailability = async (item) => {
    try {
      await api.toggleMenuItemAvailability(item.id, !item.is_available);
      await loadMenu();
      toast.success(
        `${item.name_en} marked as ${!item.is_available ? 'available' : 'unavailable'}.`
      );
    } catch (err) {
      toast.error(err.message || 'Failed to update availability');
    }
  };

  const handleSaveInlinePrice = async (variantId) => {
    const num = Number(editingVariant?.price);
    if (editingVariant?.price === '' || Number.isNaN(num) || num < 0) {
      toast.error('Price must be a number >= 0.');
      return;
    }
    try {
      setSavingVariantId(variantId);
      await api.updateVariant(variantId, { price: num });
      setEditingVariant(null);
      await loadMenu();
      toast.success('Variant price updated.');
    } catch (err) {
      toast.error(err.message || 'Failed to update price');
    } finally {
      setSavingVariantId(null);
    }
  };

  const openAddItemModal = () => {
    const defaultCat =
      selectedCategory !== 'all'
        ? String(selectedCategory)
        : String(menu.categories[0]?.id || '');
    setItemForm({
      ...EMPTY_ITEM_FORM,
      category_id: defaultCat,
      variants: [{ variant_name: 'Regular', price: '' }],
    });
    setItemFormError('');
    setItemModalOpen(true);
  };

  const openEditItemModal = (item) => {
    setItemForm({
      id: item.id,
      category_id: String(item.category_id),
      name_en: item.name_en || '',
      name_ur: item.name_ur || '',
      name_print: item.name_print || item.name_en || '',
      is_available: item.is_available !== false,
      variants:
        item.variants && item.variants.length > 0
          ? item.variants.map((v) => ({
              id: v.id,
              variant_name: v.variant_name,
              price: String(v.price ?? ''),
            }))
          : [{ variant_name: 'Regular', price: '' }],
    });
    setItemFormError('');
    setItemModalOpen(true);
  };

  const handleSaveItem = async (e) => {
    e.preventDefault();
    setItemFormError('');

    if (!itemForm.category_id) {
      setItemFormError('Please select a category.');
      return;
    }
    if (!itemForm.name_en.trim()) {
      setItemFormError('Item English name is required.');
      return;
    }
    if (!itemForm.name_print.trim()) {
      setItemFormError('Print name (receipt/kitchen) is required.');
      return;
    }
    if (itemForm.name_print.trim().length > 32) {
      setItemFormError('Print name must be at most 32 characters.');
      return;
    }
    if (itemForm.variants.length === 0) {
      setItemFormError('Add at least one variant/price.');
      return;
    }
    for (const v of itemForm.variants) {
      if (!v.variant_name.trim()) {
        setItemFormError('Every variant must have a name.');
        return;
      }
      const p = Number(v.price);
      if (v.price === '' || Number.isNaN(p) || p < 0) {
        setItemFormError(`Price for "${v.variant_name}" must be >= 0.`);
        return;
      }
    }

    const payload = {
      category_id: Number(itemForm.category_id),
      name_en: itemForm.name_en.trim(),
      name_ur: itemForm.name_ur.trim() || null,
      name_print: itemForm.name_print.trim(),
      is_available: itemForm.is_available,
      variants: itemForm.variants.map((v) => ({
        ...(v.id ? { id: v.id } : {}),
        variant_name: v.variant_name.trim(),
        price: Number(v.price),
      })),
    };

    try {
      setItemSaving(true);
      if (itemForm.id) {
        await api.updateMenuItem(itemForm.id, payload);
        toast.success(`Updated "${payload.name_en}".`);
      } else {
        await api.createMenuItem(payload);
        toast.success(`Added "${payload.name_en}" to menu.`);
      }
      setItemModalOpen(false);
      await loadMenu();
    } catch (err) {
      setItemFormError(err.message || 'Failed to save menu item');
      toast.error(err.message || 'Failed to save menu item');
    } finally {
      setItemSaving(false);
    }
  };

  const handleConfirmDeleteItem = async () => {
    if (!deleteTarget) return;
    try {
      setDeleting(true);
      await api.deleteMenuItem(deleteTarget.id);
      toast.success(`Deleted "${deleteTarget.name_en}".`);
      setDeleteTarget(null);
      await loadMenu();
    } catch (err) {
      toast.error(err.message || 'Failed to delete menu item');
    } finally {
      setDeleting(false);
    }
  };

  const handleSaveCategory = async (e) => {
    e.preventDefault();
    if (!catName.trim()) return;
    try {
      setCatSaving(true);
      if (editingCategory) {
        await api.updateCategory(editingCategory.id, { name: catName.trim() });
        toast.success(`Renamed category to "${catName.trim()}".`);
      } else {
        await api.createCategory({ name: catName.trim() });
        toast.success(`Created category "${catName.trim()}".`);
      }
      setCatModalOpen(false);
      setCatName('');
      setEditingCategory(null);
      await loadMenu();
    } catch (err) {
      toast.error(err.message || 'Failed to save category');
    } finally {
      setCatSaving(false);
    }
  };

  const openAddDealModal = () => {
    setDealForm({ ...EMPTY_DEAL_FORM, items: [''] });
    setDealFormError('');
    setDealModalOpen(true);
  };

  const openEditDealModal = (deal) => {
    setDealForm({
      id: deal.id,
      name: deal.name || '',
      name_ur: deal.name_ur || '',
      price: String(deal.price ?? ''),
      is_available: deal.is_available !== false,
      items: deal.items && deal.items.length > 0 ? [...deal.items] : [''],
    });
    setDealFormError('');
    setDealModalOpen(true);
  };

  const handleSaveDeal = async (e) => {
    e.preventDefault();
    setDealFormError('');
    if (!dealForm.name.trim()) {
      setDealFormError('Deal name is required.');
      return;
    }
    const price = Number(dealForm.price);
    if (dealForm.price === '' || Number.isNaN(price) || price < 0) {
      setDealFormError('Deal price must be >= 0.');
      return;
    }
    const cleanItems = dealForm.items.map((s) => s.trim()).filter(Boolean);
    if (cleanItems.length === 0) {
      setDealFormError('Add at least one item line in the deal.');
      return;
    }

    const payload = {
      name: dealForm.name.trim(),
      name_ur: dealForm.name_ur.trim() || null,
      price,
      is_available: dealForm.is_available,
      items: cleanItems,
    };

    try {
      setDealSaving(true);
      if (dealForm.id) {
        await api.updateDeal(dealForm.id, payload);
        toast.success(`Updated deal "${payload.name}".`);
      } else {
        await api.createDeal(payload);
        toast.success(`Created deal "${payload.name}".`);
      }
      setDealModalOpen(false);
      await loadMenu();
    } catch (err) {
      setDealFormError(err.message || 'Failed to save deal');
      toast.error(err.message || 'Failed to save deal');
    } finally {
      setDealSaving(false);
    }
  };

  const handleToggleDealAvailability = async (deal) => {
    try {
      await api.updateDeal(deal.id, { is_available: !deal.is_available });
      await loadMenu();
      toast.success(
        `${deal.name} marked as ${!deal.is_available ? 'available' : 'unavailable'}.`
      );
    } catch (err) {
      toast.error(err.message || 'Failed to update deal');
    }
  };

  if (loading) {
    return (
      <div>
        <PageHeader title="Menu & Deals" subtitle="Manage categories, items, prices, and combo deals" />
        <LoadingSkeleton rows={6} />
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <PageHeader
        title="Menu & Deals"
        subtitle="Manage categories, items, inline prices, availability, and deals"
        actions={
          tab === 'items' ? (
            <>
              <Button
                variant="secondary"
                onClick={() => {
                  setEditingCategory(null);
                  setCatName('');
                  setCatModalOpen(true);
                }}
              >
                <Plus className="w-4 h-4" />
                Add Category
              </Button>
              <Button variant="primary" onClick={openAddItemModal}>
                <Plus className="w-4 h-4" />
                Add Menu Item
              </Button>
            </>
          ) : (
            <Button variant="primary" onClick={openAddDealModal}>
              <Plus className="w-4 h-4" />
              Add Deal
            </Button>
          )
        }
      />

      <ErrorBanner message={loadError} onRetry={loadMenu} />

      {/* Tabs + Search / Filter Bar */}
      <Card bodyClassName="p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-1 bg-[var(--pos-surface)] p-1 rounded-xl border border-[var(--pos-border)]">
            <button
              type="button"
              onClick={() => setTab('items')}
              className={`h-10 px-4 rounded-lg text-sm font-semibold flex items-center gap-2 cursor-pointer transition ${
                tab === 'items'
                  ? 'bg-[#EA580C] text-white shadow-xs'
                  : 'text-[var(--pos-muted)] hover:text-[var(--pos-text)]'
              }`}
            >
              <UtensilsCrossed className="w-4 h-4" />
              <span>Menu Items</span>
            </button>
            <button
              type="button"
              onClick={() => setTab('deals')}
              className={`h-10 px-4 rounded-lg text-sm font-semibold flex items-center gap-2 cursor-pointer transition ${
                tab === 'deals'
                  ? 'bg-[#EA580C] text-white shadow-xs'
                  : 'text-[var(--pos-muted)] hover:text-[var(--pos-text)]'
              }`}
            >
              <Tag className="w-4 h-4" />
              <span>Deals ({menu.deals.length})</span>
            </button>
          </div>

          <div className="flex flex-1 sm:flex-initial items-center gap-2 flex-wrap">
            {tab === 'items' && (
              <select
                value={selectedCategory}
                onChange={(e) => setSelectedCategory(e.target.value)}
                aria-label="Filter by category"
                className="h-11 px-3 rounded-xl border border-[var(--pos-border)] bg-[var(--pos-surface)] text-sm text-[var(--pos-text)] focus:outline-none focus:ring-2 focus:ring-[#EA580C]"
              >
                <option value="all">All Categories ({menu.categories.length})</option>
                {menu.categories.map((cat) => (
                  <option key={cat.id} value={cat.id}>
                    {cat.name} ({cat.items?.length || 0})
                  </option>
                ))}
              </select>
            )}

            <div className="relative flex-1 min-w-[210px]">
              <Search className="w-4 h-4 text-[var(--pos-muted)] absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={tab === 'items' ? 'Search items...' : 'Search deals...'}
                className="w-full h-11 pl-10 pr-9 rounded-xl border border-[var(--pos-border)] bg-[var(--pos-surface)] text-sm text-[var(--pos-text)] placeholder:text-[var(--pos-muted)] focus:outline-none focus:ring-2 focus:ring-[#EA580C]"
              />
              {search && (
                <button
                  type="button"
                  onClick={() => setSearch('')}
                  aria-label="Clear search"
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[var(--pos-muted)] hover:text-[var(--pos-text)] cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>
          </div>
        </div>
      </Card>

      {tab === 'items' ? (
        flattenedItems.length === 0 ? (
          <Card>
            <div className="py-10 text-center">
              <p className="text-base font-bold text-[var(--pos-text)]">
                No menu items found
              </p>
              <p className="text-xs text-[var(--pos-muted)] mt-1">
                Try another category or search term, or add a new item.
              </p>
            </div>
          </Card>
        ) : (
          <div className="rounded-2xl border border-[var(--pos-border)] bg-[var(--pos-card)] shadow-sm overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-[var(--pos-surface)] border-b border-[var(--pos-border)]">
                    <th className="px-4 py-3 text-[11px] font-bold uppercase tracking-wider text-[var(--pos-muted)]">
                      Item
                    </th>
                    <th className="px-4 py-3 text-[11px] font-bold uppercase tracking-wider text-[var(--pos-muted)]">
                      Category
                    </th>
                    <th className="px-4 py-3 text-[11px] font-bold uppercase tracking-wider text-[var(--pos-muted)]">
                      Variants &amp; Prices (click price to edit)
                    </th>
                    <th className="px-4 py-3 text-[11px] font-bold uppercase tracking-wider text-[var(--pos-muted)]">
                      Available
                    </th>
                    <th className="px-4 py-3 text-[11px] font-bold uppercase tracking-wider text-[var(--pos-muted)] text-right">
                      Actions
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--pos-border)] text-sm">
                  {flattenedItems.map((item) => (
                    <tr
                      key={item.id}
                      className="hover:bg-[var(--pos-surface)]/50 transition-colors"
                    >
                      <td className="px-4 py-3 min-w-[200px]">
                        <p className="font-bold text-[var(--pos-text)]">
                          {item.name_en}
                        </p>
                        {item.name_ur && (
                          <p
                            dir="rtl"
                            lang="ur"
                            className="font-urdu text-sm text-[var(--pos-muted)]"
                          >
                            {item.name_ur}
                          </p>
                        )}
                        <p className="text-[11px] text-[var(--pos-muted)]">
                          Print: {item.name_print}
                        </p>
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        <Badge tone="neutral">{item.category_name}</Badge>
                      </td>
                      <td className="px-4 py-3 min-w-[240px]">
                        <div className="flex flex-wrap gap-1.5">
                          {(item.variants || []).map((v) => {
                            const isEditing =
                              editingVariant && editingVariant.id === v.id;
                            return isEditing ? (
                              <div
                                key={v.id}
                                className="inline-flex items-center gap-1 bg-[var(--pos-surface)] border border-[#EA580C] rounded-xl px-2 py-1"
                              >
                                <span className="text-xs font-semibold text-[var(--pos-muted)]">
                                  {v.variant_name}:
                                </span>
                                <input
                                  type="number"
                                  min="0"
                                  autoFocus
                                  value={editingVariant.price}
                                  onChange={(e) =>
                                    setEditingVariant({
                                      id: v.id,
                                      price: e.target.value,
                                    })
                                  }
                                  onKeyDown={(e) => {
                                    if (e.key === 'Enter') {
                                      e.preventDefault();
                                      handleSaveInlinePrice(v.id);
                                    } else if (e.key === 'Escape') {
                                      setEditingVariant(null);
                                    }
                                  }}
                                  className="w-20 h-7 px-2 rounded-lg border border-[var(--pos-border)] bg-[var(--pos-card)] text-xs font-bold text-[var(--pos-text)]"
                                />
                                <button
                                  type="button"
                                  disabled={savingVariantId === v.id}
                                  onClick={() => handleSaveInlinePrice(v.id)}
                                  className="w-7 h-7 rounded-lg bg-[#16A34A] text-white flex items-center justify-center cursor-pointer"
                                  aria-label="Save price"
                                >
                                  <Check className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setEditingVariant(null)}
                                  className="w-7 h-7 rounded-lg bg-slate-200 dark:bg-slate-700 text-[var(--pos-text)] flex items-center justify-center cursor-pointer"
                                  aria-label="Cancel price edit"
                                >
                                  <X className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            ) : (
                              <button
                                key={v.id}
                                type="button"
                                onClick={() =>
                                  setEditingVariant({
                                    id: v.id,
                                    price: String(v.price ?? 0),
                                  })
                                }
                                title="Click to edit price"
                                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-[var(--pos-surface)] border border-[var(--pos-border)] hover:border-[#EA580C] text-xs cursor-pointer transition"
                              >
                                <span className="font-semibold text-[var(--pos-muted)]">
                                  {v.variant_name}:
                                </span>
                                <span className="font-bold text-[#EA580C]">
                                  {v.price === null || v.price === undefined
                                    ? 'Not set'
                                    : formatRs(v.price)}
                                </span>
                              </button>
                            );
                          })}
                        </div>
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        <button
                          type="button"
                          role="switch"
                          aria-checked={item.is_available !== false}
                          onClick={() => handleToggleAvailability(item)}
                          className={`inline-flex items-center gap-2 px-3 h-9 rounded-xl border text-xs font-bold cursor-pointer transition ${
                            item.is_available !== false
                              ? 'bg-emerald-100 text-[#16A34A] border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800'
                              : 'bg-slate-100 text-[var(--pos-muted)] border-[var(--pos-border)] dark:bg-slate-800'
                          }`}
                        >
                          <span
                            className={`w-2 h-2 rounded-full ${
                              item.is_available !== false
                                ? 'bg-[#16A34A]'
                                : 'bg-slate-400'
                            }`}
                          />
                          <span>
                            {item.is_available !== false ? 'Available' : 'Sold out'}
                          </span>
                        </button>
                      </td>
                      <td className="px-4 py-3 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          <Button
                            variant="secondary"
                            size="sm"
                            onClick={() => openEditItemModal(item)}
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                            <span>Edit</span>
                          </Button>
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => setDeleteTarget(item)}
                            className="text-[#DC2626] hover:bg-red-50 dark:hover:bg-red-950/40"
                            aria-label={`Delete ${item.name_en}`}
                          >
                            <Trash2 className="w-4 h-4" />
                          </Button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )
      ) : filteredDeals.length === 0 ? (
        <Card>
          <div className="py-10 text-center">
            <p className="text-base font-bold text-[var(--pos-text)]">No deals found</p>
            <p className="text-xs text-[var(--pos-muted)] mt-1">
              Add a combo deal to show it on the cashier screen.
            </p>
          </div>
        </Card>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {filteredDeals.map((deal) => (
            <div
              key={deal.id}
              className="rounded-2xl border border-[var(--pos-border)] bg-[var(--pos-card)] p-4 shadow-sm flex flex-col justify-between gap-4"
            >
              <div>
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h3 className="text-base font-bold text-[var(--pos-text)]">
                      {deal.name}
                    </h3>
                    {deal.name_ur && (
                      <p
                        dir="rtl"
                        lang="ur"
                        className="font-urdu text-sm text-[var(--pos-muted)]"
                      >
                        {deal.name_ur}
                      </p>
                    )}
                  </div>
                  <span className="text-lg font-extrabold text-[#EA580C] whitespace-nowrap">
                    {formatRs(deal.price)}
                  </span>
                </div>
                <ul className="mt-3 space-y-1 text-xs text-[var(--pos-muted)] list-disc pl-4">
                  {(deal.items || []).map((line, idx) => (
                    <li key={idx}>{line}</li>
                  ))}
                </ul>
              </div>

              <div className="flex items-center justify-between gap-2 pt-3 border-t border-[var(--pos-border)]">
                <button
                  type="button"
                  onClick={() => handleToggleDealAvailability(deal)}
                  className={`px-3 h-9 rounded-xl border text-xs font-bold cursor-pointer ${
                    deal.is_available !== false
                      ? 'bg-emerald-100 text-[#16A34A] border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800'
                      : 'bg-[var(--pos-surface)] text-[var(--pos-muted)] border-[var(--pos-border)]'
                  }`}
                >
                  {deal.is_available !== false ? 'Available' : 'Unavailable'}
                </button>
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => openEditDealModal(deal)}
                >
                  <Edit3 className="w-3.5 h-3.5" />
                  Edit Deal
                </Button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Add/Edit Menu Item Modal */}
      <Modal
        open={itemModalOpen}
        onClose={() => setItemModalOpen(false)}
        title={itemForm.id ? 'Edit Menu Item' : 'Add Menu Item'}
        size="lg"
        footer={
          <>
            <Button variant="secondary" onClick={() => setItemModalOpen(false)}>
              Cancel
            </Button>
            <Button
              type="submit"
              form="menu-item-form"
              disabled={itemSaving}
            >
              {itemSaving ? 'Saving...' : itemForm.id ? 'Save Changes' : 'Create Item'}
            </Button>
          </>
        }
      >
        <form id="menu-item-form" onSubmit={handleSaveItem} className="space-y-4">
          <ErrorBanner message={itemFormError} />

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Select
              id="item-category"
              label="Category"
              required
              value={itemForm.category_id}
              onChange={(e) =>
                setItemForm((prev) => ({ ...prev, category_id: e.target.value }))
              }
            >
              <option value="">Select category...</option>
              {menu.categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </Select>

            <Input
              id="item-name-en"
              label="Item Name (English)"
              required
              value={itemForm.name_en}
              onChange={(e) => {
                const val = e.target.value;
                setItemForm((prev) => ({
                  ...prev,
                  name_en: val,
                  name_print: prev.id ? prev.name_print : val.slice(0, 32),
                }));
              }}
              placeholder="e.g. Chicken Biryani"
            />

            <Input
              id="item-name-ur"
              label="Urdu Name (Optional)"
              dir="rtl"
              value={itemForm.name_ur}
              onChange={(e) =>
                setItemForm((prev) => ({ ...prev, name_ur: e.target.value }))
              }
              placeholder="چکن بریانی"
            />

            <Input
              id="item-name-print"
              label="Slip Print Name (ASCII, max 32)"
              required
              maxLength={32}
              value={itemForm.name_print}
              onChange={(e) =>
                setItemForm((prev) => ({ ...prev, name_print: e.target.value }))
              }
              placeholder="Short English name for thermal slip"
            />
          </div>

          <label className="inline-flex items-center gap-2 text-sm font-semibold text-[var(--pos-text)] cursor-pointer">
            <input
              type="checkbox"
              checked={itemForm.is_available}
              onChange={(e) =>
                setItemForm((prev) => ({ ...prev, is_available: e.target.checked }))
              }
              className="w-4 h-4 accent-[#EA580C]"
            />
            <span>Available for ordering</span>
          </label>

          <div className="space-y-2.5 pt-2 border-t border-[var(--pos-border)]">
            <div className="flex items-center justify-between">
              <p className="text-xs font-bold uppercase tracking-wider text-[var(--pos-muted)]">
                Variants &amp; Prices
              </p>
              <Button
                variant="secondary"
                size="sm"
                onClick={() =>
                  setItemForm((prev) => ({
                    ...prev,
                    variants: [...prev.variants, { variant_name: '', price: '' }],
                  }))
                }
              >
                <Plus className="w-3.5 h-3.5" />
                Add Variant
              </Button>
            </div>

            <p className="text-[11px] text-[var(--pos-muted)]">
              Variants with no price are hidden from the cashier menu.
            </p>

            {itemForm.variants.map((v, idx) => (
              <div key={idx} className="flex items-center gap-2">
                <input
                  type="text"
                  required
                  value={v.variant_name}
                  onChange={(e) => {
                    const next = [...itemForm.variants];
                    next[idx] = { ...next[idx], variant_name: e.target.value };
                    setItemForm((prev) => ({ ...prev, variants: next }));
                  }}
                  placeholder="Size / Portion (e.g. Regular, Half, M)"
                  className="flex-1 h-11 px-3 rounded-xl border border-[var(--pos-border)] bg-[var(--pos-surface)] text-sm text-[var(--pos-text)]"
                />
                <input
                  type="number"
                  min="0"
                  step="1"
                  required
                  value={v.price}
                  onChange={(e) => {
                    const next = [...itemForm.variants];
                    next[idx] = { ...next[idx], price: e.target.value };
                    setItemForm((prev) => ({ ...prev, variants: next }));
                  }}
                  placeholder="Price (Rs)"
                  className="w-32 h-11 px-3 rounded-xl border border-[var(--pos-border)] bg-[var(--pos-surface)] text-sm font-bold text-[var(--pos-text)]"
                />
                {itemForm.variants.length > 1 && (
                  <button
                    type="button"
                    onClick={() =>
                      setItemForm((prev) => ({
                        ...prev,
                        variants: prev.variants.filter((_, i) => i !== idx),
                      }))
                    }
                    className="w-10 h-11 rounded-xl border border-[var(--pos-border)] text-[#DC2626] flex items-center justify-center hover:bg-red-50 dark:hover:bg-red-950/40 cursor-pointer"
                    aria-label="Remove variant"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                )}
              </div>
            ))}
          </div>
        </form>
      </Modal>

      {/* Delete Confirmation Modal */}
      <Modal
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        title="Delete Menu Item?"
        size="sm"
        footer={
          <>
            <Button variant="secondary" onClick={() => setDeleteTarget(null)}>
              Cancel
            </Button>
            <Button
              variant="danger"
              disabled={deleting}
              onClick={handleConfirmDeleteItem}
            >
              {deleting ? 'Deleting...' : 'Delete Item'}
            </Button>
          </>
        }
      >
        <p className="text-sm text-[var(--pos-text)]">
          Are you sure you want to delete{' '}
          <span className="font-bold">{deleteTarget?.name_en}</span>? This removes it
          from the menu.
        </p>
      </Modal>

      {/* Category Modal */}
      <Modal
        open={catModalOpen}
        onClose={() => setCatModalOpen(false)}
        title={editingCategory ? 'Rename Category' : 'Add Category'}
        size="sm"
        footer={
          <>
            <Button variant="secondary" onClick={() => setCatModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" form="cat-form" disabled={catSaving}>
              {catSaving ? 'Saving...' : 'Save Category'}
            </Button>
          </>
        }
      >
        <form id="cat-form" onSubmit={handleSaveCategory} className="space-y-4">
          <Input
            id="category-name"
            label="Category Name"
            required
            autoFocus
            value={catName}
            onChange={(e) => setCatName(e.target.value)}
            placeholder="e.g. Desserts"
          />
        </form>
      </Modal>

      {/* Deal Add/Edit Modal */}
      <Modal
        open={dealModalOpen}
        onClose={() => setDealModalOpen(false)}
        title={dealForm.id ? 'Edit Deal' : 'Add Deal'}
        size="md"
        footer={
          <>
            <Button variant="secondary" onClick={() => setDealModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" form="deal-form" disabled={dealSaving}>
              {dealSaving ? 'Saving...' : dealForm.id ? 'Save Changes' : 'Create Deal'}
            </Button>
          </>
        }
      >
        <form id="deal-form" onSubmit={handleSaveDeal} className="space-y-4">
          <ErrorBanner message={dealFormError} />

          <Input
            id="deal-name"
            label="Deal Name"
            required
            value={dealForm.name}
            onChange={(e) =>
              setDealForm((prev) => ({ ...prev, name: e.target.value }))
            }
            placeholder="e.g. Deal 13 - Family Feast"
          />

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Input
              id="deal-name-ur"
              label="Urdu Name (Optional)"
              dir="rtl"
              value={dealForm.name_ur}
              onChange={(e) =>
                setDealForm((prev) => ({ ...prev, name_ur: e.target.value }))
              }
            />
            <Input
              id="deal-price"
              label="Deal Price (Rs)"
              type="number"
              min="0"
              required
              value={dealForm.price}
              onChange={(e) =>
                setDealForm((prev) => ({ ...prev, price: e.target.value }))
              }
              placeholder="e.g. 2050"
            />
          </div>

          <label className="inline-flex items-center gap-2 text-sm font-semibold text-[var(--pos-text)] cursor-pointer">
            <input
              type="checkbox"
              checked={dealForm.is_available}
              onChange={(e) =>
                setDealForm((prev) => ({ ...prev, is_available: e.target.checked }))
              }
              className="w-4 h-4 accent-[#EA580C]"
            />
            <span>Deal available</span>
          </label>

          <div className="space-y-2 pt-2 border-t border-[var(--pos-border)]">
            <div className="flex items-center justify-between">
              <p className="text-xs font-bold uppercase tracking-wider text-[var(--pos-muted)]">
                Deal Contents (Printed on Kitchen Ticket)
              </p>
              <Button
                variant="secondary"
                size="sm"
                onClick={() =>
                  setDealForm((prev) => ({ ...prev, items: [...prev.items, ''] }))
                }
              >
                <Plus className="w-3.5 h-3.5" />
                Add Line
              </Button>
            </div>

            {dealForm.items.map((line, idx) => (
              <div key={idx} className="flex items-center gap-2">
                <input
                  type="text"
                  value={line}
                  onChange={(e) => {
                    const next = [...dealForm.items];
                    next[idx] = e.target.value;
                    setDealForm((prev) => ({ ...prev, items: next }));
                  }}
                  placeholder="e.g. 2 Medium Pizza"
                  className="flex-1 h-11 px-3 rounded-xl border border-[var(--pos-border)] bg-[var(--pos-surface)] text-sm text-[var(--pos-text)]"
                />
                {dealForm.items.length > 1 && (
                  <button
                    type="button"
                    onClick={() =>
                      setDealForm((prev) => ({
                        ...prev,
                        items: prev.items.filter((_, i) => i !== idx),
                      }))
                    }
                    className="w-10 h-11 rounded-xl border border-[var(--pos-border)] text-[#DC2626] flex items-center justify-center hover:bg-red-50 dark:hover:bg-red-950/40 cursor-pointer"
                    aria-label="Remove line"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                )}
              </div>
            ))}
          </div>
        </form>
      </Modal>
    </div>
  );
}
