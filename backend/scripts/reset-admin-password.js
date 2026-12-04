import path from 'node:path';
import { fileURLToPath } from 'node:url';

const [, , usernameArg, newPasswordArg] = process.argv;
const username = typeof usernameArg === 'string' ? usernameArg.trim() : '';
const newPassword = typeof newPasswordArg === 'string' ? newPasswordArg : '';

if (!username || !newPasswordArg) {
  console.error('Usage: node backend/scripts/reset-admin-password.js <username> <new_password>');
  process.exit(1);
}

if (newPassword.length < 8) {
  console.error('Error: Password must be at least 8 characters long.');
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
  const passwordHash = await bcrypt.hash(newPassword, 10);
  const result = await pool.query(
    `UPDATE users
     SET password_hash = $1,
         is_active = true,
         token_version = token_version + 1
     WHERE lower(username) = lower($2)
     RETURNING id, username, role, token_version`,
    [passwordHash, username]
  );

  if (result.rowCount === 0) {
    console.error(`User not found: ${username}`);
    process.exitCode = 1;
  } else {
    const updated = result.rows[0];
    console.log(
      `Password reset and account activated for "${updated.username}" (role: ${updated.role}, id: ${updated.id}, token_version: ${updated.token_version}). Old sessions invalidated.`
    );
  }
} catch (err) {
  console.error(`Failed to reset password: ${err.message}`);
  process.exitCode = 1;
} finally {
  await pool.end();
}
