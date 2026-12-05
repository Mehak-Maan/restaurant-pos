import { Router } from 'express';
import { query, withTransaction } from '../db.js';
import { requireAuth, requireRole } from '../middleware/auth.js';
import {
  getKarachiToday,
  handleRouteError,
  HttpError,
  isValidDateString,
  parseNonNegativeNumber,
  parsePositiveInt,
  roundMoney,
  toNumber,
  writeAuditLog,
} from '../utils/helpers.js';

const router = Router();

function formatPurchaseItem(row) {
  return {
    id: row.id,
    item_name: row.item_name,
    qty: toNumber(row.qty),
    unit: row.unit,
    unit_cost: toNumber(row.unit_cost),
    line_total: toNumber(row.line_total),
  };
}

function formatPurchase(row, items) {
  return {
    id: row.id,
    supplier_id: row.supplier_id,
    supplier_name: row.supplier_name ?? null,
    purchase_date: row.purchase_date,
    total_amount: toNumber(row.total_amount),
    paid_amount: toNumber(row.paid_amount),
    notes: row.notes,
    created_by: row.created_by,
    created_at: row.created_at,
    items,
  };
}

function formatExpense(row) {
  return {
    id: row.id,
    title: row.title,
    amount: toNumber(row.amount),
    expense_date: row.expense_date,
    notes: row.notes,
    created_by: row.created_by,
    created_at: row.created_at,
  };
}

async function loadPurchasesWithItems(client, whereClause, params) {
  const { rows: purchaseRows } = await client.query(
    `SELECT p.id, p.supplier_id, s.name AS supplier_name,
            to_char(p.purchase_date, 'YYYY-MM-DD') AS purchase_date,
            p.total_amount, p.paid_amount, p.notes, p.created_by, p.created_at
     FROM purchases p
     LEFT JOIN suppliers s ON s.id = p.supplier_id
     ${whereClause}
     ORDER BY p.purchase_date DESC, p.id DESC`,
    params
  );

  if (purchaseRows.length === 0) return [];

  const purchaseIds = purchaseRows.map((p) => p.id);
  const { rows: itemRows } = await client.query(
    `SELECT id, purchase_id, item_name, qty, unit, unit_cost, line_total
     FROM purchase_items
     WHERE purchase_id = ANY($1::int[])
     ORDER BY id`,
    [purchaseIds]
  );

  const itemsByPurchase = new Map();
  for (const row of itemRows) {
    if (!itemsByPurchase.has(row.purchase_id)) {
      itemsByPurchase.set(row.purchase_id, []);
    }
    itemsByPurchase.get(row.purchase_id).push(formatPurchaseItem(row));
  }

  return purchaseRows.map((p) => formatPurchase(p, itemsByPurchase.get(p.id) || []));
}

router.get('/suppliers', requireAuth, requireRole('admin'), async (req, res) => {
  try {
    const { rows } = await query('SELECT id, name, phone, notes FROM suppliers ORDER BY id');
    return res.json(rows);
  } catch (err) {
    return handleRouteError(res, err, 'GET /suppliers');
  }
});

router.post('/suppliers', requireAuth, requireRole('admin'), async (req, res) => {
  try {
    const { name, phone = null, notes = null } = req.body || {};
    if (typeof name !== 'string' || !name.trim()) {
      throw new HttpError(400, 'Supplier name is required');
    }

    const cleanPhone = typeof phone === 'string' && phone.trim() ? phone.trim() : null;
    const cleanNotes = typeof notes === 'string' && notes.trim() ? notes.trim() : null;

    const created = await withTransaction(async (client) => {
      const { rows } = await client.query(
        `INSERT INTO suppliers (name, phone, notes)
         VALUES ($1, $2, $3)
         RETURNING id, name, phone, notes`,
        [name.trim(), cleanPhone, cleanNotes]
      );
      const supplier = rows[0];

      await writeAuditLog(client, {
        userId: req.user.id,
        action: 'supplier.create',
        entity: 'suppliers',
        entityId: supplier.id,
        details: supplier,
      });

      return supplier;
    });

    return res.status(201).json(created);
  } catch (err) {
    return handleRouteError(res, err, 'POST /suppliers');
  }
});

