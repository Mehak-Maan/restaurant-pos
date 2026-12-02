import { Router } from 'express';

const router = Router();

// TODO (Mehak): implement. Paths and roles are in the plan doc (API table).

router.get('/print-jobs', (req, res) => res.status(501).json({ error: 'Not implemented yet' }));
router.post('/print-jobs/:id/retry', (req, res) => res.status(501).json({ error: 'Not implemented yet' }));
router.post('/printers/test', (req, res) => res.status(501).json({ error: 'Not implemented yet' }));

export default router;
