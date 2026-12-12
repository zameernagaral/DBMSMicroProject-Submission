import pool from '../config/db.js';
import jwt from 'jsonwebtoken';

export async function authenticate(req, res, next) {
  const token = req.get('authorization')?.replace(/^Bearer\s+/i, '');
  if (!token) return res.status(401).json({ error: 'Authentication token required.' });
  let claims;
  try {
    claims = jwt.verify(token, process.env.JWT_SECRET);
  } catch {
    return res.status(401).json({ error: 'Invalid or expired token.' });
  }
  try {
    const {rows:[account]} = await pool.query('SELECT user_id, username, role FROM users WHERE user_id=$1',[claims.userId]);
    if (!account) return res.status(401).json({ error: 'Account unavailable.' });
    req.user = { userId: account.user_id, username: account.username, role: account.role };
    next();
  } catch (error) { next(error); }
}

export function requireAdmin(req, res, next) {
  if (req.user?.role !== 'admin') return res.status(403).json({ error: 'Admin role required.' });
  next();
}
