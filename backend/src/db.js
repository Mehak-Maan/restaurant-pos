import pg from 'pg';
import { config } from './config.js';

export const pool = new pg.Pool({
  connectionString: config.databaseUrl,
  // Ensure CURRENT_DATE and date_trunc use Pakistan restaurant time
  options: '-c timezone=Asia/Karachi',
});

export const query = (text, params) => pool.query(text, params);

// Use for anything that must save together (order + order_items + print_jobs)
export async function withTransaction(fn) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const result = await fn(client);
    await client.query('COMMIT');
    return result;
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}
