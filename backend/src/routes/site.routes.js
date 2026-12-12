import { Router } from 'express';
import { rateLimit } from 'express-rate-limit';
import bcrypt from 'bcryptjs';
import { randomUUID } from 'node:crypto';
import pool from '../config/db.js';
import { authenticate } from '../middleware/auth.js';

const router = Router();

router.get('/site', async (_req, res, next) => {
  try {
    const [rows] = await pool.execute(`SELECT settings, (SELECT COALESCE(jsonb_object_agg(slug,
      jsonb_build_object('title',title,'body',body)), '{}') FROM legal_documents WHERE published) AS legal
      FROM site_settings WHERE id`);
    if (!rows.length) return res.status(503).json({ error: 'Site settings unavailable.' });
    res.set('Cache-Control', 'no-store').json({ ...rows[0].settings, legal: rows[0].legal });
  } catch (error) { next(error); }
});

router.post('/auth/signup', rateLimit({ windowMs: 900000, limit: 15 }), async (req, res, next) => {
  const { email, password, consent } = req.body ?? {};
  if (typeof email !== 'string' || email.length > 191 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)
    || typeof password !== 'string' || password.length < 12 || Buffer.byteLength(password) > 72 || consent !== true)
    return res.status(400).json({ error: 'Enter a valid email, a password of 12 or more characters (up to 72 bytes), and accept the terms.' });
  try {
    await pool.execute(`INSERT INTO users(username,email,password_hash,role,consent_at)
      VALUES (?, ?, ?, 'viewer', now())`, ['viewer-' + randomUUID(), email.trim().toLowerCase(), await bcrypt.hash(password, 12)]);
    res.status(201).json({ created: true });
  } catch (error) {
    if (error.code === '23505') return res.status(409).json({ error: 'An account with these details already exists.' });
    next(error);
  }
});

router.post('/account/delete-request', authenticate, async (req, res, next) => {
  try {
    await pool.execute('INSERT INTO data_deletion_requests(user_id) VALUES (?) ON CONFLICT DO NOTHING', [req.user.userId]);
    res.status(202).json({ status: 'requested' });
  } catch (error) { next(error); }
});

export default router;
