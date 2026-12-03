import { spawn } from 'node:child_process';
import fs from 'node:fs/promises';
import path from 'node:path';
import { config } from './config.js';

const MAX_BACKUPS_TO_KEEP = 30;
const SCHEDULER_CHECK_MS = 5 * 60 * 1000;

let activeBackupPromise = null;

function getKarachiDateParts(date = new Date()) {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Karachi',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).formatToParts(date);

  const map = {};
  for (const part of parts) {
    if (part.type !== 'literal') map[part.type] = part.value;
  }

  return {
    dateStr: `${map.year}-${map.month}-${map.day}`,
    hhmm: `${map.hour}${map.minute}`,
    hour: Number(map.hour),
  };
}

function parseDatabaseUrl(databaseUrl) {
  if (!databaseUrl) {
    throw new Error('DATABASE_URL is not configured');
  }
  const url = new URL(databaseUrl);
  const database = url.pathname.replace(/^\//, '');
  if (!database) {
    throw new Error('DATABASE_URL is missing database name');
  }
  return {
    host: url.hostname || '127.0.0.1',
    port: url.port || '5432',
    user: decodeURIComponent(url.username || 'postgres'),
    password: decodeURIComponent(url.password || ''),
    database,
  };
}

function runPgDump(pgDumpBin, db, outFile) {
  return new Promise((resolve, reject) => {
    const args = ['-Fc', '-h', db.host, '-p', db.port, '-U', db.user, '-f', outFile, db.database];
    const child = spawn(pgDumpBin, args, {
      env: { ...process.env, PGPASSWORD: db.password },
      windowsHide: true,
    });

    let stderr = '';
    child.stderr.on('data', (chunk) => {
      stderr += chunk.toString();
    });

    child.on('error', (err) => {
      reject(new Error(`Failed to launch pg_dump (${pgDumpBin}): ${err.message}`));
    });

    child.on('close', (code) => {
      if (code === 0) {
        resolve();
      } else {
        reject(new Error(stderr.trim() || `pg_dump exited with code ${code}`));
      }
    });
  });
}

async function pruneOldBackups(dir) {
  const backups = await listBackups(dir);
  if (backups.length <= MAX_BACKUPS_TO_KEEP) return;

  const toDelete = backups.slice(MAX_BACKUPS_TO_KEEP);
  for (const file of toDelete) {
    await fs.unlink(path.join(dir, file.name)).catch((err) => {
      console.error(`[backup] Failed to delete old backup ${file.name}:`, err.message);
    });
  }
}

export async function listBackups(dir = config.backupDir) {
  try {
    const entries = await fs.readdir(dir, { withFileTypes: true });
    const dumpFiles = entries.filter((e) => e.isFile() && e.name.endsWith('.dump'));

    const stats = await Promise.all(
      dumpFiles.map(async (entry) => {
        const fullPath = path.join(dir, entry.name);
        const st = await fs.stat(fullPath);
        return {
          name: entry.name,
          size: st.size,
          date: st.mtime.toISOString(),
        };
      })
    );

    // Sort newest first (filename embeds YYYY-MM-DD_HHmm, mtime breaks ties)
    stats.sort((a, b) => b.name.localeCompare(a.name) || b.date.localeCompare(a.date));
    return stats;
  } catch (err) {
    if (err.code === 'ENOENT') return [];
    throw err;
  }
}

export async function createBackup() {
  if (activeBackupPromise) {
    return activeBackupPromise;
  }

  activeBackupPromise = (async () => {
    const db = parseDatabaseUrl(config.databaseUrl);
    await fs.mkdir(config.backupDir, { recursive: true });

    const { dateStr, hhmm } = getKarachiDateParts();
    const filename = `restaurant_pos_${dateStr}_${hhmm}.dump`;
    const outFile = path.join(config.backupDir, filename);
    const pgDumpBin = path.join(
      config.pgBin,
      process.platform === 'win32' ? 'pg_dump.exe' : 'pg_dump'
    );

    await runPgDump(pgDumpBin, db, outFile);
    const st = await fs.stat(outFile);
    await pruneOldBackups(config.backupDir);

    console.log(`[backup] Saved ${filename} (${st.size} bytes)`);
    return {
      name: filename,
      size: st.size,
      date: st.mtime.toISOString(),
    };
  })();

  try {
    return await activeBackupPromise;
  } finally {
    activeBackupPromise = null;
  }
}

async function ensureBackupForToday(reason) {
  const { dateStr } = getKarachiDateParts();
  const backups = await listBackups();
  const hasToday = backups.some((b) => b.name.startsWith(`restaurant_pos_${dateStr}_`));
  if (hasToday) return;

  console.log(`[backup] Running automatic backup (${reason})...`);
  await createBackup();
}

export function startBackupScheduler() {
  ensureBackupForToday('startup').catch((err) => {
    console.error('[backup] Startup backup failed:', err.message);
  });

  const timer = setInterval(() => {
    const { hour } = getKarachiDateParts();
    if (hour >= config.backupHour) {
      ensureBackupForToday(`daily after ${config.backupHour}:00`).catch((err) => {
        console.error('[backup] Scheduled backup failed:', err.message);
      });
    }
  }, SCHEDULER_CHECK_MS);

  timer.unref?.();
  return () => clearInterval(timer);
}
