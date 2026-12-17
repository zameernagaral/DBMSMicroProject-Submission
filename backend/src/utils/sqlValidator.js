/**
 * src/utils/sqlValidator.js
 *
 * Multi-layer SQL validation before any query is sent to MySQL.
 * Returns { ok: true } or { ok: false, reason: string }.
 *
 * Layers (in order):
 *  1. Trim + single-statement check (no semicolons except maybe trailing one)
 *  2. Strip comments and string literals so we can inspect "real" keywords
 *  3. Allowlist: must start with SELECT, WITH, EXPLAIN, SHOW, DESCRIBE
 *  4. Blocklist: reject dangerous keywords regardless of position
 */

// ---------------------------------------------------------------------------
// 1. Helpers: strip comments and string literals from SQL
//    so keyword matching isn't fooled by e.g. '-- DROP' or "SELECT 'drop'"
// ---------------------------------------------------------------------------

/**
 * Remove:
 *  - Single-line comments: -- ... \n  and  # ... \n
 *  - Block comments:       /* ... * /
 *  - Single-quoted strings: '...' (handles escaped quotes \' and '')
 *  - Double-quoted strings: "..." (handles \" and "")
 *  - Backtick identifiers:  `...`
 *
 * Returns the "bare" SQL with those regions replaced by spaces.
 */
function stripCommentsAndLiterals(sql) {
  let out = '';
  let i = 0;
  const len = sql.length;

  while (i < len) {
    const ch = sql[i];
    const next = sql[i + 1];

    // Block comment  /* ... */
    // Note: MySQL executable comments /*!50000 ... */ are executed by MySQL!
    // Therefore, do NOT treat /*! ... */ as ignored comments; unpack them so keywords are inspected.
    if (ch === '/' && next === '*') {
      if (sql[i + 2] === '!') {
        // Executable comment: skip "/*!" and optional version number (e.g. 50000)
        i += 3;
        while (i < len && /\d/.test(sql[i])) i++;
        out += ' ';
        continue;
      }
      i += 2;
      while (i < len && !(sql[i] === '*' && sql[i + 1] === '/')) i++;
      i += 2; // skip */
      out += ' ';
      continue;
    }

    // Single-line comment  -- ...
    if (ch === '-' && next === '-') {
      i += 2;
      while (i < len && sql[i] !== '\n') i++;
      out += ' ';
      continue;
    }

    // Single-line comment  # ...
    if (ch === '#') {
      i++;
      while (i < len && sql[i] !== '\n') i++;
      out += ' ';
      continue;
    }

    // String literals: single-quote, double-quote, backtick
    if (ch === "'" || ch === '"' || ch === '`') {
      const quote = ch;
      i++;
      while (i < len) {
        if (sql[i] === '\\') { i += 2; continue; }   // escaped char
        if (sql[i] === quote && sql[i + 1] === quote) { i += 2; continue; } // doubled quote
        if (sql[i] === quote) { i++; break; }
        i++;
      }
      out += ' ';
      continue;
    }

    out += ch;
    i++;
  }

  return out;
}

// ---------------------------------------------------------------------------
// 2. Keyword detection helpers
// ---------------------------------------------------------------------------

/** True if `keyword` appears as a whole word (not part of another identifier). */
function containsKeyword(bare, keyword) {
  const re = new RegExp(`(?<![A-Za-z0-9_])${keyword}(?![A-Za-z0-9_])`, 'i');
  return re.test(bare);
}

// ---------------------------------------------------------------------------
// 3. Blocklist of dangerous keywords / functions
// ---------------------------------------------------------------------------
const BLOCKED_KEYWORDS = [
  'INSERT',
  'UPDATE',
  'DELETE',
  'DROP',
  'ALTER',
  'TRUNCATE',
  'CREATE',
  'GRANT',
  'REVOKE',
  'RENAME',
  'REPLACE',
  'CALL',           // stored procedures may mutate
  'LOAD_FILE',
  'INTO OUTFILE',
  'INTO DUMPFILE',
  'SLEEP',
  'PG_SLEEP',
  'BENCHMARK',
  'GET_LOCK',
  'RELEASE_LOCK',
  'WAIT_FOR_EXECUTED_GTID_SET',
  'MASTER_POS_WAIT',
  'SHUTDOWN',
];

