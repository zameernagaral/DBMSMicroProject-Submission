import { Router } from 'express';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import pool from '../config/db.js';
import { authenticate, requireAdmin } from '../middleware/auth.js';

const router = Router();

router.get('/me', authenticate, async (req, res, next) => {
  try {
    const [users] = await pool.execute('SELECT username, role FROM users WHERE user_id = ?', [req.user.userId]);
    if (!users.length) return res.status(401).json({ error: 'Account unavailable.' });
    res.json({ user: users[0] });
  } catch (error) { next(error); }
});

router.post('/login', async (req, res, next) => {
  try {
    const { username, password } = req.body ?? {};
    if (typeof username !== 'string' || typeof password !== 'string') return res.status(400).json({ error: 'username and password are required.' });
    // Look up by username or email; password verification stays in bcrypt, never in SQL.
    const [rows] = await pool.execute('SELECT user_id, username, email, password_hash, role FROM Users WHERE username = ? OR email = ? LIMIT 1', [username, username]);
    const user = rows[0];
    if (!user || !(await bcrypt.compare(password, user.password_hash))) return res.status(401).json({ error: 'Invalid username/email or password.' });
    const token = jwt.sign({ userId: user.user_id, username: user.username, role: user.role }, process.env.JWT_SECRET, { expiresIn: process.env.JWT_EXPIRES_IN || '8h' });
    res.json({ token, user: { id: user.user_id, username: user.username, email: user.email, role: user.role } });
  } catch (err) { next(err); }
});

router.post('/users', authenticate, requireAdmin, async (req, res, next) => {
  try {
    const { username, email, password, role = 'viewer' } = req.body ?? {};
    if (![username, email, password].every(v => typeof v === 'string' && v.trim()) || !['admin', 'viewer'].includes(role)) {
      return res.status(400).json({ error: 'username, email, password, and a valid role are required.' });
    }
    const passwordHash = await bcrypt.hash(password, 12);
    // Store only the password hash and return the generated user ID.
    const [result] = await pool.execute('INSERT INTO Users (username, email, password_hash, role) VALUES (?, ?, ?, ?) RETURNING user_id AS id', [username.trim(), email.trim(), passwordHash, role]);
    res.status(201).json({ id: result.insertId, username: username.trim(), email: email.trim(), role });
  } catch (err) { next(err); }
});

export default router;
