import jwt from 'jsonwebtoken';
import { config } from '../config.js';
import { query } from '../db.js';

export async function requireAuth(req, res, next) {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : null;
  if (!token) return res.status(401).json({ error: 'Login required' });

  let payload;
  try {
    payload = jwt.verify(token, config.jwtSecret);
  } catch {
    return res.status(401).json({ error: 'Invalid or expired token' });
  }

  const userId = Number(payload?.id);
  if (!Number.isInteger(userId) || userId <= 0) {
    return res.status(401).json({ error: 'Invalid or expired token' });
  }

  try {
    const { rows } = await query(
      `SELECT id, name, username, role, is_active, token_version
       FROM users
       WHERE id = $1`,
      [userId]
    );

    const user = rows[0];
    if (!user || !user.is_active) {
      return res.status(401).json({ error: 'Account disabled' });
    }
    if (typeof payload.token_version !== 'number' || payload.token_version !== user.token_version) {
      return res.status(401).json({ error: 'Session expired' });
    }

    req.user = {
      id: user.id,
      name: user.name,
      username: user.username,
      role: user.role,
      token_version: user.token_version,
    };
    return next();
  } catch (err) {
    console.error('requireAuth DB check failed:', err);
    return res.status(500).json({ error: 'Internal server error' });
  }
}

export const requireRole = (...roles) => (req, res, next) =>
  roles.includes(req.user?.role) ? next() : res.status(403).json({ error: 'Not allowed' });
