import { readFile } from 'node:fs/promises';
import pg from 'pg';
import { env } from '../src/config/env.js';
import { postgresUrl } from '../src/config/db.js';

const action = process.argv[2] ?? 'up';
if (!['up', 'down'].includes(action)) throw new Error('Expected up or down.');
const url = env.DATABASE_URL_UNPOOLED;
if (!url || new URL(url).hostname.includes('-pooler.')) {
  throw new Error('Set the direct DATABASE_URL_UNPOOLED before running migrations.');
}
if (action === 'down' && !process.env.ALLOW_ARENA_ROLLBACK) {
  throw new Error('Down removes Arena tables. Use only on an isolated test branch.');
}

const client = new pg.Client({ connectionString: postgresUrl(url), connectionTimeoutMillis: 10_000 });
await client.connect();
try {
  await client.query('BEGIN');
  await client.query('SELECT pg_advisory_xact_lock(63122525)');
  await client.query('CREATE TABLE IF NOT EXISTS arena_migrations (name text PRIMARY KEY, applied_at timestamptz NOT NULL DEFAULT now())');
  const migrations = ['001_arena', '002_site', '003_headings', '004_control_plane', '005_control_plane_integrity', '006_site_revision', '007_roster_transfers'];
  for (const migration of action === 'up' ? migrations : migrations.reverse()) {
    const sql = await readFile(new URL('../../database/postgres/' + migration + '.' + action + '.sql', import.meta.url), 'utf8');
    const result = await client.query('SELECT 1 FROM arena_migrations WHERE name = $1', [migration]);
    const applied = result.rowCount > 0;
    if (action === 'up' && !applied) {
      await client.query(sql);
      await client.query('INSERT INTO arena_migrations (name) VALUES ($1)', [migration]);
    } else if (action === 'down' && applied) {
      await client.query(sql);
      await client.query('DELETE FROM arena_migrations WHERE name = $1', [migration]);
    }
  }
  await client.query('COMMIT');
  console.log('Arena migrations ' + action + ' complete');
} catch (error) {
  await client.query('ROLLBACK');
  throw error;
} finally {
  await client.end();
}
