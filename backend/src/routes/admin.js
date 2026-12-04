import { Router } from 'express';
import { query } from '../db.js';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { createBackup, listBackups } from '../backup.js';
import { handleRouteError, writeAuditLog } from '../utils/helpers.js';

const router = Router();

router.post('/admin/backup', requireAuth, requireRole('admin'), async (req, res) => {
  try {
    const backup = await createBackup();
    await writeAuditLog(
      { query },
      {
        userId: req.user.id,
        action: 'admin.backup',
        entity: 'backup',
        details: backup,
      }
    );
    return res.status(201).json({ ok: true, ...backup });
  } catch (err) {
    return handleRouteError(res, err, 'POST /admin/backup');
  }
});

router.get('/admin/backups', requireAuth, requireRole('admin'), async (req, res) => {
  try {
    const backups = await listBackups();
    return res.json(backups);
  } catch (err) {
    return handleRouteError(res, err, 'GET /admin/backups');
  }
});

export default router;
