import dotenv from 'dotenv';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import pg from 'pg';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const backendDir = path.resolve(__dirname, '..');
const migrationsDir = path.resolve(backendDir, '../docs/migrations');

dotenv.config({ path: path.join(backendDir, '.env') });

const args = new Set(process.argv.slice(2));
const statusOnly = args.has('--status');

function sanitizeMessage(err) {
  const raw = String(err?.message || err || 'Unknown error');
  return raw.replace(/postgres(?:ql)?:\/\/[^\s'"]+/gi, '[REDACTED_DATABASE_URL]');
}

async function hasTable(client, tableName) {
  const { rows } = await client.query(
    `SELECT 1 FROM information_schema.tables
     WHERE table_schema = 'public' AND table_name = $1 LIMIT 1`,
    [tableName]
  );
  return rows.length > 0;
}

async function hasColumn(client, tableName, columnName) {
  const { rows } = await client.query(
    `SELECT 1 FROM information_schema.columns
     WHERE table_schema = 'public' AND table_name = $1 AND column_name = $2 LIMIT 1`,
    [tableName, columnName]
  );
  return rows.length > 0;
}

async function hasCheckConstraint(client, tableName, constraintName) {
  const { rows } = await client.query(
    `SELECT 1 FROM pg_constraint
     WHERE conrelid = ($1)::regclass AND contype = 'c' AND conname = $2 LIMIT 1`,
    [`public.${tableName}`, constraintName]
  );
  return rows.length > 0;
}

async function checkConstraintMatches(client, tableName, constraintName, pattern) {
  const { rows } = await client.query(
    `SELECT 1 FROM pg_constraint
     WHERE conrelid = ($1)::regclass AND contype = 'c' AND conname = $2
       AND pg_get_constraintdef(oid) LIKE $3
     LIMIT 1`,
    [`public.${tableName}`, constraintName, pattern]
  );
  return rows.length > 0;
}

/**
 * Maps current unique migration filenames (001..012) to any legacy filenames
 * that may already have been applied manually, plus schema introspection
 * so older DBs without schema_migrations do not re-run already-applied DDL.
 */
const LEGACY_MIGRATION_RULES = {
  '001_print_jobs_last_attempt.sql': {
    oldNames: ['001_print_jobs_last_attempt.sql'],
    detect: (client) => hasColumn(client, 'print_jobs', 'last_attempt_at'),
  },
  '002_menu_items_archived.sql': {
    oldNames: ['002_menu_items_archived.sql'],
    detect: (client) => hasColumn(client, 'menu_items', 'is_archived'),
  },
  '003_users_token_version.sql': {
    oldNames: ['003_users_token_version.sql'],
    detect: (client) => hasColumn(client, 'users', 'token_version'),
  },
  '004_orders_amount_received.sql': {
    oldNames: ['004_orders_amount_received.sql'],
    detect: (client) => hasColumn(client, 'orders', 'amount_received'),
  },
  '005_order_serial_no.sql': {
    oldNames: ['005_order_serial_no.sql'],
    detect: (client) => hasColumn(client, 'orders', 'serial_no'),
  },
  '006_print_jobs_cancelled.sql': {
    oldNames: ['005_print_jobs_cancelled.sql'],
    detect: async (client) =>
      (await hasColumn(client, 'print_jobs', 'job_type')) &&
      (await checkConstraintMatches(client, 'print_jobs', 'print_jobs_status_check', '%cancelled%')),
  },
  '007_remove_online_payment.sql': {
    oldNames: ['006_remove_online_payment.sql'],
    detect: async (client) =>
      (await hasCheckConstraint(client, 'orders', 'orders_payment_method_check')) &&
      !(await checkConstraintMatches(client, 'orders', 'orders_payment_method_check', '%online%')),
  },
  '008_job_type_cancel_reason.sql': {
    oldNames: ['007_print_job_type_and_cancel_reason.sql'],
    detect: async (client) =>
      (await hasColumn(client, 'print_jobs', 'job_type')) &&
      (await hasColumn(client, 'orders', 'cancellation_reason')),
  },
  '009_payment_status_refunded.sql': {
    oldNames: ['008_payment_status_refunded.sql'],
    detect: (client) =>
      checkConstraintMatches(client, 'orders', 'orders_payment_status_check', '%refunded%'),
  },
  '010_shifts.sql': {
    oldNames: ['009_shifts.sql'],
    detect: (client) => hasTable(client, 'shifts'),
  },
  '011_shift_id_on_orders.sql': {
    oldNames: ['010_shift_id_on_orders.sql'],
    detect: (client) => hasColumn(client, 'orders', 'shift_id'),
  },
  '012_orders_cancelled_at.sql': {
    oldNames: [],
    detect: async (client) =>
      (await hasColumn(client, 'orders', 'cancelled_at')) &&
      (await hasColumn(client, 'orders', 'cancelled_shift_id')),
  },
};

async function listMigrationFiles() {
  const entries = await fs.readdir(migrationsDir, { withFileTypes: true });
  return entries
    .filter((entry) => entry.isFile() && entry.name.endsWith('.sql'))
    .map((entry) => entry.name)
    .sort((a, b) => a.localeCompare(b, 'en'));
}

async function getRecordedMigrations(client) {
  const exists = await hasTable(client, 'schema_migrations');
  if (!exists) return { tableExists: false, map: new Map() };

  const hasSource = await hasColumn(client, 'schema_migrations', 'source');
  const { rows } = await client.query(
    hasSource
      ? 'SELECT filename, applied_at, source FROM schema_migrations ORDER BY filename'
      : "SELECT filename, applied_at, 'migrated' AS source FROM schema_migrations ORDER BY filename"
  );
  const map = new Map();
  for (const row of rows) {
    map.set(row.filename, row);
  }
  return { tableExists: true, map };
}

async function ensureMigrationsTable(client) {
  await client.query(`
    CREATE TABLE IF NOT EXISTS schema_migrations (
      filename   TEXT PRIMARY KEY,
      applied_at TIMESTAMPTZ NOT NULL DEFAULT now(),
      source     TEXT NOT NULL DEFAULT 'migrated'
    )
  `);
  await client.query(
    `ALTER TABLE schema_migrations ADD COLUMN IF NOT EXISTS source TEXT NOT NULL DEFAULT 'migrated'`
  );
}

async function classifyMigration(client, filename, recordedMap) {
  const direct = recordedMap.get(filename);
  if (direct) {
    return { state: 'applied', row: direct };
  }
  const rule = LEGACY_MIGRATION_RULES[filename];
  if (rule) {
    for (const oldName of rule.oldNames) {
      const legacyRow = recordedMap.get(oldName);
      if (legacyRow) {
        return { state: 'legacy_recorded', oldName, row: legacyRow };
      }
    }
    const alreadyInSchema = await rule.detect(client);
    if (alreadyInSchema) {
      return { state: 'baseline_detected' };
    }
  }
  return { state: 'pending' };
}

async function run() {
  const databaseUrl = process.env.DATABASE_URL;
  if (!databaseUrl) {
    console.error('Migration aborted: DATABASE_URL is not set in backend/.env or environment.');
    process.exit(1);
  }

  const files = await listMigrationFiles();
  if (files.length === 0) {
    console.log('No migration files found.');
    return;
  }

  const pool = new pg.Pool({
    connectionString: databaseUrl,
    options: '-c timezone=Asia/Karachi',
  });

  const client = await pool.connect();
  try {
    const ordersExists = await hasTable(client, 'orders');
    if (!ordersExists) {
      console.error('Migration aborted: base tables not found. Load docs/schema.sql first.');
      process.exitCode = 1;
      return;
    }

    const { tableExists, map: recordedMap } = await getRecordedMigrations(client);

    if (statusOnly) {
      console.log(
        `Migration status (${files.length} files, schema_migrations: ${tableExists ? 'present' : 'not created yet'}):`
      );
      let appliedCount = 0;
      let pendingCount = 0;
      for (const file of files) {
        const info = await classifyMigration(client, file, recordedMap);
        if (info.state === 'applied') {
          appliedCount += 1;
          console.log(`  [APPLIED]  ${file} (${info.row.source || 'migrated'})`);
        } else if (info.state === 'legacy_recorded') {
          appliedCount += 1;
          console.log(`  [APPLIED]  ${file} (mapped from ${info.oldName})`);
        } else if (info.state === 'baseline_detected') {
          pendingCount += 1;
          console.log(`  [BASELINE] ${file} (already in schema; will mark applied on migrate)`);
        } else {
          pendingCount += 1;
          console.log(`  [PENDING]  ${file}`);
        }
      }
      console.log(`Summary: ${appliedCount} recorded, ${pendingCount} pending/unrecorded.`);
      return;
    }

    await ensureMigrationsTable(client);
    const { map: refreshedMap } = await getRecordedMigrations(client);

    let appliedNow = 0;
    let baselinedNow = 0;
    let skippedCount = 0;

    for (const file of files) {
      const info = await classifyMigration(client, file, refreshedMap);
      if (info.state === 'applied') {
        skippedCount += 1;
        continue;
      }

      if (info.state === 'legacy_recorded' || info.state === 'baseline_detected') {
        const source = info.state === 'legacy_recorded' ? 'legacy-mapped' : 'baseline';
        await client.query('BEGIN');
        try {
          await client.query(
            `INSERT INTO schema_migrations (filename, source)
             VALUES ($1, $2)
             ON CONFLICT (filename) DO NOTHING`,
            [file, source]
          );
          await client.query('COMMIT');
        } catch (err) {
          await client.query('ROLLBACK');
          console.error(`Migration failed while recording ${file}: ${sanitizeMessage(err)}`);
          process.exitCode = 1;
          return;
        }
        baselinedNow += 1;
        const note = info.state === 'legacy_recorded' ? `mapped from ${info.oldName}` : 'already in schema';
        console.log(`  [BASELINE] ${file} (${note})`);
        continue;
      }

      const fullPath = path.join(migrationsDir, file);
      const sql = await fs.readFile(fullPath, 'utf8');

      await client.query('BEGIN');
      try {
        await client.query(sql);
        await client.query(
          `INSERT INTO schema_migrations (filename, source) VALUES ($1, 'migrated')`,
          [file]
        );
        await client.query('COMMIT');
        appliedNow += 1;
        console.log(`  [APPLIED]  ${file}`);
      } catch (err) {
        await client.query('ROLLBACK');
        console.error(`Migration failed in ${file}: ${sanitizeMessage(err)}`);
        process.exitCode = 1;
        return;
      }
    }

    console.log(
      `Migrations complete: ${appliedNow} applied, ${baselinedNow} baselined, ${skippedCount} already recorded.`
    );
  } finally {
    client.release();
    await pool.end();
  }
}

run().catch((err) => {
  console.error(`Migration error: ${sanitizeMessage(err)}`);
  process.exit(1);
});
