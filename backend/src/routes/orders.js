import { Router } from 'express';
import { withTransaction } from '../db.js';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { getSettings, HttpError, roundMoney, toNumber } from '../utils/helpers.js';

const router = Router();

const VALID_ORDER_TYPES = ['dine_in', 'takeaway', 'delivery'];
const VALID_PAYMENT_METHODS = ['cash', 'card', 'online'];

function validateOrderRequest(body) {
  if (!body || typeof body !== 'object') {
    return { error: 'Request body must be a JSON object' };
  }

  const {
    order_type,
    table_no = null,
    customer_name = null,
    customer_phone = null,
    delivery_address = null,
    discount = 0,
    notes = null,
    payment_method = null,
    items,
  } = body;

  if (!VALID_ORDER_TYPES.includes(order_type)) {
    return { error: 'order_type must be one of: dine_in, takeaway, delivery' };
  }

  if (order_type === 'delivery') {
    if (typeof customer_phone !== 'string' || !customer_phone.trim()) {
      return { error: 'Delivery orders require customer_phone' };
    }
    if (typeof delivery_address !== 'string' || !delivery_address.trim()) {
      return { error: 'Delivery orders require delivery_address' };
    }
  }

  const normalizedPaymentMethod =
    payment_method === undefined || payment_method === '' ? null : payment_method;
  if (normalizedPaymentMethod !== null && !VALID_PAYMENT_METHODS.includes(normalizedPaymentMethod)) {
    return { error: 'payment_method must be one of: cash, card, online, or null' };
  }

  if (typeof discount === 'boolean') {
    return { error: 'discount must be a non-negative number' };
  }
  const rawDiscount = discount === undefined || discount === null || discount === '' ? 0 : Number(discount);
  if (!Number.isFinite(rawDiscount) || rawDiscount < 0) {
    return { error: 'discount must be a non-negative number' };
  }

  if (!Array.isArray(items) || items.length === 0) {
    return { error: 'items must be a non-empty array' };
  }

  const normalizedItems = [];
  for (let i = 0; i < items.length; i += 1) {
    const item = items[i];
    if (!item || typeof item !== 'object') {
      return { error: `items[${i}] must be an object` };
    }

    const hasVariant = item.variant_id !== undefined && item.variant_id !== null;
    const hasDeal = item.deal_id !== undefined && item.deal_id !== null;
    if (hasVariant === hasDeal) {
      return { error: `items[${i}] must have exactly one of variant_id or deal_id` };
    }

    if (hasVariant && (!Number.isInteger(item.variant_id) || item.variant_id <= 0)) {
      return { error: `items[${i}].variant_id must be a positive integer` };
    }
    if (hasDeal && (!Number.isInteger(item.deal_id) || item.deal_id <= 0)) {
      return { error: `items[${i}].deal_id must be a positive integer` };
    }
    if (!Number.isInteger(item.qty) || item.qty <= 0) {
      return { error: `items[${i}].qty must be a positive integer` };
    }

    normalizedItems.push({
      variant_id: hasVariant ? item.variant_id : null,
      deal_id: hasDeal ? item.deal_id : null,
      qty: item.qty,
      notes: typeof item.notes === 'string' && item.notes.trim() ? item.notes.trim() : null,
    });
  }

  return {
    data: {
      order_type,
      table_no: typeof table_no === 'string' && table_no.trim() ? table_no.trim() : null,
      customer_name: typeof customer_name === 'string' && customer_name.trim() ? customer_name.trim() : null,
      customer_phone: typeof customer_phone === 'string' && customer_phone.trim() ? customer_phone.trim() : null,
      delivery_address: typeof delivery_address === 'string' && delivery_address.trim() ? delivery_address.trim() : null,
      discount: roundMoney(rawDiscount),
      notes: typeof notes === 'string' && notes.trim() ? notes.trim() : null,
      payment_method: normalizedPaymentMethod,
      items: normalizedItems,
    },
  };
}

