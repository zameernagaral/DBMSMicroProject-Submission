import { createPool } from './db.js';
import { env } from './env.js';

const endpoint = (url) => new URL(url).hostname.replace(/-pooler(?=\.)/, '');
if (env.READONLY_DATABASE_URL) {
  const app = new URL(env.DATABASE_URL);
  const reader = new URL(env.READONLY_DATABASE_URL);
  if (endpoint(app) !== endpoint(reader) || app.pathname !== reader.pathname || app.username === reader.username) {
    throw new Error('Query Lab requires a separate read-only role on the application database.');
  }
}
if (env.SANDBOX_DATABASE_URL && endpoint(env.SANDBOX_DATABASE_URL) === endpoint(env.DATABASE_URL)) {
  throw new Error('Sandbox SQL requires a separate Postgres endpoint.');
}

export const readonlyPool = env.READONLY_DATABASE_URL
  ? createPool(env.READONLY_DATABASE_URL, 5)
  : null;

export const sandboxPool = env.SANDBOX_DATABASE_URL
  ? createPool(env.SANDBOX_DATABASE_URL, 2)
  : null;

export async function closeQueryPools() {
  await Promise.all([readonlyPool?.end(), sandboxPool?.end()]);
}
