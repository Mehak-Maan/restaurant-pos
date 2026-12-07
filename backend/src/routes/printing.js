import { Router } from 'express';
import { query } from '../db.js';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { printSlip, resolvePrintMode } from '../printing/printers.js';
import { SLIP_WIDTH, centerWrapped, divider, wrapText } from '../printing/templates/format.js';
import { wakePrintWorker } from '../printing/worker.js';
import { getSettings } from '../utils/helpers.js';

const router = Router();

const VALID_JOB_STATUSES = ['pending', 'printing', 'printed', 'failed', 'cancelled'];
const VALID_PRINTERS = ['cashier', 'kitchen'];

router.get('/print-jobs', requireAuth, requireRole('admin', 'cashier'), async (req, res) => {
  try {
    const status = req.query.status ?? null;
    if (status !== null && !VALID_JOB_STATUSES.includes(status)) {
      return res.status(400).json({
        error: `status must be one of: ${VALID_JOB_STATUSES.join(', ')}`,
      });
    }

    const { rows } = await query(
      `SELECT pj.id, pj.order_id, o.order_no, to_char(o.order_date, 'YYYY-MM-DD') AS order_date,
              pj.printer, pj.is_reprint, pj.status, pj.retries, pj.last_error,
              pj.created_at, pj.printed_at
       FROM print_jobs pj
       JOIN orders o ON o.id = pj.order_id
       WHERE ($1::text IS NULL OR pj.status = $1)
       ORDER BY pj.id DESC
       LIMIT 100`,
      [status]
    );

    return res.json(rows);
  } catch (err) {
    console.error('GET /print-jobs failed:', err);
    return res.status(500).json({ error: 'Internal server error' });
  }
});

router.post('/print-jobs/:id/retry', requireAuth, requireRole('admin', 'cashier'), async (req, res) => {
  const jobId = Number(req.params.id);
  if (!Number.isInteger(jobId) || jobId <= 0) {
    return res.status(400).json({ error: 'Invalid print job id' });
  }

  try {
    const { rows } = await query(
      `UPDATE print_jobs
       SET status = 'pending', retries = 0, last_error = NULL, last_attempt_at = NULL
       WHERE id = $1 AND status = 'failed'
       RETURNING *`,
      [jobId]
    );

    if (rows.length === 0) {
      const { rows: existing } = await query(
        'SELECT status FROM print_jobs WHERE id = $1',
        [jobId]
      );
      if (existing.length === 0) {
        return res.status(404).json({ error: 'Print job not found' });
      }
      return res.status(400).json({
        error: `Only failed print jobs can be retried (current status: ${existing[0].status})`,
      });
    }

    wakePrintWorker();
    return res.json(rows[0]);
  } catch (err) {
    console.error('POST /print-jobs/:id/retry failed:', err);
    return res.status(500).json({ error: 'Internal server error' });
  }
});

router.post('/printers/test', requireAuth, requireRole('admin'), async (req, res) => {
  const { printer } = req.body || {};
  if (!VALID_PRINTERS.includes(printer)) {
    return res.status(400).json({ error: 'printer must be cashier or kitchen' });
  }

  const mode = resolvePrintMode(printer);
  const nowKarachi = new Date().toLocaleString('en-GB', { timeZone: 'Asia/Karachi' });

  try {
    const settings = await getSettings().catch(() => ({}));
    const ruler = '1234567890'.repeat(Math.ceil(SLIP_WIDTH / 10)).slice(0, SLIP_WIDTH);
    const lines = [
      ...centerWrapped(settings.restaurant_name || 'Khan Dera POS'),
      divider('='),
      ...wrapText(`PRINTER TEST : ${printer.toUpperCase()}`),
      ...wrapText(`PRINT MODE   : ${mode}`),
      ...wrapText(`TIME         : ${nowKarachi}`),
      divider('-'),
      ruler,
      ...wrapText('If you can read this slip clearly, the printer and cutter are configured properly.'),
      divider('='),
    ];

    const result = await printSlip(printer, lines, settings);
    return res.json({
      ok: true,
      printer,
      mode,
      result,
      message: `Test slip printed on ${printer} printer`,
    });
  } catch (err) {
    return res.status(500).json({
      ok: false,
      printer,
      mode,
      error: err.message,
      message: `Failed to print test slip on ${printer} printer: ${err.message}`,
    });
  }
});

export default router;
