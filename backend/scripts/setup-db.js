/**
 * setup-db.js  –  MySQL 5.5-compatible database initialiser.
 * Usage:  node scripts/setup-db.js [--reset]
 *
 * Reads SQL files from ../database/ and executes them statement-by-statement,
 * so DELIMITER tricks in .sql files are handled here rather than relying on
 * the MySQL CLI (which isn't available on Windows without bash).
 */

import 'dotenv/config';
import { readFileSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';
import mysql from 'mysql2/promise';

const __dir = dirname(fileURLToPath(import.meta.url));
const dbDir = join(__dir, '../../database');

const RESET = process.argv.includes('--reset');

// Connect without a database first so we can CREATE it.
const rootConn = await mysql.createConnection({
  host: process.env.DB_HOST || 'localhost',
  port: Number(process.env.DB_PORT || 3306),
  user: process.env.DB_USER || 'root',
  password: process.env.DB_PASSWORD || '',
  multipleStatements: false,
});

if (RESET) {
  console.log('Dropping database esports_management ...');
  await rootConn.query('DROP DATABASE IF EXISTS esports_management');
}
await rootConn.query(
  'CREATE DATABASE IF NOT EXISTS esports_management CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci'
);
await rootConn.end();

// Now connect to the target database.
const conn = await mysql.createConnection({
  host: process.env.DB_HOST || 'localhost',
  port: Number(process.env.DB_PORT || 3306),
  user: process.env.DB_USER || 'root',
  password: process.env.DB_PASSWORD || '',
  database: 'esports_management',
  multipleStatements: false,
});

/**
 * Execute a .sql file by splitting it on statement boundaries.
 * Handles DELIMITER $$ ... DELIMITER ; blocks used by procedures/triggers.
 */
async function runFile(filename) {
  const raw = readFileSync(join(dbDir, filename), 'utf8');

  // Normalise CRLF -> LF, strip BOM.
  const src = raw.replace(/\r\n/g, '\n').replace(/^\uFEFF/, '');

  const statements = [];
  let currentDelimiter = ';';
  let buf = '';

  for (const rawLine of src.split('\n')) {
    const line = rawLine.trimEnd();

    // Handle DELIMITER command (not SQL, just a client directive).
    const delimMatch = line.match(/^DELIMITER\s+(\S+)\s*$/i);
    if (delimMatch) {
      const pending = buf.trim();
      if (pending) statements.push(pending);
      buf = '';
      currentDelimiter = delimMatch[1];
      continue;
    }

    buf += line + '\n';

    if (buf.trimEnd().endsWith(currentDelimiter)) {
      // Strip the trailing delimiter before pushing.
      let stmt = buf.trimEnd();
      stmt = stmt.slice(0, stmt.length - currentDelimiter.length).trim();
      if (stmt) statements.push(stmt);
      buf = '';
    }
  }
  const trailing = buf.trim();
  if (trailing) statements.push(trailing);

  let count = 0;
  for (const stmt of statements) {
    const s = stmt.trim();
    if (!s || s.startsWith('--') || s.startsWith('USE ') || s.startsWith('use ')) continue;
    try {
      await conn.query(s);
      count++;
    } catch (err) {
      console.error(`\n  Error in ${filename}:`);
      console.error('  Statement:', s.slice(0, 120));
      console.error('  MySQL:', err.message);
      throw err;
    }
  }
  console.log(`  ${filename}: ${count} statements OK`);
}

// Views are run individually because their bodies contain semicolons inside subqueries.
async function createViews() {
  const views = [
    {
      name: 'v_team_leaderboard',
      sql: `CREATE OR REPLACE VIEW v_team_leaderboard AS
SELECT t.team_id, t.name AS team_name, g.name AS game_name, t.region,
       t.points,
       (1 + (SELECT COUNT(DISTINCT t2.points)
             FROM Teams AS t2
             WHERE t2.game_id = t.game_id AND t2.points > t.points)) AS game_rank
FROM Teams AS t
JOIN Games AS g ON g.game_id = t.game_id`,
    },
    {
      name: 'v_player_stats',
      sql: `CREATE OR REPLACE VIEW v_player_stats AS
SELECT p.player_id, p.gamer_tag,
       COUNT(DISTINCT CASE WHEN m.match_id IS NOT NULL THEN mt.match_id END) AS matches_played,
       COUNT(DISTINCT CASE WHEN m.match_id IS NOT NULL AND mr.is_winner = TRUE THEN mt.match_id END) AS team_wins,
       COALESCE(SUM(CASE WHEN m.match_id IS NOT NULL THEN mr.score ELSE 0 END), 0) AS team_score_total
FROM Players AS p
LEFT JOIN Team_Members AS tm ON tm.player_id = p.player_id
LEFT JOIN Match_Teams AS mt ON mt.team_id = tm.team_id
LEFT JOIN Matches AS m ON m.match_id = mt.match_id AND m.status = 'completed'
  AND DATE(m.scheduled_at) >= tm.join_date
  AND (tm.leave_date IS NULL OR DATE(m.scheduled_at) <= tm.leave_date)
LEFT JOIN Match_Results AS mr ON mr.match_id = mt.match_id AND mr.team_id = mt.team_id
GROUP BY p.player_id, p.gamer_tag`,
    },
    {
      name: 'v_tournament_standings',
      sql: `CREATE OR REPLACE VIEW v_tournament_standings AS
SELECT
  t.tournament_id,
  t.name AS tournament_name,
  tm.team_id,
  te.name AS team_name,
  COUNT(mr.match_id) AS matches_played,
  SUM(CASE WHEN mr.is_winner = TRUE THEN 1 ELSE 0 END) AS wins,
  SUM(CASE WHEN mr.is_winner = FALSE THEN 1 ELSE 0 END) AS losses,
  COALESCE(SUM(mr.score), 0) AS score_for
FROM Tournaments AS t
JOIN Tournament_Teams AS tm ON tm.tournament_id = t.tournament_id
JOIN Teams AS te ON te.team_id = tm.team_id
LEFT JOIN Matches AS m ON m.tournament_id = t.tournament_id AND m.status = 'completed'
LEFT JOIN Match_Results AS mr ON mr.match_id = m.match_id AND mr.team_id = te.team_id
GROUP BY t.tournament_id, t.name, tm.team_id, te.name`,
    },
  ];

  for (const v of views) {
    try {
      await conn.query(v.sql);
      console.log(`    view ${v.name} OK`);
    } catch (err) {
      console.error(`  Error creating view ${v.name}:`, err.message);
      throw err;
    }
  }
  console.log(`  views: ${views.length} views OK`);
}

try {
  console.log('\n=== Esports DB setup (MySQL 5.5 compatible) ===\n');
  await runFile('schema.sql');
  await createViews();
  await runFile('procedures.sql');
  await runFile('triggers.sql');
  await runFile('seed.sql');
  console.log('\nDatabase esports_management created and seeded.\n');
} finally {
  await conn.end();
}
