import path from 'node:path';
import { fileURLToPath } from 'node:url';

const VALID_ROLES = new Set(['admin', 'cashier']);

const [, , nameArg, usernameArg, passwordArg, roleArg] = process.argv;
const name = String(nameArg || '').trim();
const username = String(usernameArg || '').trim();
const password = String(passwordArg || '');
const role = String(roleArg || '').trim().toLowerCase();

if (!name || !username || !passwordArg || !role) {
  console.error(
    'Usage: node backend/scripts/create-user.js <name> <username> <password> <admin|cashier>'
  );
  process.exit(1);
}

if (password.length < 6) {
  console.error('Error: Password must be at least 6 characters long.');
  process.exit(1);
}

if (!VALID_ROLES.has(role)) {
  console.error(`Error: Invalid role "${roleArg}". Must be "admin" or "cashier".`);
  process.exit(1);
}

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const envPath = path.resolve(__dirname, '../.env');

const { default: dotenv } = await import('dotenv');
dotenv.config({ path: envPath });

if (!process.env.DATABASE_URL) {
  console.error(`Error: DATABASE_URL is not set (checked ${envPath}).`);
  process.exit(1);
}

const { default: bcrypt } = await import('bcryptjs');
const { default: pg } = await import('pg');

const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL });

try {
  const existing = await pool.query(
    'SELECT id FROM users WHERE lower(username) = lower($1)',
    [username]
  );
  if (existing.rowCount > 0) {
    console.error(`Error: Username "${username}" already exists.`);
    process.exitCode = 1;
  } else {
    const passwordHash = await bcrypt.hash(password, 10);
    const result = await pool.query(
      `INSERT INTO users (name, username, password_hash, role, is_active)
       VALUES ($1, $2, $3, $4, true)
       RETURNING id, name, username, role`,
      [name, username, passwordHash, role]
    );
    const created = result.rows[0];
    console.log(
      `User created: "${created.name}" (username: ${created.username}, role: ${created.role}, id: ${created.id}, active: true).`
    );
  }
} catch (err) {
  if (err.code === '23505') {
    console.error(`Error: Username "${username}" already exists.`);
  } else {
    console.error(`Failed to create user: ${err.message}`);
  }
  process.exitCode = 1;
} finally {
  await pool.end();
}
