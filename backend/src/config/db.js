import pg from 'pg';
import { env } from './env.js';

const { Pool, types } = pg;
types.setTypeParser(types.builtins.INT8, (value) => {
  const number = Number(value);
  return Number.isSafeInteger(number) ? number : value;
});
types.setTypeParser(types.builtins.NUMERIC, Number);
types.setTypeParser(types.builtins.DATE, (value) => value);
types.setTypeParser(types.builtins.TIMESTAMP, (value) => value.replace(' ', 'T') + 'Z');

export function postgresUrl(connectionString) {
  const url = new URL(connectionString);
  if (url.hostname.endsWith('.neon.tech') || url.hostname.endsWith('.neon.com')) {
    url.searchParams.delete('uselibpqcompat');
    url.searchParams.set('sslmode', 'verify-full');
  }
  return url.href;
}

export function createPool(connectionString, max) {
  const pool = new Pool({
    connectionString: postgresUrl(connectionString),
    max,
    idleTimeoutMillis: 30_000,
    connectionTimeoutMillis: 10_000,
  });
  pool.on('error', (error) => console.error('Idle Postgres connection error:', error.code ?? error.name));
  return pool;
}

const pool = createPool(env.DATABASE_URL, 10);

// Preserve the existing application route result shapes and bind values separately.
// The Query Lab sends its SQL straight to the separate, restricted client.
async function execute(client, sql, values = []) {
  let position = 0;
  const text = sql.replace(/\?/g, () => '$' + ++position);
  const { rows, fields, command, rowCount } = await client.query(text, values);
  if (['INSERT', 'UPDATE', 'DELETE'].includes(command)) {
    return [{ affectedRows: rowCount, insertId: rows[0]?.id ?? null }, fields];
  }
  return [rows, fields];
}

export default {
  execute: (sql, values) => execute(pool, sql, values),
  query: (sql, values) => pool.query(sql, values),
  connect: () => pool.connect(),
  end: () => pool.end(),
  async getConnection() {
    const client = await pool.connect();
    return {
      execute: (sql, values) => execute(client, sql, values),
      query: (sql, values) => client.query(sql, values),
      beginTransaction: () => client.query('BEGIN'),
      commit: () => client.query('COMMIT'),
      rollback: () => client.query('ROLLBACK'),
      release: () => client.release(),
    };
  },
};
