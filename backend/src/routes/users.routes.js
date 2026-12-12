import { Router } from 'express';
import bcrypt from 'bcryptjs';
import pool from '../config/db.js';
import { authenticate, requireAdmin } from '../middleware/auth.js';

const router = Router();
router.use(authenticate, requireAdmin);

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const ALLOWED_UPDATE_KEYS = new Set(['username', 'email', 'role', 'password']);

function parseNumericId(raw) {
  return /^\d+$/.test(String(raw)) ? Number(raw) : null;
}

router.get('/', async (_req, res, next) => {
  try {
    const [rows] = await pool.execute('SELECT user_id, username, email, role, created_at FROM Users ORDER BY user_id');
    res.json(rows);
  } catch (err) { next(err); }
});

router.get('/:id', async (req, res, next) => {
  try {
    const id = parseNumericId(req.params.id);
    if (!id) return res.status(400).json({ error: 'Invalid user id.' });
    const [rows] = await pool.execute('SELECT user_id, username, email, role, created_at FROM Users WHERE user_id = ?', [id]);
    if (!rows.length) return res.status(404).json({ error: 'User not found.' });
    res.json(rows[0]);
  } catch (err) { next(err); }
});

router.put('/:id', async (req, res, next) => {
  try {
    const id = parseNumericId(req.params.id);
    if (!id) return res.status(400).json({ error: 'Invalid user id.' });
    const body = req.body && typeof req.body === 'object' && !Array.isArray(req.body) ? req.body : null;
    if (!body || Object.keys(body).some((key) => !ALLOWED_UPDATE_KEYS.has(key))) {
      return res.status(400).json({ error: 'Unexpected fields in request body.' });
    }
    const { username, email, role, password } = body;
    const sets = [];
    const values = [];
    if (username !== undefined) {
      if (typeof username !== 'string' || !username.trim() || username.trim().length > 60) {
        return res.status(400).json({ error: 'username must be 1-60 characters.' });
      }
      sets.push('username = ?');
      values.push(username.trim());
    }
    if (email !== undefined) {
      if (typeof email !== 'string' || email.trim().length > 191 || !EMAIL_RE.test(email.trim())) {
        return res.status(400).json({ error: 'Enter a valid email address.' });
      }
      sets.push('email = ?');
      values.push(email.trim().toLowerCase());
    }
    if (role !== undefined) {
      if (Number(req.user.userId) === id && role === 'viewer') {
        return res.status(409).json({ error: 'You cannot demote yourself.' });
      }
      if (!['admin', 'viewer'].includes(role)) {
        return res.status(400).json({ error: 'role must be admin or viewer.' });
      }
      sets.push('role = ?');
      values.push(role);
    }
    if (password !== undefined) {
      if (typeof password !== 'string' || password.length < 12 || Buffer.byteLength(password) > 72) {
        return res.status(400).json({ error: 'password must be 12-72 bytes.' });
      }
      sets.push('password_hash = ?');
      values.push(await bcrypt.hash(password, 12));
    }
    if (!sets.length) return res.status(400).json({ error: 'Provide username, email, role, or password.' });
    const [result] = await pool.execute(`UPDATE Users SET ${sets.join(', ')} WHERE user_id = ?`, [...values, id]);
    if (!result.affectedRows) return res.status(404).json({ error: 'User not found or unchanged.' });
    res.json({ message: 'User updated.' });
  } catch (err) { next(err); }
});

router.delete('/:id', async (req, res, next) => {
  try {
    const id = parseNumericId(req.params.id);
    if (!id) return res.status(400).json({ error: 'Invalid user id.' });
    if (id === Number(req.user.userId)) {
      return res.status(400).json({ error: 'You cannot delete your own account while signed in.' });
    }
    const connection = await pool.getConnection();
    let result;
    try {
      await connection.beginTransaction();
      await connection.execute("SELECT set_config('arena.user_id', ?, true)", [String(req.user.userId)]);
      [result] = await connection.execute('DELETE FROM Users WHERE user_id = ?', [id]);
      await connection.commit();
    } catch (error) {
      await connection.rollback();
      throw error;
    } finally {
      connection.release();
    }
    if (!result.affectedRows) return res.status(404).json({ error: 'User not found.' });
    res.json({ message: 'User deleted.' });
  } catch (err) { next(err); }
});

export default router;