// ---------------------------------------------------------------------------
// 4. The validator
// ---------------------------------------------------------------------------
export function validateSql(raw) {
  if (typeof raw !== 'string' || raw.trim() === '') {
    return { ok: false, reason: 'Query is empty.' };
  }

  // --- Step A: trim and strip trailing semicolon ---
  let sql = raw.trim();
  if (sql.endsWith(';')) sql = sql.slice(0, -1).trimEnd();

  // --- Step B: reject any remaining semicolons (multi-statement guard) ---
  // Strip comments+literals first to avoid false positives
  const stripped = stripCommentsAndLiterals(sql);
  if (stripped.includes(';')) {
    return { ok: false, reason: 'Multiple statements are not allowed (extra semicolon detected).' };
  }

  // --- Step C: allowlist — must start with an allowed keyword ---
  const firstWord = stripped.trimStart().split(/\s+/)[0]?.toUpperCase();
  const ALLOWED_STARTS = ['SELECT', 'WITH', 'EXPLAIN', 'SHOW', 'DESCRIBE', 'DESC'];
  if (!ALLOWED_STARTS.includes(firstWord)) {
    return {
      ok: false,
      reason: `Only SELECT, WITH, EXPLAIN, SHOW, and DESCRIBE statements are allowed. Got: ${firstWord ?? '(empty)'}.`,
    };
  }

  // --- Step D: blocklist — reject dangerous keywords anywhere in the bare SQL ---
  for (const kw of BLOCKED_KEYWORDS) {
    // Multi-word phrases like "INTO OUTFILE" need a simple includes after normalising spaces
    const normStripped = stripped.replace(/\s+/g, ' ').toUpperCase();
    const normKw = kw.toUpperCase();

    let found = false;
    if (kw.includes(' ')) {
      // Multi-word phrase: check as substring (already case-normalised)
      found = normStripped.includes(normKw);
    } else {
      found = containsKeyword(stripped, kw);
    }

    if (found) {
      return { ok: false, reason: `Query contains a blocked keyword: ${kw}.` };
    }
  }

  // Return the cleaned sql (trailing semicolon removed) for the caller to use
  return { ok: true, sql };
}

// ---------------------------------------------------------------------------
// 5. Sandbox Validator (for INSERT / UPDATE / DELETE demo execution)
//    Blocks DDL, grants, multi-statements, sleeps, file io
// ---------------------------------------------------------------------------
const SANDBOX_BLOCKED_KEYWORDS = [
  'DROP',
  'ALTER',
  'TRUNCATE',
  'CREATE',
  'GRANT',
  'REVOKE',
  'RENAME',
  'LOAD_FILE',
  'INTO OUTFILE',
  'INTO DUMPFILE',
  'SLEEP',
  'PG_SLEEP',
  'BENCHMARK',
  'SHUTDOWN',
  'COMMIT',
  'ROLLBACK',
  'SAVEPOINT',
];

export function validateSandboxSql(raw) {
  if (typeof raw !== 'string' || raw.trim() === '') {
    return { ok: false, reason: 'Query is empty.' };
  }

  let sql = raw.trim();
  if (sql.endsWith(';')) sql = sql.slice(0, -1).trimEnd();

  const stripped = stripCommentsAndLiterals(sql);
  if (stripped.includes(';')) {
    return { ok: false, reason: 'Multiple statements are not allowed in sandbox mode.' };
  }

  const firstWord = stripped.trimStart().split(/\s+/)[0]?.toUpperCase();
  const ALLOWED_SANDBOX_STARTS = ['INSERT', 'UPDATE', 'DELETE'];
  if (!ALLOWED_SANDBOX_STARTS.includes(firstWord)) {
    return {
      ok: false,
      reason: `Sandbox mode only accepts INSERT, UPDATE, or DELETE statements. Got: ${firstWord ?? '(empty)'}.`,
    };
  }

  for (const kw of SANDBOX_BLOCKED_KEYWORDS) {
    const normStripped = stripped.replace(/\s+/g, ' ').toUpperCase();
    const normKw = kw.toUpperCase();
    let found = false;
    if (kw.includes(' ')) {
      found = normStripped.includes(normKw);
    } else {
      found = containsKeyword(stripped, kw);
    }

    if (found) {
      return { ok: false, reason: `Sandbox mode contains a blocked keyword: ${kw}.` };
    }
  }

  return { ok: true, sql };
}
