import { randomBytes } from 'node:crypto';
import { readFile, rename, writeFile } from 'node:fs/promises';
import pg from 'pg';
import { env } from '../src/config/env.js';
import { postgresUrl } from '../src/config/db.js';

const role = 'arena_query_reader';
if (env.READONLY_DATABASE_URL) {
  const main = new URL(env.DATABASE_URL);
  const reader = new URL(env.READONLY_DATABASE_URL);
  if (reader.hostname !== main.hostname || reader.pathname !== main.pathname || reader.username !== role) {
    throw new Error('The existing READONLY_DATABASE_URL points to another endpoint, database, or role.');
  }
  console.log('READONLY_DATABASE_URL is already configured.');
} else {
  if (!env.DATABASE_URL_UNPOOLED) throw new Error('DATABASE_URL_UNPOOLED is required to create the query reader.');
  const password = randomBytes(32).toString('hex');
  const url = new URL(env.DATABASE_URL);
  url.username = role;
  url.password = password;
  // Channel binding is supported by node-postgres through its connection-string options.
  const client = new pg.Client({ connectionString: postgresUrl(env.DATABASE_URL_UNPOOLED), connectionTimeoutMillis: 10_000 });
  const filename = new URL('../.env', import.meta.url);
  const original = await readFile(filename, 'utf8');
  await client.connect();
  try {
    await client.query('BEGIN');
    await client.query('SELECT pg_advisory_xact_lock(63122525)');
    const existing = await client.query('SELECT 1 FROM pg_roles WHERE rolname = $1', [role]);
    if (existing.rowCount) throw new Error('The query role already exists. Configure its connection URL before retrying.');
    await client.query("CREATE ROLE arena_query_reader LOGIN PASSWORD '" + password + "' NOSUPERUSER NOCREATEDB NOCREATEROLE");
    await client.query("ALTER ROLE arena_query_reader SET default_transaction_read_only = 'on'");
    await client.query('GRANT USAGE ON SCHEMA public TO arena_query_reader');
    await client.query('GRANT SELECT ON Games, Teams, Players, Coaches, Team_Members, Venues, Tournaments, Tournament_Teams, Matches, Match_Teams, Match_Results, Sponsors, Tournament_Sponsors, Prizes, v_team_leaderboard, v_tournament_standings, v_player_stats TO arena_query_reader');
    const staged = new URL('../.env.reader-' + randomBytes(8).toString('hex'), import.meta.url);
    await writeFile(staged, original.trimEnd() + '\nREADONLY_DATABASE_URL=' + url.href + '\n', { mode: 0o600, flag: 'wx' });
    await client.query('COMMIT');
    await rename(staged, filename);
    console.log('Configured the restricted Query Lab database role.');
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    await client.end();
  }
}
