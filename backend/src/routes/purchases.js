import { Router } from 'express';

const router = Router();

// TODO (Mehak): implement. Paths and roles are in the plan doc (API table).

router.get('/suppliers', (req, res) => res.status(501).json({ error: 'Not implemented yet' }));
router.post('/suppliers', (req, res) => res.status(501).json({ error: 'Not implemented yet' }));
router.put('/suppliers/:id', (req, res) => res.status(501).json({ error: 'Not implemented yet' }));
router.get('/purchase-item-names', (req, res) => res.status(501).json({ error: 'Not implemented yet' })); // distinct names for autocomplete
router.get('/purchases', (req, res) => res.status(501).json({ error: 'Not implemented yet' }));
router.post('/purchases', (req, res) => res.status(501).json({ error: 'Not implemented yet' }));
router.get('/purchases/:id', (req, res) => res.status(501).json({ error: 'Not implemented yet' }));
router.get('/expenses', (req, res) => res.status(501).json({ error: 'Not implemented yet' }));
router.post('/expenses', (req, res) => res.status(501).json({ error: 'Not implemented yet' }));

export default router;
