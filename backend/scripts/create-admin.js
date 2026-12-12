import 'dotenv/config';
import bcrypt from 'bcryptjs';
import pool from '../src/config/db.js';

const { ADMIN_USERNAME, ADMIN_EMAIL, ADMIN_PASSWORD } = process.env;
if (![ADMIN_USERNAME, ADMIN_EMAIL, ADMIN_PASSWORD].every(Boolean)) {
  console.error('Set ADMIN_USERNAME, ADMIN_EMAIL, and ADMIN_PASSWORD before running npm run create-admin.');
  process.exitCode = 1;
} else {
  try {
    const hash = await bcrypt.hash(ADMIN_PASSWORD, 12);
    // Upsert bootstraps the first admin and refreshes the seeded demo admin credentials safely.
    await pool.execute(
      `INSERT INTO Users (username, email, password_hash, role) VALUES (?, ?, ?, 'admin')
       ON CONFLICT (username) DO UPDATE SET email = EXCLUDED.email, password_hash = EXCLUDED.password_hash, role = 'admin'`,
      [ADMIN_USERNAME, ADMIN_EMAIL, hash]
    );
    console.log(`Admin account ready: ${ADMIN_USERNAME}`);
  } catch (error) {
    console.error(error.code === '23505' ? 'That username or email belongs to a different account.' : error.message);
    process.exitCode = 1;
  } finally {
    await pool.end();
  }
}