router.post('/orders', requireAuth, requireRole('admin', 'cashier'), async (req, res) => {
  const { error, data } = validateOrderRequest(req.body);
  if (error) {
    return res.status(400).json({ error });
  }

  try {
    const createdOrder = await withTransaction(async (client) => {
      // Resolve every item from DB so prices and availability are never trusted from the client
      const resolvedItems = [];

      for (const item of data.items) {
        if (item.variant_id !== null) {
          const { rows } = await client.query(
            `SELECT v.id, v.variant_name, v.price, v.is_available AS variant_available,
                    mi.name_en, mi.is_available AS item_available
             FROM menu_item_variants v
             JOIN menu_items mi ON mi.id = v.menu_item_id
             WHERE v.id = $1`,
            [item.variant_id]
          );

          const variant = rows[0];
          if (!variant) {
            throw new HttpError(400, `Variant ${item.variant_id} not found`);
          }
          if (!variant.item_available || !variant.variant_available) {
            throw new HttpError(400, `${variant.name_en} (${variant.variant_name}) is unavailable`);
          }
          if (variant.price === null) {
            throw new HttpError(400, `${variant.name_en} (${variant.variant_name}) has no price set`);
          }

          resolvedItems.push({
            variant_id: variant.id,
            deal_id: null,
            item_name: variant.name_en,
            variant_name: variant.variant_name,
            qty: item.qty,
            unit_price: toNumber(variant.price),
            notes: item.notes,
          });
        } else {
          const { rows } = await client.query(
            `SELECT id, name, price, is_available
             FROM deals
             WHERE id = $1`,
            [item.deal_id]
          );

          const deal = rows[0];
          if (!deal) {
            throw new HttpError(400, `Deal ${item.deal_id} not found`);
          }
          if (!deal.is_available) {
            throw new HttpError(400, `${deal.name} is unavailable`);
          }
          if (deal.price === null) {
            throw new HttpError(400, `${deal.name} has no price set`);
          }

          resolvedItems.push({
            variant_id: null,
            deal_id: deal.id,
            item_name: deal.name,
            variant_name: null,
            qty: item.qty,
            unit_price: toNumber(deal.price),
            notes: item.notes,
          });
        }
      }

      const subtotal = roundMoney(
        resolvedItems.reduce((sum, item) => sum + item.qty * item.unit_price, 0)
      );

      if (data.discount > subtotal) {
        throw new HttpError(400, 'discount cannot exceed subtotal');
      }

      const settings = await getSettings(client);
      const taxPercent = toNumber(settings.tax_percent) ?? 0;
      const serviceChargePercent = toNumber(settings.service_charge_percent) ?? 0;
      const deliveryChargeRate = toNumber(settings.delivery_charge) ?? 0;

      const taxable = roundMoney(subtotal - data.discount);
      const taxAmount = roundMoney((taxable * taxPercent) / 100);
      const serviceCharge = roundMoney((taxable * serviceChargePercent) / 100);
      const deliveryCharge = data.order_type === 'delivery' ? roundMoney(deliveryChargeRate) : 0;
      const total = roundMoney(taxable + taxAmount + serviceCharge + deliveryCharge);

      const { rows: counterRows } = await client.query(
        'SELECT next_order_no(CURRENT_DATE) AS order_no'
      );
      const orderNo = counterRows[0].order_no;
      const paymentStatus = data.payment_method ? 'paid' : 'unpaid';

      const { rows: orderRows } = await client.query(
        `INSERT INTO orders (
           order_date, order_no, order_type, table_no, customer_name, customer_phone,
           delivery_address, subtotal, discount, tax_percent, tax_amount, service_charge,
           delivery_charge, total, payment_method, payment_status, notes, created_by
         )
         VALUES (
           CURRENT_DATE, $1, $2, $3, $4, $5,
           $6, $7, $8, $9, $10, $11,
           $12, $13, $14, $15, $16, $17
         )
         RETURNING id, to_char(order_date, 'YYYY-MM-DD') AS order_date, order_no, order_type,
                   table_no, customer_name, customer_phone, delivery_address, status,
                   subtotal, discount, tax_percent, tax_amount, service_charge,
                   delivery_charge, total, payment_method, payment_status, notes, created_at`,
        [
          orderNo,
          data.order_type,
          data.table_no,
          data.customer_name,
          data.customer_phone,
          data.delivery_address,
          subtotal,
          data.discount,
          taxPercent,
          taxAmount,
          serviceCharge,
          deliveryCharge,
          total,
          data.payment_method,
          paymentStatus,
          data.notes,
          req.user.id,
        ]
      );

      const order = orderRows[0];
      const savedItems = [];

      for (const item of resolvedItems) {
        const { rows: itemRows } = await client.query(
          `INSERT INTO order_items (
             order_id, variant_id, deal_id, item_name, variant_name, qty, unit_price, notes
           )
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
           RETURNING variant_id, deal_id, item_name, variant_name, qty, unit_price, line_total, notes`,
          [
            order.id,
            item.variant_id,
            item.deal_id,
            item.item_name,
            item.variant_name,
            item.qty,
            item.unit_price,
            item.notes,
          ]
        );
        const saved = itemRows[0];
        savedItems.push({
          variant_id: saved.variant_id,
          deal_id: saved.deal_id,
          item_name: saved.item_name,
          variant_name: saved.variant_name,
          qty: saved.qty,
          unit_price: toNumber(saved.unit_price),
          line_total: toNumber(saved.line_total),
          notes: saved.notes,
        });
      }

      // Enqueue both slips in the same transaction so orders never exist without print jobs
      await client.query(
        `INSERT INTO print_jobs (order_id, printer, status)
         VALUES ($1, 'cashier', 'pending'), ($1, 'kitchen', 'pending')`,
        [order.id]
      );

      return {
        id: order.id,
        order_date: order.order_date,
        order_no: order.order_no,
        order_type: order.order_type,
        table_no: order.table_no,
        customer_name: order.customer_name,
        customer_phone: order.customer_phone,
        delivery_address: order.delivery_address,
        status: order.status,
        subtotal: toNumber(order.subtotal),
        discount: toNumber(order.discount),
        tax_percent: toNumber(order.tax_percent),
        tax_amount: toNumber(order.tax_amount),
        service_charge: toNumber(order.service_charge),
        delivery_charge: toNumber(order.delivery_charge),
        total: toNumber(order.total),
        payment_method: order.payment_method,
        payment_status: order.payment_status,
        notes: order.notes,
        created_at: order.created_at,
        items: savedItems,
      };
    });

    return res.status(201).json(createdOrder);
  } catch (err) {
    if (err instanceof HttpError) {
      return res.status(err.status).json({ error: err.message });
    }
    console.error('POST /orders failed:', err);
    return res.status(500).json({ error: 'Internal server error' });
  }
});

