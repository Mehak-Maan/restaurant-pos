import { Router } from 'express';

const router = Router();

// TODO (Mehak): implement. Paths and roles are in the plan doc (API table).

router.get('/menu', (req, res) => res.status(501).json({ error: 'Not implemented yet' }));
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
