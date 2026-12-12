import { createHash } from 'node:crypto';
import { mkdir, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import pool from '../src/config/db.js';

const TABLES = [
  'arena_migrations',
  'site_settings',
  'legal_documents',
  'pages',
  'sections',
  'games',
  'venues',
  'coaches',
  'teams',
  'players',
  'team_members',
  'tournaments',
  'tournament_teams',
  'matches',
  'match_teams',
  'match_results',
  'sponsors',
  'tournament_sponsors',
  'prizes',
  'roster_locks',
  'roster_transfer_requests',
  'automations',
];

const backupDir = fileURLToPath(new URL('../../backups/', import.meta.url));
await mkdir(backupDir, { recursive: true });

try {
  const snapshot = {};
  const counts = {};
  for (const table of TABLES) {
    const { rows } = await pool.query(`SELECT * FROM ${table}`);
    snapshot[table] = rows;
    counts[table] = rows.length;
  }
  const serializedData = JSON.stringify(snapshot);
  const sha256 = createHash('sha256').update(serializedData).digest('hex');
  const envelope = {
    createdAt: new Date().toISOString(),
    engine: 'postgres',
    sha256,
    counts,
    tables: snapshot,
  };
  const outPath = fileURLToPath(new URL('../../backups/arena-backup-latest.json', import.meta.url));
  await writeFile(outPath, JSON.stringify(envelope, null, 2), { mode: 0o600 });
  console.log(`Backup written (${Object.keys(counts).length} tables, sha256=${sha256.slice(0, 16)}...)`);
} finally {
  await pool.end();
}
