import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { securityHeaders } from '../../frontend/src/lib/security-headers.mjs';
import express from 'express';
import cors from 'cors';
import { ipKeyGenerator, rateLimit } from 'express-rate-limit';
import pool from './config/db.js';
import { closeQueryPools } from './config/readonlyDb.js';
import adminRoutes from './routes/admin.routes.js';
import { runAutomations } from './routes/automation-runner.js';
import siteRoutes from './routes/site.routes.js';
import rostersRoutes from './routes/rosters.routes.js';
import authRoutes from './routes/auth.routes.js';
import crudRoutes from './routes/crud.routes.js';
import userRoutes from './routes/users.routes.js';
import competitionRoutes from './routes/competition.routes.js';
import analyticsRoutes from './routes/analytics.routes.js';
import queryRoutes from './routes/query.routes.js';
import { errorHandler, notFound } from './middleware/errors.js';

const app = express();
const production = process.env.NODE_ENV === 'production';
if (production) app.set('trust proxy', 1);
const headers = securityHeaders({ development: !production });
app.use((_req, res, next) => {
  res.set(headers);
  next();
});
app.use(cors({ origin: process.env.CORS_ORIGIN || (production ? false : 'http://localhost:5173') }));
app.use(express.json({ limit: '1mb' }));

// Rate limiter for the custom-query endpoints: 30 requests/min per user
const queryLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 30,
  keyGenerator: (req) => req.user?.userId?.toString() ?? ipKeyGenerator(req.ip),
  // The limiter runs before route authentication, so requests are grouped by normalized IP.
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many query requests. Limit: 30 per minute.' },
});
app.get('/api/health', async (req, res, next) => {
  try {
    // A small query confirms both API availability and a live database connection.
    await pool.execute('SELECT 1');
    res.json({ status: 'ok', database: 'connected' });
  } catch (err) { next(err); }
});
app.get(['/api/v1/healthz', '/api/v1/readyz'], async (_req, res) => {
  const started = performance.now();
  try {
    await pool.execute('SELECT 1');
    res.json({ status: 'ok', db: 'connected', engine: 'postgres', latencyMs: Math.round(performance.now() - started) });
  } catch {
    res.status(503).json({ status: 'unavailable', db: 'disconnected', engine: 'postgres' });
  }
});
app.get('/robots.txt', (req, res) => {
  const origin = `${req.protocol}://${req.get('host')}`;
  res.type('text/plain').send(
    `User-agent: *\nAllow: /\nDisallow: /admin\nDisallow: /dev/kit\nDisallow: /api/\n\nSitemap: ${origin}/sitemap.xml\n`,
  );
});
app.get('/sitemap.xml', async (req, res, next) => {
  try {
    const origin = `${req.protocol}://${req.get('host')}`;
    const escapeXml = (str) =>
      String(str)
        .replaceAll('&', '&amp;')
        .replaceAll('<', '&lt;')
        .replaceAll('>', '&gt;')
        .replaceAll('"', '&quot;')
        .replaceAll("'", '&apos;');
    const [pagesRes, legalRes] = await Promise.all([
      pool.query("SELECT slug FROM pages WHERE published AND slug <> 'home' ORDER BY slug"),
      pool.query('SELECT slug FROM legal_documents WHERE published ORDER BY slug'),
    ]);
    const paths = [
      '/',
      ...legalRes.rows.map((r) => `/${r.slug}`),
      ...pagesRes.rows.map((r) => `/pages/${r.slug}`),
    ];
    const urls = paths
      .map((p) => `  <url><loc>${escapeXml(origin + p)}</loc></url>`)
      .join('\n');
    res
      .type('application/xml')
      .send(`<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>\n`);
  } catch (err) {
    next(err);
  }
});
app.use('/api/v1/admin', adminRoutes);
app.use('/api/v1/rosters', rostersRoutes);
app.use('/api/v1', siteRoutes);
app.use('/api/auth', authRoutes);
app.use('/api/users', userRoutes);
app.use('/api/analytics', analyticsRoutes);
app.use('/api/query', queryLimiter, queryRoutes);
app.use('/api', competitionRoutes);
app.use('/api', crudRoutes);
const frontend = fileURLToPath(new URL('../../frontend/dist/', import.meta.url));
const index = join(frontend, 'index.html');
if (production && existsSync(index)) {
  const pages = new Set([
    '/', '/login', '/teams', '/players', '/tournaments', '/matches', '/sponsors',
    '/leaderboard', '/queries', '/rosters', '/admin', '/admin/tournaments', '/admin/matches',
    '/admin/teams', '/admin/sponsors', '/admin/content', '/admin/collections', '/admin/users', '/admin/automations', '/admin/rosters', '/admin/sql', '/admin/system', '/refund', '/account', '/dashboard', '/signup', '/privacy', '/terms', '/cookies', '/logout',
  ]);
  app.use((req, res, next) => {
    if (req.path === '/api' || req.path.startsWith('/api/')) return notFound(req, res, next);
    next();
  });
  app.use(express.static(frontend, { index: false }));
  app.get('*', (req, res, next) => {
    if (!req.accepts('html')) return next();
    const path = req.path.toLowerCase().replace(/\/+$/, '') || '/';
    if (path === '/dev/kit') res.set('X-Robots-Tag', 'noindex');
    if (pages.has(path)) return res.sendFile(index);
    if (/^\/pages\/[a-z][a-z0-9-]*$/.test(path)) {
      return pool.query("SELECT 1 FROM pages WHERE slug=$1 AND published",[path.split('/')[2]])
        .then(result=> res.status(result.rowCount ? 200 : 404).sendFile(index)).catch(next);
    }
    res.status(404).sendFile(index);
  });
}
app.use(notFound);
app.use(errorHandler);

const port = Number(process.env.PORT || 3000);
await pool.execute('SELECT 1');
const server = app.listen(port, () => console.log(production ? `Esports API listening on port ${port}` : `Esports API listening on http://localhost:${port}`));

let jobs;
const runner = setInterval(() => {
  if (!jobs) jobs = runAutomations()
    .catch(error => console.error('Automation worker:', error.code ?? error.name))
    .finally(() => { jobs = undefined; });
},5000);
runner.unref();

async function shutdown() {
  clearInterval(runner);
  await jobs;
  server.close(async () => {
    await Promise.all([pool.end(), closeQueryPools()]);
    process.exit(0);
  });
}
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