router.put('/suppliers/:id', requireAuth, requireRole('admin'), async (req, res) => {
  try {
    const id = parsePositiveInt(req.params.id, 'supplier id');
    const { name, phone, notes } = req.body || {};

    if (name !== undefined && (typeof name !== 'string' || !name.trim())) {
      throw new HttpError(400, 'Supplier name must be a non-empty string');
    }

    const updated = await withTransaction(async (client) => {
      const { rows: existingRows } = await client.query(
        'SELECT id, name, phone, notes FROM suppliers WHERE id = $1',
        [id]
      );
      if (existingRows.length === 0) {
        throw new HttpError(404, 'Supplier not found');
      }
      const existing = existingRows[0];

      const nextName = name !== undefined ? name.trim() : existing.name;
      const nextPhone =
        phone !== undefined
          ? typeof phone === 'string' && phone.trim()
            ? phone.trim()
            : null
          : existing.phone;
      const nextNotes =
        notes !== undefined
          ? typeof notes === 'string' && notes.trim()
            ? notes.trim()
            : null
          : existing.notes;

      const { rows } = await client.query(
        `UPDATE suppliers
         SET name = $1, phone = $2, notes = $3
         WHERE id = $4
         RETURNING id, name, phone, notes`,
        [nextName, nextPhone, nextNotes, id]
      );

      await writeAuditLog(client, {
        userId: req.user.id,
        action: 'supplier.update',
        entity: 'suppliers',
        entityId: id,
        details: { old: existing, new: rows[0] },
      });

      return rows[0];
    });

    return res.json(updated);
  } catch (err) {
    return handleRouteError(res, err, 'PUT /suppliers/:id');
  }
});

router.get('/purchase-item-names', requireAuth, requireRole('admin'), async (req, res) => {
  try {
    const q = typeof req.query.q === 'string' ? req.query.q.trim() : '';
    const { rows } = await query(
      `SELECT MIN(trim(item_name)) AS item_name
       FROM purchase_items
       WHERE ($1::text = '' OR lower(trim(item_name)) LIKE '%' || lower($1) || '%')
       GROUP BY lower(trim(item_name))
       ORDER BY COUNT(*) DESC, MIN(trim(item_name)) ASC
       LIMIT 20`,
      [q]
    );
    return res.json(rows.map((r) => r.item_name));
  } catch (err) {
    return handleRouteError(res, err, 'GET /purchase-item-names');
  }
});

router.get('/purchases', requireAuth, requireRole('admin'), async (req, res) => {
  try {
    const { from, to, supplier_id } = req.query;
    const conditions = [];
    const params = [];

    if (from !== undefined && from !== '') {
      if (!isValidDateString(String(from))) {
        throw new HttpError(400, 'from must be a valid YYYY-MM-DD date');
      }
      params.push(String(from));
      conditions.push(`p.purchase_date >= $${params.length}::date`);
    }
    if (to !== undefined && to !== '') {
      if (!isValidDateString(String(to))) {
        throw new HttpError(400, 'to must be a valid YYYY-MM-DD date');
      }
      params.push(String(to));
      conditions.push(`p.purchase_date <= $${params.length}::date`);
    }
    if (supplier_id !== undefined && supplier_id !== '') {
      const supId = parsePositiveInt(supplier_id, 'supplier_id');
      params.push(supId);
      conditions.push(`p.supplier_id = $${params.length}`);
    }

    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
    const purchases = await loadPurchasesWithItems({ query }, whereClause, params);
    return res.json(purchases);
  } catch (err) {
    return handleRouteError(res, err, 'GET /purchases');
  }
});

router.get('/purchases/:id', requireAuth, requireRole('admin'), async (req, res) => {
  try {
    const id = parsePositiveInt(req.params.id, 'purchase id');
    const purchases = await loadPurchasesWithItems({ query }, 'WHERE p.id = $1', [id]);
    if (purchases.length === 0) {
      throw new HttpError(404, 'Purchase not found');
    }
    return res.json(purchases[0]);
  } catch (err) {
    return handleRouteError(res, err, 'GET /purchases/:id');
  }
});

