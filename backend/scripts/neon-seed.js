import { readFile } from 'node:fs/promises';
import bcrypt from 'bcryptjs';
import pg from 'pg';
import { z } from 'zod';
import { env } from '../src/config/env.js';
import { postgresUrl } from '../src/config/db.js';

const password = z.string().min(12).max(72).refine((value) => !/changeme|your-|example|dummy|xxx/i.test(value));
const users = z.object({
  SEED_ADMIN_EMAIL: z.email(),
  SEED_ADMIN_PASSWORD: password,
  SEED_USER_EMAIL: z.email(),
  SEED_USER_PASSWORD: password,
}).safeParse(process.env);
if (!users.success) {
  throw new Error('Set valid seed credentials: ' + users.error.issues.map(({ path }) => path.join('.')).join(', '));
}
const source = await readFile(new URL('../../database/seed.sql', import.meta.url), 'utf8');
const fixtures = source.slice(source.indexOf('INSERT INTO Games'), source.indexOf('INSERT INTO Users'));
const identities = {
  games: 'game_id', coaches: 'coach_id', venues: 'venue_id', teams: 'team_id',
  players: 'player_id', team_members: 'team_member_id', tournaments: 'tournament_id',
  matches: 'match_id', sponsors: 'sponsor_id', prizes: 'prize_id',
};
const client = new pg.Client({ connectionString: postgresUrl(env.DATABASE_URL_UNPOOLED ?? env.DATABASE_URL), connectionTimeoutMillis: 10_000 });
await client.connect();
try {
  await client.query('BEGIN');
  await client.query('SELECT pg_advisory_xact_lock(63122525)');
  await client.query('CREATE TABLE IF NOT EXISTS arena_seeds (name text PRIMARY KEY)');
  const seeded = await client.query("SELECT 1 FROM arena_seeds WHERE name = 'demo-fixtures'");
  if (process.argv.includes('--with-demo-fixtures') && !seeded.rowCount) {
    const { rows: [counts] } = await client.query('SELECT (SELECT count(*) FROM Games) AS games, (SELECT count(*) FROM Users) AS users');
    if (Number(counts.games) || Number(counts.users)) throw new Error('Demo fixtures require an empty Arena database.');
    await client.query(fixtures);
    for (const [table, key] of Object.entries(identities)) {
      await client.query('SELECT setval(pg_get_serial_sequence($1, $2), COALESCE(max(' + key + '), 1), max(' + key + ') IS NOT NULL) FROM ' + table, [table, key]);
    }
    await client.query("INSERT INTO arena_seeds VALUES ('demo-fixtures')");
  }
  const { SEED_ADMIN_EMAIL, SEED_ADMIN_PASSWORD, SEED_USER_EMAIL, SEED_USER_PASSWORD } = users.data;
  for (const [username, email, secret, role] of [
    ['admin_demo', SEED_ADMIN_EMAIL, SEED_ADMIN_PASSWORD, 'admin'],
    ['viewer_demo', SEED_USER_EMAIL, SEED_USER_PASSWORD, 'viewer'],
  ]) {
    const match = await client.query('SELECT username, email, role FROM Users WHERE username = $1 OR email = $2', [username, email]);
    if (match.rowCount) {
      if (match.rowCount !== 1 || match.rows[0].username !== username || match.rows[0].email !== email || match.rows[0].role !== role) {
        throw new Error('An existing account conflicts with the requested seed role.');
      }
      continue;
    }
    await client.query('INSERT INTO Users (username, email, password_hash, role) VALUES ($1, $2, $3, $4)', [username, email, await bcrypt.hash(secret, 12), role]);
  }
  await client.query('COMMIT');
  console.log('Arena seed completed.');
} catch (error) {
  await client.query('ROLLBACK');
  throw error;
} finally {
  await client.end();
}
