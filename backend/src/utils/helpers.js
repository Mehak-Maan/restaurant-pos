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