router.post('/purchases', requireAuth, requireRole('admin'), async (req, res) => {
  try {
    const {
      supplier_id = null,
      purchase_date,
      paid_amount = 0,
      notes = null,
      items,
    } = req.body || {};

    const supplierId =
      supplier_id === null || supplier_id === undefined || supplier_id === ''
        ? null
        : parsePositiveInt(supplier_id, 'supplier_id');

    const resolvedDate =
      purchase_date === undefined || purchase_date === null || purchase_date === ''
        ? getKarachiToday()
        : String(purchase_date);

    if (!isValidDateString(resolvedDate)) {
      throw new HttpError(400, 'purchase_date must be a valid YYYY-MM-DD date');
    }

    if (!Array.isArray(items) || items.length === 0) {
      throw new HttpError(400, 'items must be a non-empty array');
    }

    const parsedItems = items.map((item, idx) => {
      if (!item || typeof item !== 'object') {
        throw new HttpError(400, `items[${idx}] must be an object`);
      }
      if (typeof item.item_name !== 'string' || !item.item_name.trim()) {
        throw new HttpError(400, `items[${idx}].item_name is required`);
      }

      if (typeof item.qty === 'boolean' || item.qty === null || item.qty === undefined) {
        throw new HttpError(400, `items[${idx}].qty must be greater than 0`);
      }
      const qty = Number(item.qty);
      if (!Number.isFinite(qty) || qty <= 0) {
        throw new HttpError(400, `items[${idx}].qty must be greater than 0`);
      }
      const roundedQty = Math.round((qty + Number.EPSILON) * 1000) / 1000;

      const unit =
        typeof item.unit === 'string' && item.unit.trim() ? item.unit.trim() : 'pcs';

      const unitCost = roundMoney(parseNonNegativeNumber(item.unit_cost, `items[${idx}].unit_cost`));
      const lineTotal = roundMoney(roundedQty * unitCost);

      return {
        item_name: item.item_name.trim(),
        qty: roundedQty,
        unit,
        unit_cost: unitCost,
        line_total: lineTotal,
      };
    });

    const totalAmount = roundMoney(
      parsedItems.reduce((sum, item) => sum + item.line_total, 0)
    );
    const paidAmount = roundMoney(parseNonNegativeNumber(paid_amount, 'paid_amount'));
    if (paidAmount > totalAmount) {
      throw new HttpError(400, 'paid_amount cannot exceed total_amount');
    }

    const cleanNotes = typeof notes === 'string' && notes.trim() ? notes.trim() : null;

    const created = await withTransaction(async (client) => {
      if (supplierId !== null) {
        const { rows: supRows } = await client.query(
          'SELECT id FROM suppliers WHERE id = $1',
          [supplierId]
        );
        if (supRows.length === 0) {
          throw new HttpError(400, `Supplier ${supplierId} not found`);
        }
      }

      const { rows: purchaseRows } = await client.query(
        `INSERT INTO purchases (supplier_id, purchase_date, total_amount, paid_amount, notes, created_by)
         VALUES ($1, $2::date, $3, $4, $5, $6)
         RETURNING id`,
        [supplierId, resolvedDate, totalAmount, paidAmount, cleanNotes, req.user.id]
      );
      const purchaseId = purchaseRows[0].id;

      for (const item of parsedItems) {
        await client.query(
          `INSERT INTO purchase_items (purchase_id, item_name, qty, unit, unit_cost)
           VALUES ($1, $2, $3, $4, $5)`,
          [purchaseId, item.item_name, item.qty, item.unit, item.unit_cost]
        );
      }

      await writeAuditLog(client, {
        userId: req.user.id,
        action: 'purchase.create',
        entity: 'purchases',
        entityId: purchaseId,
        details: {
          supplier_id: supplierId,
          purchase_date: resolvedDate,
          total_amount: totalAmount,
          paid_amount: paidAmount,
          item_count: parsedItems.length,
        },
      });

      const [saved] = await loadPurchasesWithItems(client, 'WHERE p.id = $1', [purchaseId]);
      return saved;
    });

    return res.status(201).json(created);
  } catch (err) {
    return handleRouteError(res, err, 'POST /purchases');
  }
});

