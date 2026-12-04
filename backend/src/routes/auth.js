import { Router } from 'express';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { config } from '../config.js';
import { query } from '../db.js';
import { requireAuth } from '../middleware/auth.js';
import { verifyAdminPin } from '../utils/adminPin.js';
import { handleRouteError, HttpError } from '../utils/helpers.js';

const router = Router();

router.post('/auth/login', async (req, res) => {
  try {
    const { username, password } = req.body || {};
    if (typeof username !== 'string' || !username.trim() || typeof password !== 'string' || !password) {
      return res.status(400).json({ error: 'Username and password are required' });
    }

    const { rows } = await query(
      `SELECT id, name, username, password_hash, role, is_active
       FROM users
       WHERE lower(username) = lower($1)`,
      [username.trim()]
    );

    const user = rows[0];
    if (!user || !user.is_active) {
      return res.status(401).json({ error: 'Wrong username or password' });
    }

    const valid = await bcrypt.compare(password, user.password_hash);
    if (!valid) {
      return res.status(401).json({ error: 'Wrong username or password' });
    }

    const token = jwt.sign({ id: user.id, role: user.role }, config.jwtSecret, { expiresIn: '12h' });

    return res.json({
      token,
      user: {
        id: user.id,
        name: user.name,
        username: user.username,
        role: user.role,
      },
    });
  } catch (err) {
    console.error('POST /auth/login failed:', err);
    return res.status(500).json({ error: 'Internal server error' });
  }
});

router.get('/auth/me', requireAuth, async (req, res) => {
  try {
    const { rows } = await query(
      `SELECT id, name, username, role, is_active
       FROM users
       WHERE id = $1`,
      [req.user.id]
    );

    const user = rows[0];
    if (!user || !user.is_active) {
      return res.status(401).json({ error: 'User not found or inactive' });
    }

    return res.json({
      id: user.id,
      name: user.name,
      username: user.username,
      role: user.role,
    });
  } catch (err) {
    console.error('GET /auth/me failed:', err);
    return res.status(500).json({ error: 'Internal server error' });
  }
});

router.post('/auth/verify-pin', requireAuth, async (req, res) => {
  try {
    const { pin } = req.body || {};
    if (pin === undefined || pin === null || String(pin).trim() === '') {
      throw new HttpError(400, 'PIN is required');
    }

    await verifyAdminPin(req.user.id, pin);
    return res.json({ ok: true });
  } catch (err) {
    return handleRouteError(res, err, 'POST /auth/verify-pin');
  }
});

export default router;
