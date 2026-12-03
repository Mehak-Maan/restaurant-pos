import bcrypt from 'bcryptjs';
import { pool } from '../db.js';
import { HttpError } from './helpers.js';

const MAX_ATTEMPTS = 5;
const LOCKOUT_MS = 5 * 60 * 1000;

// In-memory brute-force tracker per user id: { count, lockedUntil }
const failedAttemptsByUser = new Map();

export async function verifyAdminPin(userId, pin, dbClient = pool) {
  const key = String(userId ?? 'anon');
  const now = Date.now();
  const state = failedAttemptsByUser.get(key);

  if (state && state.lockedUntil > now) {
    throw new HttpError(429, 'Too many wrong admin PIN attempts. Try again in 5 minutes.');
  }
  if (state && state.lockedUntil > 0 && state.lockedUntil <= now) {
    failedAttemptsByUser.delete(key);
  }

  const { rows } = await dbClient.query(
    "SELECT value FROM settings WHERE key = 'admin_pin_hash'"
  );
  const hash = rows[0]?.value;
  if (!hash) {
    throw new HttpError(400, 'Admin PIN is not configured');
  }

  const cleanPin = typeof pin === 'string' || typeof pin === 'number' ? String(pin).trim() : '';
  const matched = cleanPin ? await bcrypt.compare(cleanPin, hash) : false;

  if (!matched) {
    const prev = failedAttemptsByUser.get(key) || { count: 0, lockedUntil: 0 };
    const nextCount = prev.count + 1;
    const lockedUntil = nextCount >= MAX_ATTEMPTS ? now + LOCKOUT_MS : 0;
    failedAttemptsByUser.set(key, { count: nextCount, lockedUntil });
    throw new HttpError(403, 'Incorrect admin PIN');
  }

  failedAttemptsByUser.delete(key);
  return true;
}