router.get('/orders', (req, res) => res.status(501).json({ error: 'Not implemented yet' }));
router.get('/orders/:id', (req, res) => res.status(501).json({ error: 'Not implemented yet' }));
router.patch('/orders/:id/status', (req, res) => res.status(501).json({ error: 'Not implemented yet' }));
router.patch('/orders/:id/payment', (req, res) => res.status(501).json({ error: 'Not implemented yet' }));

router.post('/orders/:id/reprint', requireAuth, requireRole('admin', 'cashier'), async (req, res) => {
  const orderId = Number(req.params.id);
  if (!Number.isInteger(orderId) || orderId <= 0) {
    return res.status(400).json({ error: 'Invalid order id' });
  }

  const { printer } = req.body || {};
  const hasPrinter = printer !== undefined && printer !== null && printer !== '';
  if (hasPrinter && !['cashier', 'kitchen'].includes(printer)) {
    return res.status(400).json({ error: 'printer must be cashier or kitchen' });
  }

  const printers = hasPrinter ? [printer] : ['cashier', 'kitchen'];

  try {
    const result = await withTransaction(async (client) => {
      const { rows: orderRows } = await client.query(
        'SELECT id, order_no FROM orders WHERE id = $1',
        [orderId]
      );
      if (orderRows.length === 0) {
        throw new HttpError(404, 'Order not found');
      }

      const { rows: jobs } = await client.query(
        `INSERT INTO print_jobs (order_id, printer, is_reprint, status)
         SELECT $1, p, TRUE, 'pending'
         FROM unnest($2::text[]) AS p
         RETURNING *`,
        [orderId, printers]
      );

      await client.query(
        `INSERT INTO audit_log (user_id, action, entity, entity_id, details)
         VALUES ($1, 'order.reprint', 'orders', $2, $3::jsonb)`,
        [
          req.user.id,
          orderId,
          JSON.stringify({ printers, order_no: orderRows[0].order_no }),
        ]
      );

      return { ok: true, order_id: orderId, jobs };
    });

    return res.status(201).json(result);
  } catch (err) {
    if (err instanceof HttpError) {
      return res.status(err.status).json({ error: err.message });
    }
    console.error('POST /orders/:id/reprint failed:', err);
    return res.status(500).json({ error: 'Internal server error' });
  }
});

export default router;
