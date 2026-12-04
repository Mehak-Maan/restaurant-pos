import bcrypt from 'bcryptjs';
import { pool, query } from '../src/db.js';

const [, , rawPin] = process.argv;
const pin = typeof rawPin === 'string' ? rawPin.trim() : '';

if (!/^\d{4,6}$/.test(pin)) {
  console.error('Usage: node scripts/set-admin-pin.js <4-to-6-digit-pin>');
  process.exit(1);
}

try {
  const pinHash = await bcrypt.hash(pin, 10);
  await query(
    `INSERT INTO settings (key, value)
     VALUES ('admin_pin_hash', $1)
     ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value`,
    [pinHash]
  );
  console.log('Admin PIN updated.');
} catch (err) {
  console.error('Failed to set admin PIN:', err.message);
  process.exitCode = 1;
} finally {
  await pool.end();
}
