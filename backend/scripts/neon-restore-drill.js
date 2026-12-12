import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import pool from '../src/config/db.js';

const backupPath = fileURLToPath(new URL('../../backups/arena-backup-latest.json', import.meta.url));
const raw = await readFile(backupPath, 'utf8');
const envelope = JSON.parse(raw);

const computed = createHash('sha256')
  .update(JSON.stringify(envelope.tables))
  .digest('hex');
if (computed !== envelope.sha256) {
  throw new Error(`Backup checksum mismatch: expected ${envelope.sha256}, got ${computed}`);
}

const conn = await pool.getConnection();
try {
  await conn.beginTransaction();
  await conn.query('CREATE TEMP TABLE restore_drill_games (LIKE games INCLUDING ALL) ON COMMIT DROP');
  for (const game of envelope.tables.games ?? []) {
    await conn.query(
      'INSERT INTO restore_drill_games (game_id, name, genre, publisher) VALUES ($1, $2, $3, $4)',
      [game.game_id, game.name, game.genre, game.publisher],
    );
  }
  const { rows: [{ count }] } = await conn.query('SELECT count(*)::int AS count FROM restore_drill_games');
  if (count !== (envelope.counts.games ?? 0)) {
    throw new Error(`Restore drill row count mismatch: expected ${envelope.counts.games}, got ${count}`);
  }

  await conn.query('CREATE TEMP TABLE restore_drill_legal (LIKE legal_documents INCLUDING ALL) ON COMMIT DROP');
  for (const doc of envelope.tables.legal_documents ?? []) {
    await conn.query(
      'INSERT INTO restore_drill_legal (slug, title, body, published) VALUES ($1, $2, $3, $4)',
      [doc.slug, doc.title, doc.body, doc.published],
    );
  }
  const { rows: [{ count: legalCount }] } = await conn.query('SELECT count(*)::int AS count FROM restore_drill_legal');
  if (legalCount !== (envelope.counts.legal_documents ?? 0)) {
    throw new Error(`Restore drill legal count mismatch: expected ${envelope.counts.legal_documents}, got ${legalCount}`);
  }

  await conn.rollback();
  console.log(`Restore drill verified (${count} games, ${legalCount} legal docs, checksum valid, rolled back cleanly)`);
} catch (err) {
  await conn.rollback();
  throw err;
} finally {
  conn.release();
  await pool.end();
}
