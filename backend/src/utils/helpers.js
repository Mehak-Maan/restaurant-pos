import { pool } from '../db.js';

// pg returns NUMERIC columns as strings; keep NULL as null
export function toNumber(value) {
  if (value === null || value === undefined) return null;
  return Number(value);
}

export function roundMoney(value) {
  return Math.round((Number(value) + Number.EPSILON) * 100) / 100;
}

// Loads all key/value settings rows into a plain object
export async function getSettings(dbClient = pool) {
  const { rows } = await dbClient.query('SELECT key, value FROM settings');
  const settings = {};
  for (const row of rows) {
    settings[row.key] = row.value;
  }
  return settings;
}

export class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

export function parsePositiveInt(value, label = 'id') {
  const num = Number(value);
  if (!Number.isInteger(num) || num <= 0) {
    throw new HttpError(400, `Invalid ${label}`);
  }
  return num;
}

export function parseNonNegativeNumber(value, label) {
  if (typeof value === 'boolean' || value === null || value === undefined || value === '') {
    throw new HttpError(400, `${label} must be a non-negative number`);
  }
  const num = Number(value);
  if (!Number.isFinite(num) || num < 0) {
    throw new HttpError(400, `${label} must be a non-negative number`);
  }
  return num;
}

export function getKarachiToday() {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Karachi' }).format(new Date());
}

export function isValidDateString(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

export function resolveDateRange(fromParam, toParam) {
  const today = getKarachiToday();
  const [year, month] = today.split('-').map(Number);
  const defaultFrom = `${today.slice(0, 8)}01`;
  const lastDay = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const defaultTo = `${today.slice(0, 8)}${String(lastDay).padStart(2, '0')}`;

  const from = fromParam ? String(fromParam) : defaultFrom;
  const to = toParam ? String(toParam) : defaultTo;

  if (!isValidDateString(from)) {
    throw new HttpError(400, 'from must be a valid YYYY-MM-DD date');
  }
  if (!isValidDateString(to)) {
    throw new HttpError(400, 'to must be a valid YYYY-MM-DD date');
  }
  if (from > to) {
    throw new HttpError(400, 'from date cannot be after to date');
  }

  return { from, to };
}

export async function writeAuditLog(client, { userId, action, entity, entityId = null, details = null }) {
  await client.query(
    `INSERT INTO audit_log (user_id, action, entity, entity_id, details)
     VALUES ($1, $2, $3, $4, $5::jsonb)`,
    [userId ?? null, action, entity, entityId, details !== null ? JSON.stringify(details) : null]
  );
}

export function validatePasswordForRole(password, role, fieldLabel = 'Password') {
  const minLength = role === 'admin' ? 8 : 6;
  if (typeof password !== 'string' || password.length < minLength) {
    throw new HttpError(400, `${fieldLabel} must be at least ${minLength} characters`);
  }
}

export function handleRouteError(res, err, label, duplicateMessage = 'Already exists') {
  if (err instanceof HttpError) {
    return res.status(err.status).json({ error: err.message });
  }
  if (err?.code === '23505') {
    return res.status(409).json({ error: duplicateMessage });
  }
  console.error(`${label} failed:`, err);
  return res.status(500).json({ error: 'Internal server error' });
}
