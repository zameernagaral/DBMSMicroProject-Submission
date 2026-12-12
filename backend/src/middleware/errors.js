export function notFound(req, res) {
  res.status(404).json({ error: `Route not found: ${req.method} ${req.originalUrl}` });
}

export function errorHandler(err, req, res, next) {
  if (res.headersSent) return next(err);
  if (err.status) return res.status(err.status).json({ error: err.message });
  if (err.code === 'ER_SIGNAL_EXCEPTION') return res.status(400).json({ error: err.sqlMessage || err.message });
  if (err.code === 'ER_DUP_ENTRY') return res.status(409).json({ error: 'A record with one of those unique values already exists.' });
  if (err.code === 'ER_NO_REFERENCED_ROW_2') return res.status(400).json({ error: 'A referenced record does not exist.' });
  if (err.code === 'ER_ROW_IS_REFERENCED_2') return res.status(409).json({ error: 'This record is referenced by other records and cannot be deleted.' });
  if (err.code === 'ER_CHECK_CONSTRAINT_VIOLATED' || err.code === 'ER_BAD_NULL_ERROR' || err.code === 'ER_DATA_TOO_LONG' || err.code === 'ER_TRUNCATED_WRONG_VALUE') {
    return res.status(400).json({ error: 'The submitted values violate a database constraint or field format.' });
  }
  console.error(err);
  res.status(500).json({ error: 'Internal server error.' });
}
