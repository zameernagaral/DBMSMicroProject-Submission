/**
 * src/config/readonlyDb.js
 *
 * A SEPARATE mysql2 pool using the esports_readonly MySQL user.
 * This user has GRANT SELECT only — no INSERT/UPDATE/DELETE/DROP/ALTER.
 * multipleStatements is intentionally left at its default (false).
 */
import mysql from 'mysql2/promise';
import 'dotenv/config';

const readonlyPool = mysql.createPool({
  host:     process.env.DB_HOST          || 'localhost',
  port:     Number(process.env.DB_PORT   || 3306),
  user:     process.env.READONLY_DB_USER || 'esports_readonly',
  password: process.env.READONLY_DB_PASSWORD,          // must be set in .env
  database: process.env.DB_NAME          || 'esports_management',
  waitForConnections: true,
  connectionLimit:    5,
  queueLimit:         0,
  // multipleStatements defaults to false — keep it that way (extra safety)
  decimalNumbers: true,
});

export default readonlyPool;
