import { Router } from 'express';

const router = Router();

// TODO (Mehak): implement. Paths and roles are in the plan doc (API table).

router.get('/users', (req, res) => res.status(501).json({ error: 'Not implemented yet' }));
router.post('/users', (req, res) => res.status(501).json({ error: 'Not implemented yet' }));
router.put('/users/:id', (req, res) => res.status(501).json({ error: 'Not implemented yet' }));

export default router;
