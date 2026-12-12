import { Router } from 'express';
import { rateLimit } from 'express-rate-limit';
import bcrypt from 'bcryptjs';
import { randomUUID } from 'node:crypto';
import pool from '../config/db.js';
import { unsubscribeEmail } from './automation-runner.js';
import { authenticate } from '../middleware/auth.js';

const router = Router();
let cachedSite;

router.get('/site', async (_req, res, next) => {
  try {
    const {rows:[current]} = await pool.query('SELECT revision FROM site_revision WHERE id');
    res.set('Cache-Control', 'no-store');
    if (cachedSite?.revision === current.revision) return res.json(cachedSite.data);
    const [rows] = await pool.execute(`SELECT (SELECT revision FROM site_revision WHERE id) AS revision, settings, (SELECT COALESCE(jsonb_object_agg(slug,
      jsonb_build_object('title',title,'body',body)), '{}') FROM legal_documents WHERE published) AS legal
      , (SELECT COALESCE(jsonb_agg(jsonb_build_object('slug',p.slug,'title',p.title,'description',p.description,
        'sections', (SELECT COALESCE(jsonb_agg(jsonb_build_object('id',s.id,'title',s.title,'body',s.body,
          'ctaLabel',s.cta_label,'ctaPath',s.cta_path,'imageId',m.id,'alt',m.alt) ORDER BY s.position,s.id),'[]')
          FROM sections s LEFT JOIN media_assets m ON m.id=s.media_id WHERE s.visible AND s.page_id=p.id))),'[]')
        FROM pages p WHERE p.published) AS pages
      FROM site_settings WHERE id`);
    if (!rows.length) return res.status(503).json({ error: 'Site settings unavailable.' });
    const {revision,settings,legal,pages} = rows[0];
    cachedSite = {revision,data:{...settings,legal,pages}};
    res.json(cachedSite.data);
  } catch (error) { next(error); }
});

router.get('/site/media/:id', async (req,res,next) => {
  try {
    if (!/^\d+$/.test(req.params.id)) return res.sendStatus(404);
    const {rows:[asset]} = await pool.query(`SELECT mime,bytes FROM media_assets m WHERE id=$1 AND EXISTS (
      SELECT 1 FROM sections s JOIN pages p ON p.id=s.page_id WHERE s.media_id=m.id AND s.visible AND p.published)`,[req.params.id]);
    if (!asset) return res.sendStatus(404);
    res.type(asset.mime).set('Cache-Control','no-store').send(asset.bytes);
  } catch (error) { next(error); }
});
router.get('/automation-unsubscribe', (req,res) => {
  try { unsubscribeEmail(req.query.token); }
  catch { return res.status(400).send('Invalid unsubscribe link.'); }
  res.type('html').send('<!doctype html><html lang="en"><title>Confirm unsubscribe</title><form method="post"><button>Unsubscribe from automation email</button></form></html>');
});
router.post('/automation-unsubscribe',async (req,res,next) => {
  let email;
  try { email=unsubscribeEmail(req.query.token); }
  catch { return res.status(400).send('Invalid unsubscribe link.'); }
  try {
    await pool.query('INSERT INTO automation_unsubscribes(email) VALUES ($1) ON CONFLICT DO NOTHING',[email]);
    res.send('Unsubscribed from automation email.');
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
