import { Router } from 'express';
import { rateLimit } from 'express-rate-limit';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import pool from '../config/db.js';
import { authenticate, requireAdmin } from '../middleware/auth.js';

const router = Router();

const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 15,
  skipSuccessfulRequests: true,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many failed sign-in attempts. Try again later.' },
});

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const ALLOWED_CREATE_KEYS = new Set(['username', 'email', 'password', 'role']);

router.get('/me', authenticate, (req, res) => {
  const { username, role } = req.user;
  res.json({ user: { username, role } });
});

router.post('/login', loginLimiter, async (req, res, next) => {
  try {
    const { username, password } = req.body ?? {};
    if (typeof username !== 'string' || typeof password !== 'string' || !username.trim() || !password) {
      return res.status(400).json({ error: 'username and password are required.' });
    }
    if (username.length > 191 || Buffer.byteLength(password) > 72) {
      return res.status(401).json({ error: 'Invalid username/email or password.' });
    }
    const [rows] = await pool.execute(
      'SELECT user_id, username, email, password_hash, role FROM Users WHERE username = ? OR email = ? LIMIT 1',
      [username, username],
    );
    const user = rows[0];
    if (!user || !(await bcrypt.compare(password, user.password_hash))) {
      return res.status(401).json({ error: 'Invalid username/email or password.' });
    }
    const token = jwt.sign(
      { userId: user.user_id, username: user.username, role: user.role },
      process.env.JWT_SECRET,
      { expiresIn: process.env.JWT_EXPIRES_IN || '8h' },
    );
    res.json({ token, user: { id: user.user_id, username: user.username, email: user.email, role: user.role } });
  } catch (err) { next(err); }
});

router.post('/users', authenticate, requireAdmin, async (req, res, next) => {
  try {
    const body = req.body && typeof req.body === 'object' && !Array.isArray(req.body) ? req.body : null;
    if (!body || Object.keys(body).some((key) => !ALLOWED_CREATE_KEYS.has(key))) {
      return res.status(400).json({ error: 'Unexpected fields in request body.' });
    }
    const { username, email, password, role = 'viewer' } = body;
    if (
      typeof username !== 'string' || !username.trim() || username.trim().length > 60 ||
      typeof email !== 'string' || email.trim().length > 191 || !EMAIL_RE.test(email.trim()) ||
      typeof password !== 'string' || password.length < 12 || Buffer.byteLength(password) > 72 ||
      !['admin', 'viewer'].includes(role)
    ) {
      return res.status(400).json({ error: 'Valid username, email, password (12-72 bytes), and role are required.' });
    }
    const passwordHash = await bcrypt.hash(password, 12);
    const cleanEmail = email.trim().toLowerCase();
    const [result] = await pool.execute(
      'INSERT INTO Users (username, email, password_hash, role) VALUES (?, ?, ?, ?) RETURNING user_id AS id',
      [username.trim(), cleanEmail, passwordHash, role],
    );
    res.status(201).json({ id: result.insertId, username: username.trim(), email: cleanEmail, role });
  } catch (err) { next(err); }
});

export default router;
