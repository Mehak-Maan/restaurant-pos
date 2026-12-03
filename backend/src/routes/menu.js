import { Router } from 'express';
import { query } from '../db.js';
import { requireAuth } from '../middleware/auth.js';
import { toNumber } from '../utils/helpers.js';

const router = Router();

router.get('/menu', requireAuth, async (req, res) => {
  try {
    const [categoriesRes, itemsRes, variantsRes, dealsRes, dealItemsRes] = await Promise.all([
      query('SELECT id, name FROM categories ORDER BY sort_order, id'),
      query(
        `SELECT id, category_id, name_en, name_ur, name_print, is_available
         FROM menu_items
         ORDER BY sort_order, id`
      ),
      query(
        `SELECT id, menu_item_id, variant_name, price, is_available
         FROM menu_item_variants
         ORDER BY id`
      ),
      query(
        `SELECT id, name, name_ur, price, is_available
         FROM deals
         ORDER BY sort_order, id`
      ),
      query(
        `SELECT deal_id, item_text
         FROM deal_items
         ORDER BY sort_order, id`
      ),
    ]);

    const variantsByItem = new Map();
    for (const v of variantsRes.rows) {
      if (!variantsByItem.has(v.menu_item_id)) {
        variantsByItem.set(v.menu_item_id, []);
      }
      variantsByItem.get(v.menu_item_id).push({
        id: v.id,
        variant_name: v.variant_name,
        price: toNumber(v.price),
        is_available: v.is_available,
      });
    }

    const itemsByCategory = new Map();
    for (const item of itemsRes.rows) {
      if (!itemsByCategory.has(item.category_id)) {
        itemsByCategory.set(item.category_id, []);
      }
      itemsByCategory.get(item.category_id).push({
        id: item.id,
        category_id: item.category_id,
        name_en: item.name_en,
        name_ur: item.name_ur,
        name_print: item.name_print,
        is_available: item.is_available,
        variants: variantsByItem.get(item.id) || [],
      });
    }

    const categories = categoriesRes.rows.map((cat) => ({
      id: cat.id,
      name: cat.name,
      items: itemsByCategory.get(cat.id) || [],
    }));

    const dealItemsByDeal = new Map();
    for (const di of dealItemsRes.rows) {
      if (!dealItemsByDeal.has(di.deal_id)) {
        dealItemsByDeal.set(di.deal_id, []);
      }
      dealItemsByDeal.get(di.deal_id).push(di.item_text);
    }

    const deals = dealsRes.rows.map((deal) => ({
      id: deal.id,
      name: deal.name,
      name_ur: deal.name_ur,
      price: toNumber(deal.price),
      is_available: deal.is_available,
      items: dealItemsByDeal.get(deal.id) || [],
    }));

    return res.json({ categories, deals });
  } catch (err) {
    console.error('GET /menu failed:', err);
    return res.status(500).json({ error: 'Internal server error' });
  }
});

router.post('/categories', (req, res) => res.status(501).json({ error: 'Not implemented yet' }));
router.put('/categories/:id', (req, res) => res.status(501).json({ error: 'Not implemented yet' }));
router.post('/menu-items', (req, res) => res.status(501).json({ error: 'Not implemented yet' }));
router.put('/menu-items/:id', (req, res) => res.status(501).json({ error: 'Not implemented yet' }));
router.patch('/menu-items/:id/availability', (req, res) => res.status(501).json({ error: 'Not implemented yet' }));
router.post('/menu-items/:id/variants', (req, res) => res.status(501).json({ error: 'Not implemented yet' }));
router.put('/variants/:id', (req, res) => res.status(501).json({ error: 'Not implemented yet' }));
router.get('/deals', (req, res) => res.status(501).json({ error: 'Not implemented yet' }));
router.post('/deals', (req, res) => res.status(501).json({ error: 'Not implemented yet' }));
router.put('/deals/:id', (req, res) => res.status(501).json({ error: 'Not implemented yet' }));

export default router;
