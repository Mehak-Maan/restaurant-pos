import { Router } from 'express';

const router = Router();

// TODO (Mehak): implement. Paths and roles are in the plan doc (API table).

router.get('/settings', (req, res) => res.status(501).json({ error: 'Not implemented yet' }));
router.put('/settings', (req, res) => res.status(501).json({ error: 'Not implemented yet' }));

export default router;
