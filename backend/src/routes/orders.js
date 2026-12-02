import { Router } from 'express';

const router = Router();

// TODO (Mehak): implement. Paths and roles are in the plan doc (API table).

router.post('/orders', (req, res) => res.status(501).json({ error: 'Not implemented yet' }));
router.get('/orders', (req, res) => res.status(501).json({ error: 'Not implemented yet' }));
router.get('/orders/:id', (req, res) => res.status(501).json({ error: 'Not implemented yet' }));
router.patch('/orders/:id/status', (req, res) => res.status(501).json({ error: 'Not implemented yet' }));
router.patch('/orders/:id/payment', (req, res) => res.status(501).json({ error: 'Not implemented yet' }));
router.post('/orders/:id/reprint', (req, res) => res.status(501).json({ error: 'Not implemented yet' }));

export default router;
