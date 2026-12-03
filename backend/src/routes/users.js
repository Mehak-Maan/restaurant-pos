import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { query, withTransaction } from '../db.js';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { handleRouteError, HttpError, parsePositiveInt, writeAuditLog } from '../utils/helpers.js';

const router = Router();

const VALID_ROLES = ['admin', 'cashier'];

router.get('/users', requireAuth, requireRole('admin'), async (req, res) => {
  try {
    const { rows } = await query(
      `SELECT id, name, username, role, is_active, created_at
       FROM users
       ORDER BY id`
    );
    return res.json(rows);
  } catch (err) {
    return handleRouteError(res, err, 'GET /users');
  }
});

router.post('/users', requireAuth, requireRole('admin'), async (req, res) => {
  try {
    const { name, username, password, role } = req.body || {};
    if (typeof name !== 'string' || !name.trim()) {
      throw new HttpError(400, 'name is required');
    }
    if (typeof username !== 'string' || !username.trim()) {
      throw new HttpError(400, 'username is required');
    }
    if (typeof password !== 'string' || password.length < 6) {
      throw new HttpError(400, 'password must be at least 6 characters');
    }
    if (!VALID_ROLES.includes(role)) {
      throw new HttpError(400, 'role must be admin or cashier');
    }

    const passwordHash = await bcrypt.hash(password, 10);

    const created = await withTransaction(async (client) => {
      const { rows } = await client.query(
        `INSERT INTO users (name, username, password_hash, role)
         VALUES ($1, $2, $3, $4)
         RETURNING id, name, username, role, is_active, created_at`,
        [name.trim(), username.trim(), passwordHash, role]
      );
      const user = rows[0];

      await writeAuditLog(client, {
        userId: req.user.id,
        action: 'user.create',
        entity: 'users',
        entityId: user.id,
        details: { name: user.name, username: user.username, role: user.role },
      });

      return user;
    });

    return res.status(201).json(created);
  } catch (err) {
    return handleRouteError(res, err, 'POST /users', 'Username already exists');
  }
});

router.put('/users/:id', requireAuth, requireRole('admin'), async (req, res) => {
  try {
    const id = parsePositiveInt(req.params.id, 'user id');
    const { name, role, is_active, password } = req.body || {};

    if (name !== undefined && (typeof name !== 'string' || !name.trim())) {
      throw new HttpError(400, 'name must be a non-empty string');
    }
    if (role !== undefined && !VALID_ROLES.includes(role)) {
      throw new HttpError(400, 'role must be admin or cashier');
    }
    if (is_active !== undefined && typeof is_active !== 'boolean') {
      throw new HttpError(400, 'is_active must be a boolean');
    }
    if (password !== undefined && (typeof password !== 'string' || password.length < 6)) {
      throw new HttpError(400, 'password must be at least 6 characters');
    }

    const nextHash = password !== undefined ? await bcrypt.hash(password, 10) : null;

    const updated = await withTransaction(async (client) => {
      const { rows: existingRows } = await client.query(
        `SELECT id, name, username, role, is_active
         FROM users
         WHERE id = $1`,
        [id]
      );
      if (existingRows.length === 0) {
        throw new HttpError(404, 'User not found');
      }
      const existing = existingRows[0];

      const nextName = name !== undefined ? name.trim() : existing.name;
      const nextRole = role !== undefined ? role : existing.role;
      const nextActive = is_active !== undefined ? is_active : existing.is_active;

      if (id === req.user.id) {
        if (!nextActive) {
          throw new HttpError(400, 'You cannot deactivate your own account');
        }
        if (existing.role === 'admin' && nextRole !== 'admin') {
          throw new HttpError(400, 'You cannot remove your own admin role');
        }
      }

      // Protect the last active admin from being deactivated or demoted
      if (existing.role === 'admin' && existing.is_active && (nextRole !== 'admin' || !nextActive)) {
        const { rows: countRows } = await client.query(
          `SELECT COUNT(*)::int AS cnt
           FROM users
           WHERE role = 'admin' AND is_active = TRUE AND id <> $1`,
          [id]
        );
        if (countRows[0].cnt === 0) {
          throw new HttpError(400, 'Cannot deactivate or demote the last active admin');
        }
      }

      const { rows } = await client.query(
        `UPDATE users
         SET name = $1,
             role = $2,
             is_active = $3,
             password_hash = COALESCE($4, password_hash)
         WHERE id = $5
         RETURNING id, name, username, role, is_active, created_at`,
        [nextName, nextRole, nextActive, nextHash, id]
      );
      const user = rows[0];

      await writeAuditLog(client, {
        userId: req.user.id,
        action: 'user.update',
        entity: 'users',
        entityId: id,
        details: {
          old: { name: existing.name, role: existing.role, is_active: existing.is_active },
          new: { name: user.name, role: user.role, is_active: user.is_active },
          password_changed: password !== undefined,
        },
      });

      return user;
    });

    return res.json(updated);
  } catch (err) {
    return handleRouteError(res, err, 'PUT /users/:id');
  }
});

export default router;
