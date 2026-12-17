/**
 * src/routes/query.routes.js
 *
 * Custom Query feature — Phase 1 backend routes.
 *
 * All routes are admin-only (authenticate + requireAdmin).
 * Rate limited to 30 req/min per user (applied in server.js).
 *
 * Endpoints:
 *  POST  /api/query/execute  — run a validated SELECT
 *  POST  /api/query/explain  — EXPLAIN a validated SELECT
 *  GET   /api/query/schema   — tables + columns from INFORMATION_SCHEMA
 *  GET   /api/query/history  — last 50 query_log rows for the current user
 */

import { Router } from "express";
import pool from "../config/db.js"; // admin pool (for query_log writes)
import { readonlyPool, sandboxPool } from "../config/readonlyDb.js";
import { authenticate, requireAdmin } from "../middleware/auth.js";
import { validateSql, validateSandboxSql } from "../utils/sqlValidator.js";

const router = Router();

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

const ROW_CAP = 500;

/** Write a row to Query_Log. Never throws — log failures are non-fatal. */
async function logQuery(
  userId,
  queryText,
  status,
  { rowsReturned, execTimeMs, errorMessage } = {},
) {
  try {
    await pool.execute(
      `INSERT INTO Query_Log (user_id, query_text, status, rows_returned, exec_time_ms, error_message)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [
        userId,
        typeof queryText === "string" ? queryText.slice(0, 65535) : "",
        status,
        rowsReturned ?? null,
        execTimeMs ?? null,
        errorMessage?.slice(0, 500) ?? null,
      ],
    );
  } catch (e) {
    console.error("[query_log] Failed to write audit row:", e.message);
  }
}

/**
 * Run a single validated SQL string inside a READ ONLY transaction
 * with a 5-second max execution time.
 *
 * Returns { fields, rows } on success.
 * Throws on error (caller handles + logs).
 */
async function runReadOnly(sql, cap = false) {
  const conn = readonlyPool ? await readonlyPool.connect() : await pool.connect();
  try {
    await conn.query("BEGIN READ ONLY");
    await conn.query("SET LOCAL statement_timeout = '5s'");
    // Use an outer limit for SELECT/CTE results. The extended protocol also
    // rejects multiple statements even if validation misses a delimiter.
    const isSelect = /^(SELECT|WITH)\b/i.test(sql.trimStart());
    const text = cap && isSelect ? `SELECT * FROM (\n${sql}\n) AS arena_result LIMIT ${ROW_CAP + 1}` : sql;
    return await conn.query({ text, queryMode: "extended" });
  } finally {
    try {
      await conn.query("ROLLBACK");
      conn.release();
    } catch (error) {
      conn.release(error);
    }
  }
}

// ---------------------------------------------------------------------------
// POST /api/query/execute
// ---------------------------------------------------------------------------
router.post("/execute", authenticate, requireAdmin, async (req, res) => {
  const rawSql = req.body?.sql;

  // Validate
  const validation = validateSql(rawSql);
  if (!validation.ok) {
    await logQuery(req.user.userId, rawSql ?? "", "blocked", {
      errorMessage: validation.reason,
    });
    return res.status(400).json({ error: validation.reason });
  }

  const cleanSql = validation.sql;
  const t0 = Date.now();

  try {
    const { rows, fields } = await runReadOnly(cleanSql, true);
    const execTimeMs = Date.now() - t0;

    // Cap results
    const truncated = rows.length > ROW_CAP;
    const cappedRows = truncated ? rows.slice(0, ROW_CAP) : rows;

    // Build column list from field metadata
    const columns = (fields || []).map((f) => f.name);

    await logQuery(req.user.userId, cleanSql, "success", {
      rowsReturned: cappedRows.length,
      execTimeMs,
    });

    return res.json({
      columns,
      rows: cappedRows,
      rowCount: cappedRows.length,
      truncated,
      execTimeMs,
    });
  } catch (err) {
    const execTimeMs = Date.now() - t0;
    const errorMessage = err.sqlMessage || err.message || "Unknown error";
    await logQuery(req.user.userId, cleanSql, "error", {
      execTimeMs,
      errorMessage,
    });

    // Never leak stack traces — only the database error message and code
    return res.status(400).json({
      error: errorMessage,
      sqlCode: err.code || null,
    });
  }
});

// ---------------------------------------------------------------------------
// POST /api/query/sandbox
// Runs validated single DML inside an explicit transaction that ALWAYS rolls back.
router.post("/sandbox", authenticate, requireAdmin, async (req, res) => {
  const validation = validateSandboxSql(req.body?.sql);
  if (!validation.ok) return res.status(400).json({ error: validation.reason });
  let conn;
  const started = Date.now();
  try {
    conn = sandboxPool ? await sandboxPool.connect() : await pool.connect();
    await conn.query("BEGIN");
    await conn.query("SET LOCAL statement_timeout = '5s'");
    await conn.query("SELECT set_config('app.current_user_id', $1, true)", [String(req.user.userId)]);
    const beforeAudit = await conn.query("SELECT COALESCE(MAX(audit_id), 0) AS max_id FROM Audit_Log");
    const lastAuditId = Number(beforeAudit.rows[0]?.max_id ?? 0);
    const { rowCount } = await conn.query({ text: validation.sql, queryMode: "extended" });
    const afterAudit = await conn.query(
      `SELECT action, entity_name, entity_id, old_values::text AS old_values
       FROM Audit_Log
       WHERE audit_id > $1
       ORDER BY audit_id ASC
       LIMIT 20`,
      [lastAuditId],
    );
    await conn.query("ROLLBACK");
    res.json({
      success: true,
      sandbox: true,
      affectedRows: rowCount ?? 0,
      changedRows: rowCount ?? 0,
      insertId: 0,
      triggerEffects: afterAudit.rows,
      execTimeMs: Date.now() - started,
      message: "Transaction rolled back successfully. Zero live rows were modified.",
    });
  } catch (error) {
    res.status(400).json({ error: error.message, sqlCode: error.code ?? null, sandbox: true });
  } finally {
    if (conn) {
      try {
        await conn.query("ROLLBACK");
        conn.release();
      } catch (error) {
        conn.release(error);
      }
    }
  }
});

// ---------------------------------------------------------------------------
// POST /api/query/explain
// ---------------------------------------------------------------------------
function flattenPgPlan(node, out = []) {
  if (!node || typeof node !== "object") return out;
  const notes = [];
  if (node["Startup Cost"] !== undefined && node["Total Cost"] !== undefined) {
    notes.push(`cost=${node["Startup Cost"]}..${node["Total Cost"]}`);
  }
  if (node["Index Cond"]) notes.push(`Index Cond: ${node["Index Cond"]}`);
  if (node["Filter"]) notes.push(`Filter: ${node["Filter"]}`);
  if (node["Hash Cond"]) notes.push(`Hash Cond: ${node["Hash Cond"]}`);
  if (node["Merge Cond"]) notes.push(`Merge Cond: ${node["Merge Cond"]}`);
  if (Array.isArray(node["Sort Key"]) && node["Sort Key"].length) {
    notes.push(`Sort Key: ${node["Sort Key"].join(", ")}`);
  }
  out.push({
    table: node["Relation Name"] ?? node["Alias"] ?? node["Node Type"] ?? "—",
    type: node["Node Type"] ?? "—",
    rows: node["Plan Rows"] ?? 0,
    key: node["Index Name"] ?? null,
    Extra: notes.join(" · ") || "—",
  });
  if (Array.isArray(node.Plans)) {
    for (const child of node.Plans) flattenPgPlan(child, out);
  }
  return out;
}

router.post("/explain", authenticate, requireAdmin, async (req, res) => {
  const validation = validateSql(req.body?.sql);
  if (!validation.ok) return res.status(400).json({ error: validation.reason });
  const selectSql = validation.sql.replace(/^EXPLAIN\s+(?:\([^)]*\)\s+)?/i, "").trim();
  if (!/^(SELECT|WITH)\b/i.test(selectSql)) {
    return res.status(400).json({ error: "Enter a SELECT or WITH query to explain." });
  }
  try {
    const [jsonPlan, textPlan] = await Promise.all([
      runReadOnly(`EXPLAIN (FORMAT JSON) ${selectSql}`),
      runReadOnly(`EXPLAIN ${selectSql}`),
    ]);
    const parsed = jsonPlan.rows[0]?.["QUERY PLAN"];
    const rootPlan = Array.isArray(parsed) ? parsed[0]?.Plan : null;
    const rows = rootPlan ? flattenPgPlan(rootPlan) : [];
    const tree = textPlan.rows.map((r) => r["QUERY PLAN"]).filter(Boolean).join("\n");
    res.json({
      classic: { columns: ["table", "type", "rows", "key", "Extra"], rows },
      tree: tree || null,
    });
  } catch (error) {
    res.status(400).json({ error: error.message, sqlCode: error.code ?? null });
  }
});

router.get("/schema", authenticate, requireAdmin, async (_req, res) => {
  try {
    const { rows } = await runReadOnly(`
      SELECT c.table_name, c.column_name, c.data_type, c.is_nullable, c.column_default, c.is_identity,
             coalesce(indexes.is_pk, false) AS is_pk, coalesce(indexes.is_unique, false) AS is_unique,
             coalesce(indexes.is_indexed, false) AS is_indexed, fk.table_name AS fk_table, fk.column_name AS fk_column
      FROM information_schema.columns c
      JOIN pg_namespace n ON n.nspname = c.table_schema
      JOIN pg_class t ON t.relnamespace = n.oid AND t.relname = c.table_name
      JOIN pg_attribute a ON a.attrelid = t.oid AND a.attname = c.column_name
      LEFT JOIN LATERAL (
        SELECT bool_or(i.indisprimary) AS is_pk,
               bool_or(i.indisunique AND i.indnkeyatts = 1) AS is_unique,
               count(*) > 0 AS is_indexed
        FROM pg_index i WHERE i.indrelid = t.oid AND a.attnum = ANY(i.indkey)
      ) indexes ON true
      LEFT JOIN LATERAL (
        SELECT remote_table.relname AS table_name, remote_column.attname AS column_name
        FROM pg_constraint f
        CROSS JOIN LATERAL unnest(f.conkey, f.confkey) AS k(local_attnum, remote_attnum)
        JOIN pg_class remote_table ON remote_table.oid = f.confrelid
        JOIN pg_attribute remote_column ON remote_column.attrelid = f.confrelid AND remote_column.attnum = k.remote_attnum
        WHERE f.contype = 'f' AND f.conrelid = t.oid AND k.local_attnum = a.attnum
        ORDER BY f.oid LIMIT 1
      ) fk ON true
      WHERE c.table_schema = 'public'
      ORDER BY c.table_name, c.ordinal_position`);
    const tables = new Map();
    for (const row of rows) {
      if (!tables.has(row.table_name)) tables.set(row.table_name, { name: row.table_name, columns: [] });
      tables.get(row.table_name).columns.push({
        name: row.column_name, type: row.data_type, nullable: row.is_nullable === "YES",
        default: row.column_default, autoIncr: row.is_identity === "YES",
        isPK: row.is_pk, isUnique: row.is_unique, isIndexed: row.is_indexed,
        fkTable: row.fk_table, fkColumn: row.fk_column,
      });
    }
    res.json({ tables: [...tables.values()] });
  } catch {
    res.status(500).json({ error: "Failed to fetch schema." });
  }
});

// ---------------------------------------------------------------------------
// GET /api/query/history
// ---------------------------------------------------------------------------
router.get("/history", authenticate, requireAdmin, async (req, res) => {
  try {
    const [rows] = await pool.execute(
      `SELECT log_id, query_text, status, rows_returned, exec_time_ms, error_message, executed_at
       FROM Query_Log
       WHERE user_id = ?
       ORDER BY executed_at DESC
       LIMIT 50`,
      [req.user.userId],
    );
    return res.json({ history: rows });
  } catch (err) {
    return res.status(500).json({ error: "Failed to fetch query history." });
  }
});

// ---------------------------------------------------------------------------
// GET  /api/query/saved        — list all saved queries for current user
// POST /api/query/saved        — save a new query  { name, sql }
// PUT  /api/query/saved/:id    — rename or update sql  { name?, sql? }
// DELETE /api/query/saved/:id  — delete a saved query
// ---------------------------------------------------------------------------
router.get("/saved", authenticate, requireAdmin, async (req, res) => {
  try {
    const [rows] = await pool.execute(
      `SELECT saved_id, name, query_text, created_at
       FROM Saved_Queries
       WHERE user_id = ?
       ORDER BY created_at DESC`,
      [req.user.userId],
    );
    return res.json({ saved: rows });
  } catch (err) {
    return res.status(500).json({ error: "Failed to fetch saved queries." });
  }
});

router.post("/saved", authenticate, requireAdmin, async (req, res) => {
  const { name, sql: queryText } = req.body ?? {};
  if (typeof name !== "string" || !name.trim())
    return res.status(400).json({ error: "name is required." });
  if (typeof queryText !== "string" || !queryText.trim())
    return res.status(400).json({ error: "sql is required." });

  // Validate before saving (don't store obviously invalid SQL)
  const v = validateSql(queryText);
  if (!v.ok) return res.status(400).json({ error: v.reason });

  try {
    const [result] = await pool.execute(
      `INSERT INTO Saved_Queries (user_id, name, query_text) VALUES (?, ?, ?) RETURNING saved_id AS id`,
      [
        req.user.userId,
        name.trim().slice(0, 120),
        queryText.trim().slice(0, 65535),
      ],
    );
    return res
      .status(201)
      .json({ saved_id: result.insertId, name: name.trim() });
  } catch (err) {
    if (err.code === "23505") {
      return res
        .status(409)
        .json({ error: `A saved query named "${name}" already exists.` });
    }
    return res.status(500).json({ error: "Failed to save query." });
  }
});

router.put("/saved/:id", authenticate, requireAdmin, async (req, res) => {
  const id = Number(req.params.id);
  if (!id) return res.status(400).json({ error: "Invalid id." });

  const { name, sql: queryText } = req.body ?? {};
  if (!name?.trim() && !queryText?.trim()) {
    return res
      .status(400)
      .json({ error: "Provide at least name or sql to update." });
  }

  if (queryText) {
    const v = validateSql(queryText);
    if (!v.ok) return res.status(400).json({ error: v.reason });
  }

  try {
    // Build dynamic SET clause (only update provided fields)
    const fields = [];
    const params = [];
    if (name?.trim()) {
      fields.push("name = ?");
      params.push(name.trim().slice(0, 120));
    }
    if (queryText?.trim()) {
      fields.push("query_text = ?");
      params.push(queryText.trim().slice(0, 65535));
    }
    params.push(id, req.user.userId);

    const [result] = await pool.execute(
      `UPDATE Saved_Queries SET ${fields.join(", ")} WHERE saved_id = ? AND user_id = ?`,
      params,
    );
    if (result.affectedRows === 0)
      return res.status(404).json({ error: "Saved query not found." });
    return res.json({ ok: true });
  } catch (err) {
    if (err.code === "23505") {
      return res
        .status(409)
        .json({ error: `A saved query with that name already exists.` });
    }
    return res.status(500).json({ error: "Failed to update saved query." });
  }
});

router.delete("/saved/:id", authenticate, requireAdmin, async (req, res) => {
  const id = Number(req.params.id);
  if (!id) return res.status(400).json({ error: "Invalid id." });

  try {
    const [result] = await pool.execute(
      `DELETE FROM Saved_Queries WHERE saved_id = ? AND user_id = ?`,
      [id, req.user.userId],
    );
    if (result.affectedRows === 0)
      return res.status(404).json({ error: "Saved query not found." });
    return res.json({ ok: true });
  } catch (err) {
    return res.status(500).json({ error: "Failed to delete saved query." });
  }
});

export default router;
