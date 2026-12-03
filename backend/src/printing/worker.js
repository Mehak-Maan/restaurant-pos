import { query } from '../db.js';
import { getSettings } from '../utils/helpers.js';
import { getOrderForPrint } from './loadOrder.js';
import { printSlip } from './printers.js';
import { buildReceipt } from './templates/receipt.js';
import { buildKitchenTicket } from './templates/kitchenTicket.js';

const POLL_INTERVAL_MS = 2000;
const MAX_AUTO_RETRIES = 3;
const RETRY_DELAY_BASE_MS = 10000;

function formatError(err) {
  return err?.message || err?.code || String(err);
}

async function resetStuckJobs() {
  const { rowCount } = await query(
    `UPDATE print_jobs
     SET status = 'pending'
     WHERE status = 'printing'`
  );
  if (rowCount > 0) {
    console.log(`[print-worker] Reset ${rowCount} stuck 'printing' job(s) to 'pending'`);
  }
}

async function claimPendingJobs() {
  const { rows } = await query(
    `UPDATE print_jobs
     SET status = 'printing'
     WHERE id IN (
       SELECT id FROM print_jobs
       WHERE status = 'pending'
       ORDER BY id
       LIMIT 5
       FOR UPDATE SKIP LOCKED
     )
     RETURNING *`
  );
  return rows;
}

function scheduleAutoRetry(jobId, retries) {
  const delayMs = RETRY_DELAY_BASE_MS * retries;
  console.log(`[print-worker] Scheduling auto-retry for job #${jobId} in ${delayMs / 1000}s`);

  const timer = setTimeout(async () => {
    try {
      await query(
        `UPDATE print_jobs
         SET status = 'pending'
         WHERE id = $1 AND status = 'failed' AND retries < $2`,
        [jobId, MAX_AUTO_RETRIES]
      );
    } catch (err) {
      console.error(`[print-worker] Failed to requeue job #${jobId}:`, formatError(err));
    }
  }, delayMs);

  // Do not keep process alive solely for retry timers on shutdown
  timer.unref?.();
}

async function processJob(job) {
  try {
    const [order, settings] = await Promise.all([
      getOrderForPrint(job.order_id),
      getSettings(),
    ]);

    if (!order) {
      throw new Error(`Order #${job.order_id} not found`);
    }

    let lines;
    if (job.printer === 'cashier') {
      lines = buildReceipt(order, settings);
    } else if (job.printer === 'kitchen') {
      lines = buildKitchenTicket(order);
    } else {
      throw new Error(`Unknown printer: ${job.printer}`);
    }

    if (job.is_reprint) {
      lines = ['*** REPRINT ***', ...lines];
    }

    const result = await printSlip(job.printer, lines);

    await query(
      `UPDATE print_jobs
       SET status = 'printed', printed_at = now(), last_error = NULL
       WHERE id = $1`,
      [job.id]
    );

    console.log(
      `[print-worker] Printed job #${job.id} (order #${order.order_no}, ${job.printer}) -> ${result}`
    );
  } catch (err) {
    const errorMessage = formatError(err);
    try {
      const { rows } = await query(
        `UPDATE print_jobs
         SET status = 'failed',
             retries = retries + 1,
             last_error = $2
         WHERE id = $1
         RETURNING retries`,
        [job.id, errorMessage]
      );

      const newRetries = rows[0]?.retries ?? MAX_AUTO_RETRIES;
      console.error(
        `[print-worker] Job #${job.id} (${job.printer}) failed (attempt ${newRetries}/${MAX_AUTO_RETRIES}): ${errorMessage}`
      );

      if (newRetries < MAX_AUTO_RETRIES) {
        scheduleAutoRetry(job.id, newRetries);
      } else {
        console.error(
          `[print-worker] Job #${job.id} reached ${MAX_AUTO_RETRIES} failures; manual retry required`
        );
      }
    } catch (dbErr) {
      console.error(`[print-worker] Failed to record error for job #${job.id}:`, formatError(dbErr));
    }
  }
}

export function startPrintWorker() {
  let stopped = false;
  let polling = false;
  let timer = null;

  async function tick() {
    if (stopped || polling) return;
    polling = true;
    try {
      const jobs = await claimPendingJobs();
      for (const job of jobs) {
        await processJob(job);
      }
    } catch (err) {
      console.error('[print-worker] Poll cycle error:', formatError(err));
    } finally {
      polling = false;
      if (!stopped) {
        timer = setTimeout(tick, POLL_INTERVAL_MS);
        timer.unref?.();
      }
    }
  }

  resetStuckJobs()
    .catch((err) => {
      console.error('[print-worker] Failed to reset stuck jobs on startup:', formatError(err));
    })
    .finally(() => {
      if (!stopped) {
        console.log('[print-worker] Started (polling every 2s)');
        timer = setTimeout(tick, POLL_INTERVAL_MS);
        timer.unref?.();
      }
    });

  return () => {
    stopped = true;
    if (timer) clearTimeout(timer);
  };
}
