import { Router } from 'express';
import bcrypt from 'bcryptjs';
import pool from '../config/db.js';
import { authenticate, requireAdmin } from '../middleware/auth.js';

const router = Router();
router.use(authenticate, requireAdmin);

router.get('/', async (req, res, next) => {
  try {
    // Never return password_hash in user-management responses.
    const [rows] = await pool.execute('SELECT user_id, username, email, role, created_at FROM Users ORDER BY user_id');
    res.json(rows);
  } catch (err) { next(err); }
});

router.get('/:id', async (req, res, next) => {
  try {
    // The selected columns intentionally omit the stored password hash.
    const [rows] = await pool.execute('SELECT user_id, username, email, role, created_at FROM Users WHERE user_id = ?', [req.params.id]);
    if (!rows.length) return res.status(404).json({ error: 'User not found.' });
    res.json(rows[0]);
  } catch (err) { next(err); }
});

router.put('/:id', async (req, res, next) => {
  try {
    const { username, email, role, password } = req.body ?? {};
    const sets = [];
    const values = [];
    if (username !== undefined) { sets.push('username = ?'); values.push(username); }
    if (email !== undefined) { sets.push('email = ?'); values.push(email); }
    if (role !== undefined) {
      if (String(req.user.userId) === req.params.id && role === 'viewer') return res.status(409).json({ error: 'You cannot demote yourself.' });
      if (!['admin', 'viewer'].includes(role)) return res.status(400).json({ error: 'role must be admin or viewer.' });
      sets.push('role = ?'); values.push(role);
    }
    if (password !== undefined) {
      if (typeof password !== 'string' || password.length < 8) return res.status(400).json({ error: 'password must be at least 8 characters.' });
      sets.push('password_hash = ?'); values.push(await bcrypt.hash(password, 12));
    }
    if (!sets.length) return res.status(400).json({ error: 'Provide username, email, role, or password.' });
    // User edits are admin-only; supplied values are bound and passwords are hashed before storage.
    const [result] = await pool.execute(`UPDATE Users SET ${sets.join(', ')} WHERE user_id = ?`, [...values, req.params.id]);
    if (!result.affectedRows) return res.status(404).json({ error: 'User not found or unchanged.' });
    res.json({ message: 'User updated.' });
  } catch (err) { next(err); }
});

router.delete('/:id', async (req, res, next) => {
  try {
    if (Number(req.params.id) === Number(req.user.userId)) return res.status(400).json({ error: 'You cannot delete your own account while signed in.' });
    const connection = await pool.getConnection();
    let result;
    try {
      await connection.beginTransaction();
      await connection.execute("SELECT set_config('arena.user_id', ?, true)", [String(req.user.userId)]);
      [result] = await connection.execute('DELETE FROM Users WHERE user_id = ?', [req.params.id]);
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
