import { captureBackendException } from '../utils/sentry.js';

export function notFound(req, res) {
  res.status(404).json({ error: `Route not found: ${req.method} ${req.originalUrl}` });
}

export function errorHandler(err, req, res, next) {
  if (res.headersSent) return next(err);
  if (err.status) return res.status(err.status).json({ error: err.message });
  if (err.code === 'P0001') return res.status(400).json({ error: err.sqlMessage || err.message });
  if (err.code === '23505') return res.status(409).json({ error: 'A record with one of those unique values already exists.' });
  if (err.code === '23503' && /is not present/.test(err.detail ?? '')) return res.status(400).json({ error: 'A referenced record does not exist.' });
  if (err.code === '23503') return res.status(409).json({ error: 'This record is referenced by other records and cannot be deleted.' });
  if (['23514', '23502', '22001', '22P02', '22007', '22003'].includes(err.code)) {
    return res.status(400).json({ error: 'The submitted values violate a database constraint or field format.' });
  }
  captureBackendException(err, { method: req.method, path: req.path });
  console.error(err);
  res.status(500).json({ error: 'Internal server error.' });
}
