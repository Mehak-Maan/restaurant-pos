import bcrypt from 'bcryptjs';
import { pool, query } from '../src/db.js';

const [, , name, username, password, role] = process.argv;

function printUsageAndExit() {
  console.error('Usage: node scripts/create-user.js <name> <username> <password> <admin|cashier>');
  process.exit(1);
}

if (!name?.trim() || !username?.trim() || !password || !['admin', 'cashier'].includes(role)) {
  printUsageAndExit();
}

try {
  const passwordHash = await bcrypt.hash(password, 10);
  const { rows } = await query(
    `INSERT INTO users (name, username, password_hash, role)
     VALUES ($1, $2, $3, $4)
     RETURNING id, name, username, role, is_active, created_at`,
    [name.trim(), username.trim(), passwordHash, role]
  );

  console.log('User created:', rows[0]);
} catch (err) {
  if (err.code === '23505') {
    console.error(`Error: username "${username.trim()}" already exists.`);
  } else {
    console.error('Failed to create user:', err.message);
  }
  process.exitCode = 1;
} finally {
  await pool.end();
}
