import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Building2,
  Eye,
  Plus,
  ShoppingCart,
  Trash2,
  Wallet,
} from 'lucide-react';
import { api, getLocalDateString } from '../../api';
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
  Table,
  formatRs,
  useToast,
} from '../../components';

const UNITS = ['kg', 'litre', 'pcs', 'dozen', 'pack', 'box'];

const EMPTY_PURCHASE_ITEM = {
  item_name: '',
  qty: '1',
  unit: 'kg',
  unit_cost: '',
};

export default function PurchasesPage() {
  const toast = useToast();
  const [tab, setTab] = useState('purchases'); // 'purchases' | 'suppliers' | 'expenses'
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');

  const [suppliers, setSuppliers] = useState([]);
  const [purchases, setPurchases] = useState([]);
  const [expenses, setExpenses] = useState([]);
  const [itemNameSuggestions, setItemNameSuggestions] = useState([]);

  // Date filters
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');

  // New purchase form
  const [showPurchaseForm, setShowPurchaseForm] = useState(false);
  const [purchaseForm, setPurchaseForm] = useState({
    supplier_id: '',
    purchase_date: getLocalDateString(),
    paid_amount: '',
    notes: '',
    items: [{ ...EMPTY_PURCHASE_ITEM }],
  });
  const [purchaseSaving, setPurchaseSaving] = useState(false);
  const [purchaseFormError, setPurchaseFormError] = useState('');

  // Purchase detail modal
  const [detailPurchase, setDetailPurchase] = useState(null);

  // Delete confirmation modal (purchase or expense)
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);

  // Supplier modal
  const [supplierModalOpen, setSupplierModalOpen] = useState(false);
  const [supplierForm, setSupplierForm] = useState({
    id: null,
    name: '',
    phone: '',
    notes: '',
  });
  const [supplierSaving, setSupplierSaving] = useState(false);

  // New expense form
  const [expenseForm, setExpenseForm] = useState({
    title: '',
    amount: '',
    expense_date: getLocalDateString(),
    notes: '',
  });
  const [expenseSaving, setExpenseSaving] = useState(false);
  const [expenseError, setExpenseError] = useState('');

  const loadAll = useCallback(async () => {
    try {
      setLoading(true);
      setLoadError('');
      const [purchasesRes, suppliersRes, expensesRes, namesRes] =
        await Promise.all([
          api.getPurchases({ from: fromDate || undefined, to: toDate || undefined }),
          api.getSuppliers(),
          api.getExpenses({ from: fromDate || undefined, to: toDate || undefined }),
          api.getPurchaseItemNames(),
        ]);

      const purchaseList = Array.isArray(purchasesRes)
        ? purchasesRes
        : purchasesRes?.purchases || [];
      setPurchases(purchaseList);
      setSuppliers(
        Array.isArray(suppliersRes)
          ? suppliersRes
          : purchasesRes?.suppliers || []
      );
      setExpenses(Array.isArray(expensesRes) ? expensesRes : []);
      setItemNameSuggestions(Array.isArray(namesRes) ? namesRes : []);
    } catch (err) {
      setLoadError(err.message || 'Failed to load purchases and expenses');
    } finally {
      setLoading(false);
    }
  }, [fromDate, toDate]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const supplierMap = useMemo(() => {
    const map = new Map();
    for (const s of suppliers) map.set(Number(s.id), s);
    return map;
  }, [suppliers]);

  const purchaseGrandTotal = useMemo(() => {
    return purchaseForm.items.reduce((sum, row) => {
      const q = Number(row.qty) || 0;
      const c = Number(row.unit_cost) || 0;
      return sum + q * c;
    }, 0);
  }, [purchaseForm.items]);

  const totalPurchasesAmount = useMemo(
    () => purchases.reduce((sum, p) => sum + Number(p.total_amount || 0), 0),
    [purchases]
  );

  const totalExpensesAmount = useMemo(
    () => expenses.reduce((sum, e) => sum + Number(e.amount || 0), 0),
    [expenses]
  );

  const handleSavePurchase = async (e) => {
    e.preventDefault();
    setPurchaseFormError('');

    if (!purchaseForm.purchase_date) {
      setPurchaseFormError('Purchase date is required.');
      return;
    }

    const validItems = [];
    for (const row of purchaseForm.items) {
      if (!row.item_name.trim()) {
        setPurchaseFormError('Every row must have an item name.');
        return;
      }
      const qty = Number(row.qty);
      const cost = Number(row.unit_cost);
      if (Number.isNaN(qty) || qty <= 0) {
        setPurchaseFormError(`Quantity for "${row.item_name}" must be > 0.`);
        return;
      }
      if (row.unit_cost === '' || Number.isNaN(cost) || cost < 0) {
        setPurchaseFormError(`Unit cost for "${row.item_name}" must be >= 0.`);
        return;
      }
      validItems.push({
        item_name: row.item_name.trim(),
        qty,
        unit: row.unit || 'kg',
        unit_cost: cost,
      });
    }

    const paid =
      purchaseForm.paid_amount === ''
        ? purchaseGrandTotal
        : Number(purchaseForm.paid_amount);
    if (Number.isNaN(paid) || paid < 0) {
      setPurchaseFormError('Paid amount must be >= 0.');
      return;
    }
    if (paid > purchaseGrandTotal) {
      setPurchaseFormError('Paid amount cannot exceed grand total.');
      return;
    }

    try {
      setPurchaseSaving(true);
      await api.createPurchase({
        supplier_id: purchaseForm.supplier_id
          ? Number(purchaseForm.supplier_id)
          : null,
        purchase_date: purchaseForm.purchase_date,
        paid_amount: paid,
        notes: purchaseForm.notes.trim() || null,
        items: validItems,
      });
      setShowPurchaseForm(false);
      setPurchaseForm({
        supplier_id: '',
        purchase_date: getLocalDateString(),
        paid_amount: '',
        notes: '',
        items: [{ ...EMPTY_PURCHASE_ITEM }],
      });
      toast.success('Purchase recorded successfully.');
      await loadAll();
    } catch (err) {
      setPurchaseFormError(err.message || 'Failed to record purchase');
      toast.error(err.message || 'Failed to record purchase');
    } finally {
      setPurchaseSaving(false);
    }
  };

  const handleSaveSupplier = async (e) => {
    e.preventDefault();
    if (!supplierForm.name.trim()) return;
    try {
      setSupplierSaving(true);
      const payload = {
        name: supplierForm.name.trim(),
        phone: supplierForm.phone.trim() || null,
        notes: supplierForm.notes.trim() || null,
      };
      if (supplierForm.id) {
        await api.updateSupplier(supplierForm.id, payload);
        toast.success(`Updated supplier "${payload.name}".`);
      } else {
        await api.createSupplier(payload);
        toast.success(`Added supplier "${payload.name}".`);
      }
      setSupplierModalOpen(false);
      setSupplierForm({ id: null, name: '', phone: '', notes: '' });
      await loadAll();
    } catch (err) {
      toast.error(err.message || 'Failed to save supplier');
    } finally {
      setSupplierSaving(false);
    }
  };

  const handleAddExpense = async (e) => {
    e.preventDefault();
    setExpenseError('');
    if (!expenseForm.title.trim()) {
      setExpenseError('Expense title is required.');
      return;
    }
    const amt = Number(expenseForm.amount);
    if (expenseForm.amount === '' || Number.isNaN(amt) || amt < 0) {
      setExpenseError('Amount must be >= 0.');
      return;
    }
    if (!expenseForm.expense_date) {
      setExpenseError('Expense date is required.');
      return;
    }

    try {
      setExpenseSaving(true);
      await api.createExpense({
        title: expenseForm.title.trim(),
        amount: amt,
        expense_date: expenseForm.expense_date,
        notes: expenseForm.notes.trim() || null,
      });
      setExpenseForm({
        title: '',
        amount: '',
        expense_date: getLocalDateString(),
        notes: '',
      });
      toast.success('Expense recorded.');
      await loadAll();
    } catch (err) {
      setExpenseError(err.message || 'Failed to save expense');
      toast.error(err.message || 'Failed to save expense');
    } finally {
      setExpenseSaving(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget || deleting) return;
    const { type, item } = deleteTarget;
    try {
      setDeleting(true);
      if (type === 'purchase') {
        await api.deletePurchase(item.id);
        if (detailPurchase && detailPurchase.id === item.id) {
          setDetailPurchase(null);
        }
        toast.success('Purchase deleted.');
      } else {
        await api.deleteExpense(item.id);
        toast.success('Expense deleted.');
      }
      setDeleteTarget(null);
      await loadAll();
    } catch (err) {
      toast.error(err.message || `Failed to delete ${type}`);
    } finally {
      setDeleting(false);
    }
  };

  if (loading && purchases.length === 0 && expenses.length === 0) {
    return (
      <div>
        <PageHeader
          title="Purchases & Expenses"
          subtitle="Track stock purchases, suppliers, and operating expenses"
        />
        <LoadingSkeleton rows={5} />
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <PageHeader
        title="Purchases & Expenses"
        subtitle="Record ingredient purchases, manage suppliers, and track bills/salaries"
        actions={
          tab === 'purchases' ? (
            <Button
              variant="primary"
              onClick={() => setShowPurchaseForm((prev) => !prev)}
            >
              <Plus className="w-4 h-4" />
              {showPurchaseForm ? 'Close Form' : 'New Purchase'}
            </Button>
          ) : tab === 'suppliers' ? (
            <Button
              variant="primary"
              onClick={() => {
                setSupplierForm({ id: null, name: '', phone: '', notes: '' });
                setSupplierModalOpen(true);
              }}
            >
              <Plus className="w-4 h-4" />
              Add Supplier
            </Button>
          ) : null
        }
      />

      <ErrorBanner message={loadError} onRetry={loadAll} />

      {/* Navigation Tabs + Date Filter */}
      <Card bodyClassName="p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-1 bg-[var(--pos-surface)] p-1 rounded-xl border border-[var(--pos-border)] flex-wrap">
            <button
              type="button"
              onClick={() => setTab('purchases')}
              className={`h-10 px-4 rounded-lg text-sm font-semibold flex items-center gap-2 cursor-pointer transition ${
                tab === 'purchases'
                  ? 'bg-[#EA580C] text-white shadow-xs'
                  : 'text-[var(--pos-muted)] hover:text-[var(--pos-text)]'
              }`}
            >
              <ShoppingCart className="w-4 h-4" />
              <span>Purchases ({purchases.length})</span>
            </button>
            <button
              type="button"
              onClick={() => setTab('suppliers')}
              className={`h-10 px-4 rounded-lg text-sm font-semibold flex items-center gap-2 cursor-pointer transition ${
                tab === 'suppliers'
                  ? 'bg-[#EA580C] text-white shadow-xs'
                  : 'text-[var(--pos-muted)] hover:text-[var(--pos-text)]'
              }`}
            >
              <Building2 className="w-4 h-4" />
              <span>Suppliers ({suppliers.length})</span>
            </button>
            <button
              type="button"
              onClick={() => setTab('expenses')}
              className={`h-10 px-4 rounded-lg text-sm font-semibold flex items-center gap-2 cursor-pointer transition ${
                tab === 'expenses'
                  ? 'bg-[#EA580C] text-white shadow-xs'
                  : 'text-[var(--pos-muted)] hover:text-[var(--pos-text)]'
              }`}
            >
              <Wallet className="w-4 h-4" />
              <span>Expenses ({expenses.length})</span>
            </button>
          </div>

          {tab !== 'suppliers' && (
            <div className="flex flex-wrap items-center gap-2">
              <label className="text-xs font-semibold text-[var(--pos-muted)]">
                From
                <input
                  type="date"
                  value={fromDate}
                  onChange={(e) => setFromDate(e.target.value)}
                  className="ml-1.5 h-10 px-2.5 rounded-xl border border-[var(--pos-border)] bg-[var(--pos-surface)] text-xs sm:text-sm text-[var(--pos-text)]"
                />
              </label>
              <label className="text-xs font-semibold text-[var(--pos-muted)]">
                To
                <input
                  type="date"
                  value={toDate}
                  onChange={(e) => setToDate(e.target.value)}
                  className="ml-1.5 h-10 px-2.5 rounded-xl border border-[var(--pos-border)] bg-[var(--pos-surface)] text-xs sm:text-sm text-[var(--pos-text)]"
                />
              </label>
              {(fromDate || toDate) && (
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => {
                    setFromDate('');
                    setToDate('');
                  }}
                >
                  Clear
                </Button>
              )}
            </div>
          )}
        </div>
      </Card>

      {tab === 'purchases' && (
        <>
          {/* New Purchase Form */}
          {showPurchaseForm && (
            <Card
              title="Record New Purchase"
              subtitle="Item names autocomplete from previous purchases"
            >
              <form onSubmit={handleSavePurchase} className="space-y-4">
                <ErrorBanner message={purchaseFormError} />

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <Select
                    id="purchase-supplier"
                    label="Supplier"
                    value={purchaseForm.supplier_id}
                    onChange={(e) =>
                      setPurchaseForm((prev) => ({
                        ...prev,
                        supplier_id: e.target.value,
                      }))
                    }
                  >
                    <option value="">Walk-in / Cash Market</option>
                    {suppliers.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name}
                      </option>
                    ))}
                  </Select>

                  <Input
                    id="purchase-date"
                    label="Purchase Date"
                    type="date"
                    required
                    value={purchaseForm.purchase_date}
                    onChange={(e) =>
                      setPurchaseForm((prev) => ({
                        ...prev,
                        purchase_date: e.target.value,
                      }))
                    }
                  />

                  <Input
                    id="purchase-paid"
                    label={`Paid Amount (Grand Total: ${formatRs(purchaseGrandTotal)})`}
                    type="number"
                    min="0"
                    value={purchaseForm.paid_amount}
                    onChange={(e) =>
                      setPurchaseForm((prev) => ({
                        ...prev,
                        paid_amount: e.target.value,
                      }))
                    }
                    placeholder={String(purchaseGrandTotal)}
                  />
                </div>

                {/* Item Rows */}
                <div className="space-y-2.5 pt-2 border-t border-[var(--pos-border)]">
                  <div className="flex items-center justify-between">
                    <p className="text-xs font-bold uppercase tracking-wider text-[var(--pos-muted)]">
                      Purchased Items
                    </p>
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() =>
                        setPurchaseForm((prev) => ({
                          ...prev,
                          items: [...prev.items, { ...EMPTY_PURCHASE_ITEM }],
                        }))
                      }
                    >
                      <Plus className="w-3.5 h-3.5" />
                      Add Row
                    </Button>
                  </div>

                  <datalist id="purchase-item-names-list">
                    {itemNameSuggestions.map((name) => (
                      <option key={name} value={name} />
                    ))}
                  </datalist>

                  <div className="space-y-2">
                    {purchaseForm.items.map((row, idx) => {
                      const lineTotal =
                        (Number(row.qty) || 0) * (Number(row.unit_cost) || 0);
                      return (
                        <div
                          key={idx}
                          className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center p-3 rounded-xl bg-[var(--pos-surface)] border border-[var(--pos-border)]"
                        >
                          <div className="sm:col-span-4">
                            <input
                              type="text"
                              list="purchase-item-names-list"
                              required
                              value={row.item_name}
                              onChange={(e) => {
                                const next = [...purchaseForm.items];
                                next[idx] = { ...next[idx], item_name: e.target.value };
                                setPurchaseForm((prev) => ({ ...prev, items: next }));
                              }}
                              placeholder="Item (e.g. Chicken, Atta, Oil)"
                              className="w-full h-10 px-3 rounded-xl border border-[var(--pos-border)] bg-[var(--pos-card)] text-sm text-[var(--pos-text)]"
                            />
                          </div>
                          <div className="sm:col-span-2">
                            <input
                              type="number"
                              min="0.01"
                              step="any"
                              required
                              value={row.qty}
                              onChange={(e) => {
                                const next = [...purchaseForm.items];
                                next[idx] = { ...next[idx], qty: e.target.value };
                                setPurchaseForm((prev) => ({ ...prev, items: next }));
                              }}
                              placeholder="Qty"
                              className="w-full h-10 px-3 rounded-xl border border-[var(--pos-border)] bg-[var(--pos-card)] text-sm text-[var(--pos-text)]"
                            />
                          </div>
                          <div className="sm:col-span-2">
                            <select
                              value={row.unit}
                              onChange={(e) => {
                                const next = [...purchaseForm.items];
                                next[idx] = { ...next[idx], unit: e.target.value };
                                setPurchaseForm((prev) => ({ ...prev, items: next }));
                              }}
                              className="w-full h-10 px-2.5 rounded-xl border border-[var(--pos-border)] bg-[var(--pos-card)] text-sm text-[var(--pos-text)]"
                            >
                              {UNITS.map((u) => (
                                <option key={u} value={u}>
                                  {u}
                                </option>
                              ))}
                            </select>
                          </div>
                          <div className="sm:col-span-2">
                            <input
                              type="number"
                              min="0"
                              step="any"
                              required
                              value={row.unit_cost}
                              onChange={(e) => {
                                const next = [...purchaseForm.items];
                                next[idx] = { ...next[idx], unit_cost: e.target.value };
                                setPurchaseForm((prev) => ({ ...prev, items: next }));
                              }}
                              placeholder="Unit cost"
                              className="w-full h-10 px-3 rounded-xl border border-[var(--pos-border)] bg-[var(--pos-card)] text-sm text-[var(--pos-text)]"
                            />
                          </div>
                          <div className="sm:col-span-2 flex items-center justify-between sm:justify-end gap-2">
                            <span className="text-sm font-bold text-[#EA580C]">
                              {formatRs(lineTotal)}
                            </span>
                            {purchaseForm.items.length > 1 && (
                              <button
                                type="button"
                                onClick={() =>
                                  setPurchaseForm((prev) => ({
                                    ...prev,
                                    items: prev.items.filter((_, i) => i !== idx),
                                  }))
                                }
                                className="w-9 h-9 rounded-lg text-[#DC2626] hover:bg-red-50 dark:hover:bg-red-950/40 flex items-center justify-center cursor-pointer"
                                aria-label="Remove item row"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-[var(--pos-border)]">
                  <div>
                    <span className="text-xs font-semibold uppercase text-[var(--pos-muted)]">
                      Grand Total:{' '}
                    </span>
                    <span className="text-xl font-extrabold text-[#EA580C]">
                      {formatRs(purchaseGrandTotal)}
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <Button
                      variant="secondary"
                      onClick={() => setShowPurchaseForm(false)}
                    >
                      Cancel
                    </Button>
                    <Button type="submit" disabled={purchaseSaving}>
                      {purchaseSaving ? 'Saving...' : 'Save Purchase'}
                    </Button>
                  </div>
                </div>
              </form>
            </Card>
          )}

          {/* Purchase History Table */}
          <Table
            columns={[
              { key: 'purchase_date', label: 'Date', nowrap: true },
              {
                key: 'supplier_id',
                label: 'Supplier',
                render: (row) =>
                  row.supplier_name ||
                  supplierMap.get(Number(row.supplier_id))?.name ||
                  'Walk-in / Market',
              },
              {
                key: 'items',
                label: 'Items',
                render: (row) =>
                  (row.items || [])
                    .map((it) => `${it.item_name} (${it.qty} ${it.unit})`)
                    .join(', ') || '-',
              },
              {
                key: 'total_amount',
                label: 'Total',
                align: 'right',
                nowrap: true,
                render: (row) => (
                  <span className="font-bold">{formatRs(row.total_amount)}</span>
                ),
              },
              {
                key: 'paid_amount',
                label: 'Paid',
                align: 'right',
                nowrap: true,
                render: (row) => {
                  const total = Number(row.total_amount || 0);
                  const paid = Number(row.paid_amount || 0);
                  return (
                    <div className="inline-flex items-center gap-1.5">
                      <span>{formatRs(paid)}</span>
                      <Badge tone={paid >= total ? 'success' : 'warning'}>
                        {paid >= total ? 'Paid' : `Due ${formatRs(total - paid)}`}
                      </Badge>
                    </div>
                  );
                },
              },
              {
                key: 'actions',
                label: '',
                align: 'right',
                nowrap: true,
                render: (row) => (
                  <div className="inline-flex items-center gap-1.5">
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={(e) => {
                        e.stopPropagation();
                        setDetailPurchase(row);
                      }}
                    >
                      <Eye className="w-3.5 h-3.5" />
                      View
                    </Button>
                    <Button
                      variant="danger"
                      size="sm"
                      disabled={deleting && deleteTarget?.type === 'purchase' && deleteTarget?.item?.id === row.id}
                      onClick={(e) => {
                        e.stopPropagation();
                        setDeleteTarget({ type: 'purchase', item: row });
                      }}
                      aria-label={`Delete purchase #${row.id}`}
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      {deleting && deleteTarget?.type === 'purchase' && deleteTarget?.item?.id === row.id
                        ? 'Deleting...'
                        : 'Delete'}
                    </Button>
                  </div>
                ),
              },
            ]}
            data={purchases}
            emptyTitle="No purchases recorded"
            emptyDescription="Click 'New Purchase' to record stock or ingredient purchases."
            onRowClick={(row) => setDetailPurchase(row)}
            footerRow={
              purchases.length > 0 && (
                <tr>
                  <td colSpan={3} className="px-4 py-3 text-[var(--pos-muted)]">
                    Total ({purchases.length} purchases)
                  </td>
                  <td className="px-4 py-3 text-right text-[#EA580C]">
                    {formatRs(totalPurchasesAmount)}
                  </td>
                  <td colSpan={2} />
                </tr>
              )
            }
          />
        </>
      )}

      {tab === 'suppliers' && (
        <Table
          columns={[
            {
              key: 'name',
              label: 'Supplier Name',
              render: (row) => <span className="font-bold">{row.name}</span>,
            },
            {
              key: 'phone',
              label: 'Phone',
              nowrap: true,
              render: (row) => row.phone || '-',
            },
            {
              key: 'notes',
              label: 'Notes',
              render: (row) => row.notes || '-',
            },
            {
              key: 'actions',
              label: 'Actions',
              align: 'right',
              nowrap: true,
              render: (row) => (
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => {
                    setSupplierForm({
                      id: row.id,
                      name: row.name || '',
                      phone: row.phone || '',
                      notes: row.notes || '',
                    });
                    setSupplierModalOpen(true);
                  }}
                >
                  Edit
                </Button>
              ),
            },
          ]}
          data={suppliers}
          emptyTitle="No suppliers yet"
          emptyDescription="Add your regular suppliers (chicken, flour, oil, dairy)."
        />
      )}

      {tab === 'expenses' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
          <Card title="Add Expense" subtitle="Electricity, rent, salaries, gas">
            <form onSubmit={handleAddExpense} className="space-y-4">
              <ErrorBanner message={expenseError} />

              <Input
                id="expense-title"
                label="Title"
                required
                value={expenseForm.title}
                onChange={(e) =>
                  setExpenseForm((prev) => ({ ...prev, title: e.target.value }))
                }
                placeholder="e.g. Electricity Bill, Shop Rent, Salaries"
              />

              <Input
                id="expense-amount"
                label="Amount (Rs)"
                type="number"
                min="0"
                required
                value={expenseForm.amount}
                onChange={(e) =>
                  setExpenseForm((prev) => ({ ...prev, amount: e.target.value }))
                }
                placeholder="0"
              />

              <Input
                id="expense-date"
                label="Date"
                type="date"
                required
                value={expenseForm.expense_date}
                onChange={(e) =>
                  setExpenseForm((prev) => ({
                    ...prev,
                    expense_date: e.target.value,
                  }))
                }
              />

              <Input
                id="expense-notes"
                label="Notes (Optional)"
                value={expenseForm.notes}
                onChange={(e) =>
                  setExpenseForm((prev) => ({ ...prev, notes: e.target.value }))
                }
                placeholder="Optional details"
              />

              <Button type="submit" className="w-full" disabled={expenseSaving}>
                {expenseSaving ? 'Saving...' : 'Add Expense'}
              </Button>
            </form>
          </Card>

          <div className="lg:col-span-2">
            <Table
              columns={[
                { key: 'expense_date', label: 'Date', nowrap: true },
                {
                  key: 'title',
                  label: 'Expense',
                  render: (row) => (
                    <div>
                      <p className="font-bold">{row.title}</p>
                      {row.notes && (
                        <p className="text-xs text-[var(--pos-muted)]">{row.notes}</p>
                      )}
                    </div>
                  ),
                },
                {
                  key: 'amount',
                  label: 'Amount',
                  align: 'right',
                  nowrap: true,
                  render: (row) => (
                    <span className="font-bold text-[#EA580C]">
                      {formatRs(row.amount)}
                    </span>
                  ),
                },
                {
                  key: 'actions',
                  label: '',
                  align: 'right',
                  nowrap: true,
                  render: (row) => (
                    <Button
                      variant="danger"
                      size="sm"
                      disabled={deleting && deleteTarget?.type === 'expense' && deleteTarget?.item?.id === row.id}
                      onClick={() => setDeleteTarget({ type: 'expense', item: row })}
                      aria-label={`Delete expense ${row.title}`}
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      {deleting && deleteTarget?.type === 'expense' && deleteTarget?.item?.id === row.id
                        ? 'Deleting...'
                        : 'Delete'}
                    </Button>
                  ),
                },
              ]}
              data={expenses}
              emptyTitle="No expenses found"
              emptyDescription="Record rent, electricity, gas, or staff salaries on the left."
              footerRow={
                expenses.length > 0 && (
                  <tr>
                    <td colSpan={2} className="px-4 py-3 text-[var(--pos-muted)]">
                      Total ({expenses.length} expenses)
                    </td>
                    <td className="px-4 py-3 text-right text-[#EA580C]">
                      {formatRs(totalExpensesAmount)}
                    </td>
                    <td />
                  </tr>
                )
              }
            />
          </div>
        </div>
      )}

      {/* Purchase Detail Modal */}
      <Modal
        open={Boolean(detailPurchase)}
        onClose={() => setDetailPurchase(null)}
        title={detailPurchase ? `Purchase #${detailPurchase.id}` : 'Purchase Detail'}
        subtitle={
          detailPurchase
            ? `${detailPurchase.purchase_date} · ${
                detailPurchase.supplier_name ||
                supplierMap.get(Number(detailPurchase.supplier_id))?.name ||
                'Walk-in / Market'
              }`
            : ''
        }
        footer={
          <Button variant="secondary" onClick={() => setDetailPurchase(null)}>
            Close
          </Button>
        }
      >
        {detailPurchase && (
          <div className="space-y-4">
            <div className="rounded-xl border border-[var(--pos-border)] overflow-hidden">
              <table className="w-full text-sm text-left">
                <thead className="bg-[var(--pos-surface)] text-xs uppercase text-[var(--pos-muted)]">
                  <tr>
                    <th className="px-3 py-2">Item</th>
                    <th className="px-3 py-2 text-right">Qty</th>
                    <th className="px-3 py-2 text-right">Unit Cost</th>
                    <th className="px-3 py-2 text-right">Total</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--pos-border)]">
                  {(detailPurchase.items || []).map((it, idx) => (
                    <tr key={idx}>
                      <td className="px-3 py-2 font-semibold">{it.item_name}</td>
                      <td className="px-3 py-2 text-right">
                        {it.qty} {it.unit}
                      </td>
                      <td className="px-3 py-2 text-right">
                        {formatRs(it.unit_cost)}
                      </td>
                      <td className="px-3 py-2 text-right font-bold">
                        {formatRs((Number(it.qty) || 0) * (Number(it.unit_cost) || 0))}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="flex justify-between items-center p-3 rounded-xl bg-[var(--pos-surface)]">
              <div>
                <p className="text-xs text-[var(--pos-muted)]">Paid Amount</p>
                <p className="text-sm font-bold text-[var(--pos-text)]">
                  {formatRs(detailPurchase.paid_amount)}
                </p>
              </div>
              <div className="text-right">
                <p className="text-xs text-[var(--pos-muted)]">Grand Total</p>
                <p className="text-lg font-extrabold text-[#EA580C]">
                  {formatRs(detailPurchase.total_amount)}
                </p>
              </div>
            </div>
          </div>
        )}
      </Modal>

      {/* Supplier Modal */}
      <Modal
        open={supplierModalOpen}
        onClose={() => setSupplierModalOpen(false)}
        title={supplierForm.id ? 'Edit Supplier' : 'Add Supplier'}
        size="sm"
        footer={
          <>
            <Button
              variant="secondary"
              onClick={() => setSupplierModalOpen(false)}
            >
              Cancel
            </Button>
            <Button type="submit" form="supplier-form" disabled={supplierSaving}>
              {supplierSaving ? 'Saving...' : 'Save Supplier'}
            </Button>
          </>
        }
      >
        <form id="supplier-form" onSubmit={handleSaveSupplier} className="space-y-4">
          <Input
            id="supplier-name"
            label="Supplier Name"
            required
            autoFocus
            value={supplierForm.name}
            onChange={(e) =>
              setSupplierForm((prev) => ({ ...prev, name: e.target.value }))
            }
            placeholder="e.g. Chicken Supplier"
          />
          <Input
            id="supplier-phone"
            label="Phone Number"
            value={supplierForm.phone}
            onChange={(e) =>
              setSupplierForm((prev) => ({ ...prev, phone: e.target.value }))
            }
            placeholder="0300-0000000"
          />
          <Input
            id="supplier-notes"
            label="Notes (Optional)"
            value={supplierForm.notes}
            onChange={(e) =>
              setSupplierForm((prev) => ({ ...prev, notes: e.target.value }))
            }
          />
        </form>
      </Modal>

      {/* Delete Confirmation Modal */}
      <Modal
        open={Boolean(deleteTarget)}
        onClose={() => {
          if (!deleting) setDeleteTarget(null);
        }}
        title={
          deleteTarget?.type === 'purchase'
            ? 'Delete Purchase'
            : 'Delete Expense'
        }
        size="sm"
        footer={
          <>
            <Button
              variant="secondary"
              disabled={deleting}
              onClick={() => setDeleteTarget(null)}
            >
              Cancel
            </Button>
            <Button
              variant="danger"
              disabled={deleting}
              onClick={handleConfirmDelete}
            >
              <Trash2 className="w-4 h-4" />
              {deleting ? 'Deleting...' : 'Delete'}
            </Button>
          </>
        }
      >
        {deleteTarget && (
          <div className="space-y-3 text-sm">
            <p className="text-[var(--pos-text)]">
              {deleteTarget.type === 'purchase'
                ? 'Delete this purchase? Totals in reports will change. This cannot be undone.'
                : 'Delete this expense? Totals in reports will change. This cannot be undone.'}
            </p>
            {deleteTarget.type === 'purchase' ? (
              <div className="p-3 rounded-xl bg-[var(--pos-surface)] border border-[var(--pos-border)] space-y-1">
                <p>
                  <span className="text-[var(--pos-muted)]">Supplier: </span>
                  <span className="font-bold">
                    {deleteTarget.item.supplier_name ||
                      supplierMap.get(Number(deleteTarget.item.supplier_id))?.name ||
                      'Walk-in / Market'}
                  </span>
                </p>
                <p>
                  <span className="text-[var(--pos-muted)]">Date: </span>
                  <span>{deleteTarget.item.purchase_date}</span>
                </p>
                <p>
                  <span className="text-[var(--pos-muted)]">Total: </span>
                  <span className="font-extrabold text-[#EA580C]">
                    {formatRs(deleteTarget.item.total_amount)}
                  </span>
                </p>
              </div>
            ) : (
              <div className="p-3 rounded-xl bg-[var(--pos-surface)] border border-[var(--pos-border)] space-y-1">
                <p>
                  <span className="text-[var(--pos-muted)]">Description: </span>
                  <span className="font-bold">{deleteTarget.item.title}</span>
                </p>
                {deleteTarget.item.notes && (
                  <p className="text-xs text-[var(--pos-muted)]">
                    {deleteTarget.item.notes}
                  </p>
                )}
                <p>
                  <span className="text-[var(--pos-muted)]">Date: </span>
                  <span>{deleteTarget.item.expense_date}</span>
                </p>
                <p>
                  <span className="text-[var(--pos-muted)]">Amount: </span>
                  <span className="font-extrabold text-[#EA580C]">
                    {formatRs(deleteTarget.item.amount)}
                  </span>
                </p>
              </div>
            )}
          </div>
        )}
      </Modal>
    </div>
  );
}