router.delete('/purchases/:id', requireAuth, requireRole('admin'), async (req, res) => {
  try {
    const purchaseId = parsePositiveInt(req.params.id, 'purchase id');

    const deleted = await withTransaction(async (client) => {
      const [existing] = await loadPurchasesWithItems(client, 'WHERE p.id = $1', [purchaseId]);
      if (!existing) {
        throw new HttpError(404, 'Purchase not found');
      }

      // purchase_items are removed by ON DELETE CASCADE
      await client.query('DELETE FROM purchases WHERE id = $1', [purchaseId]);

      await writeAuditLog(client, {
        userId: req.user.id,
        action: 'purchase.delete',
        entity: 'purchases',
        entityId: purchaseId,
        details: existing,
      });

      return existing;
    });

    return res.json({ ok: true, id: purchaseId, deleted });
  } catch (err) {
    return handleRouteError(res, err, 'DELETE /purchases/:id');
  }
});

router.get('/expenses', requireAuth, requireRole('admin'), async (req, res) => {
  try {
    const { from, to } = req.query;
    const conditions = [];
    const params = [];

    if (from !== undefined && from !== '') {
      if (!isValidDateString(String(from))) {
        throw new HttpError(400, 'from must be a valid YYYY-MM-DD date');
      }
      params.push(String(from));
      conditions.push(`expense_date >= $${params.length}::date`);
    }
    if (to !== undefined && to !== '') {
      if (!isValidDateString(String(to))) {
        throw new HttpError(400, 'to must be a valid YYYY-MM-DD date');
      }
      params.push(String(to));
      conditions.push(`expense_date <= $${params.length}::date`);
    }

    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
    const { rows } = await query(
      `SELECT id, title, amount, to_char(expense_date, 'YYYY-MM-DD') AS expense_date,
              notes, created_by, created_at
       FROM expenses
       ${whereClause}
       ORDER BY expense_date DESC, id DESC`,
      params
    );

    return res.json(rows.map(formatExpense));
  } catch (err) {
    return handleRouteError(res, err, 'GET /expenses');
  }
});

router.post('/expenses', requireAuth, requireRole('admin'), async (req, res) => {
  try {
    const { title, amount, expense_date, notes = null } = req.body || {};
    if (typeof title !== 'string' || !title.trim()) {
      throw new HttpError(400, 'Expense title is required');
    }

    const parsedAmount = roundMoney(parseNonNegativeNumber(amount, 'amount'));
    const resolvedDate =
      expense_date === undefined || expense_date === null || expense_date === ''
        ? getKarachiToday()
        : String(expense_date);
    if (!isValidDateString(resolvedDate)) {
      throw new HttpError(400, 'expense_date must be a valid YYYY-MM-DD date');
    }
    const cleanNotes = typeof notes === 'string' && notes.trim() ? notes.trim() : null;

    const created = await withTransaction(async (client) => {
      const { rows } = await client.query(
        `INSERT INTO expenses (title, amount, expense_date, notes, created_by)
         VALUES ($1, $2, $3::date, $4, $5)
         RETURNING id, title, amount, to_char(expense_date, 'YYYY-MM-DD') AS expense_date,
                   notes, created_by, created_at`,
        [title.trim(), parsedAmount, resolvedDate, cleanNotes, req.user.id]
      );
      const expense = formatExpense(rows[0]);

      await writeAuditLog(client, {
        userId: req.user.id,
        action: 'expense.create',
        entity: 'expenses',
        entityId: expense.id,
        details: {
          title: expense.title,
          amount: expense.amount,
          expense_date: expense.expense_date,
        },
      });

      return expense;
    });

    return res.status(201).json(created);
  } catch (err) {
    return handleRouteError(res, err, 'POST /expenses');
  }
});

router.delete('/expenses/:id', requireAuth, requireRole('admin'), async (req, res) => {
  try {
    const expenseId = parsePositiveInt(req.params.id, 'expense id');

    const deleted = await withTransaction(async (client) => {
      const { rows } = await client.query(
        `DELETE FROM expenses
         WHERE id = $1
         RETURNING id, title, amount, to_char(expense_date, 'YYYY-MM-DD') AS expense_date,
                   notes, created_by, created_at`,
        [expenseId]
      );
      if (rows.length === 0) {
        throw new HttpError(404, 'Expense not found');
      }
      const expense = formatExpense(rows[0]);

      await writeAuditLog(client, {
        userId: req.user.id,
        action: 'expense.delete',
        entity: 'expenses',
        entityId: expenseId,
        details: expense,
      });

      return expense;
    });

    return res.json({ ok: true, id: expenseId, deleted });
  } catch (err) {
    return handleRouteError(res, err, 'DELETE /expenses/:id');
  }
});

export default router;
