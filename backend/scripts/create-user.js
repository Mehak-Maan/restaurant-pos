import bcrypt from 'bcryptjs';
import { pool, query } from '../src/db.js';

const [, , name, username, password, role] = process.argv;

function printUsageAndExit() {
  console.error('Usage: node scripts/create-user.js <name> <username> <password> <admin|cashier>');
  process.exit(1);
}

const cleanName = typeof name === 'string' ? name.trim() : '';
const cleanUsername = typeof username === 'string' ? username.trim().toLowerCase() : '';

if (!cleanName || !cleanUsername || typeof password !== 'string' || !password || !['admin', 'cashier'].includes(role)) {
  printUsageAndExit();
}

const minPasswordLength = role === 'admin' ? 8 : 6;
if (password.length < minPasswordLength) {
  console.error(`Error: password for ${role} must be at least ${minPasswordLength} characters.`);
  process.exit(1);
}

try {
  const { rows: existing } = await query(
    'SELECT id FROM users WHERE lower(username) = $1 LIMIT 1',
    [cleanUsername]
  );
  if (existing.length > 0) {
    console.error(`Error: username "${cleanUsername}" already exists.`);
    process.exitCode = 1;
  } else {
    const passwordHash = await bcrypt.hash(password, 10);
    const { rows } = await query(
      `INSERT INTO users (name, username, password_hash, role)
       VALUES ($1, $2, $3, $4)
       RETURNING id, name, username, role, is_active, created_at`,
      [cleanName, cleanUsername, passwordHash, role]
    );

    console.log('User created:', rows[0]);
  }
} catch (err) {
  if (err.code === '23505') {
    console.error(`Error: username "${cleanUsername}" already exists.`);
  } else {
    console.error('Failed to create user:', err.message);
  }
  process.exitCode = 1;
} finally {
  await pool.end();
}
