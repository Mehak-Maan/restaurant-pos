import { Router } from 'express';

const router = Router();

// TODO (Mehak): implement. Paths and roles are in the plan doc (API table).

router.get('/reports/sales', (req, res) => res.status(501).json({ error: 'Not implemented yet' }));
router.get('/reports/top-items', (req, res) => res.status(501).json({ error: 'Not implemented yet' }));
router.get('/reports/purchases', (req, res) => res.status(501).json({ error: 'Not implemented yet' }));
router.get('/reports/profit', (req, res) => res.status(501).json({ error: 'Not implemented yet' }));
router.get('/reports/export', (req, res) => res.status(501).json({ error: 'Not implemented yet' }));

export default router;
