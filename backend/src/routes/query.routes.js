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
import readonlyPool from "../config/readonlyDb.js"; // read-only pool (for user queries)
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
        queryText.slice(0, 65535),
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
async function runReadOnly(sql) {
  const conn = await readonlyPool.getConnection();
  try {
    try {
      await conn.query("SET SESSION MAX_EXECUTION_TIME = 5000");
    } catch {}
    await conn.query("START TRANSACTION");
    const [rows, fields] = await conn.query(sql);
    await conn.query("ROLLBACK");
    return { rows, fields };
  } catch (err) {
    try {
      await conn.query("ROLLBACK");
    } catch {}
    throw err;
  } finally {
    conn.release();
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
    await logQuery(req.user.user_id, rawSql ?? "", "blocked", {
      errorMessage: validation.reason,
    });
    return res.status(400).json({ error: validation.reason });
  }

  const cleanSql = validation.sql;
  const t0 = Date.now();

  try {
    const { rows, fields } = await runReadOnly(cleanSql);
    const execTimeMs = Date.now() - t0;

    // Cap results
    const truncated = rows.length > ROW_CAP;
    const cappedRows = truncated ? rows.slice(0, ROW_CAP) : rows;

    // Build column list from field metadata
    const columns = (fields || []).map((f) => f.name);

    await logQuery(req.user.user_id, cleanSql, "success", {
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
    await logQuery(req.user.user_id, cleanSql, "error", {
      execTimeMs,
      errorMessage,
    });

    // Never leak stack traces — only MySQL message + code
    return res.status(400).json({
      error: errorMessage,
      sqlCode: err.code || null,
    });
  }
});

// ---------------------------------------------------------------------------
// POST /api/query/sandbox
// Runs INSERT / UPDATE / DELETE on write-capable pool inside a transaction,
// captures affected rows, inspects trigger changes (e.g. Audit_Log), and
// ALWAYS rolls back so live data remains untouched.
// ---------------------------------------------------------------------------
router.post("/sandbox", authenticate, requireAdmin, async (req, res) => {
  const rawSql = req.body?.sql;

  const validation = validateSandboxSql(rawSql);
  if (!validation.ok) {
    await logQuery(req.user.user_id, rawSql ?? "", "blocked", {
      errorMessage: validation.reason,
    });
    return res.status(400).json({ error: validation.reason });
  }

  const cleanSql = validation.sql;
  const t0 = Date.now();
  const conn = await pool.getConnection();

  try {
    await conn.query("START TRANSACTION");

    // Snapshot audit log count before execution to detect triggers
    let preAuditCount = 0;
    try {
      const [cRows] = await conn.query("SELECT COUNT(*) AS c FROM Audit_Log");
      preAuditCount = cRows[0]?.c || 0;
    } catch {}

    const [mutationResult] = await conn.query(cleanSql);

    // Check if new Audit_Log records were created by any delete triggers
    let triggerEffects = [];
    try {
      const [recentAudit] = await conn.query(
        "SELECT * FROM Audit_Log ORDER BY audit_id DESC LIMIT 5",
      );
      const [cRowsAfter] = await conn.query(
        "SELECT COUNT(*) AS c FROM Audit_Log",
      );
      const postAuditCount = cRowsAfter[0]?.c || 0;
      if (postAuditCount > preAuditCount) {
        triggerEffects = recentAudit.slice(0, postAuditCount - preAuditCount);
      }
    } catch {}

    // ALWAYS rollback in sandbox mode
    await conn.query("ROLLBACK");
    const execTimeMs = Date.now() - t0;

    const affectedRows = mutationResult?.affectedRows ?? 0;
    const changedRows = mutationResult?.changedRows ?? affectedRows;
    const insertId = mutationResult?.insertId ?? 0;

    await logQuery(req.user.user_id, `[SANDBOX] ${cleanSql}`, "success", {
      rowsReturned: affectedRows,
      execTimeMs,
    });

    return res.json({
      success: true,
      sandbox: true,
      affectedRows,
      changedRows,
      insertId,
      triggerEffects,
      execTimeMs,
      message:
        "Transaction rolled back successfully. No permanent changes made.",
    });
  } catch (err) {
    try {
      await conn.query("ROLLBACK");
    } catch {}
    const execTimeMs = Date.now() - t0;
    const errorMessage = err.sqlMessage || err.message || "Unknown error";
    await logQuery(req.user.user_id, `[SANDBOX] ${cleanSql}`, "error", {
      execTimeMs,
      errorMessage,
    });

    return res.status(400).json({
      error: errorMessage,
      sqlCode: err.code || null,
      sandbox: true,
    });
  } finally {
    conn.release();
  }
});

// ---------------------------------------------------------------------------
// POST /api/query/explain
// ---------------------------------------------------------------------------
router.post("/explain", authenticate, requireAdmin, async (req, res) => {
  const rawSql = req.body?.sql;

  const validation = validateSql(rawSql);
  if (!validation.ok) {
    return res.status(400).json({ error: validation.reason });
  }

  const cleanSql = validation.sql;

  // Reject EXPLAIN of EXPLAIN (infinite recursion guard)
  const upper = cleanSql.trimStart().toUpperCase();
  const isAlreadyExplain =
    upper.startsWith("EXPLAIN") ||
    upper.startsWith("SHOW") ||
    upper.startsWith("DESCRIBE");
  const targetSql = isAlreadyExplain ? cleanSql : `EXPLAIN ${cleanSql}`;

  try {
    // Classic EXPLAIN
    const conn = await readonlyPool.getConnection();
    let classicPlan, treePlan;
    try {
      try {
        await conn.query("SET SESSION MAX_EXECUTION_TIME = 5000");
      } catch {}
      await conn.query("START TRANSACTION");

      const [classicRows, classicFields] = await conn.query(targetSql);
      classicPlan = {
        columns: (classicFields || []).map((f) => f.name),
        rows: classicRows,
      };

      // EXPLAIN FORMAT=TREE (MySQL 8.0.16+). Best-effort — ignore if unsupported.
      if (!isAlreadyExplain) {
        try {
          const [treeRows] = await conn.query(
            `EXPLAIN FORMAT=TREE ${cleanSql}`,
          );
          treePlan = treeRows[0]?.EXPLAIN ?? null;
        } catch {
          treePlan = null; // older MySQL or unsupported statement type
        }
      }

      await conn.query("ROLLBACK");
    } finally {
      conn.release();
    }

    return res.json({ classic: classicPlan, tree: treePlan });
  } catch (err) {
    return res.status(400).json({
      error: err.sqlMessage || err.message,
      sqlCode: err.code || null,
    });
  }
});

// ---------------------------------------------------------------------------
// GET /api/query/schema
// ---------------------------------------------------------------------------
router.get("/schema", authenticate, requireAdmin, async (req, res) => {
  const dbName = process.env.DB_NAME || "esports_management";

  try {
    const [cols] = await pool.execute(
      `SELECT
         c.TABLE_NAME      AS tableName,
         c.COLUMN_NAME     AS columnName,
         c.COLUMN_TYPE     AS columnType,
         c.IS_NULLABLE     AS isNullable,
         c.COLUMN_DEFAULT  AS columnDefault,
         c.COLUMN_KEY      AS columnKey,   -- PRI / UNI / MUL
         c.EXTRA           AS extra,
         kcu.REFERENCED_TABLE_NAME   AS fkTable,
         kcu.REFERENCED_COLUMN_NAME  AS fkColumn
       FROM INFORMATION_SCHEMA.COLUMNS c
       LEFT JOIN INFORMATION_SCHEMA.KEY_COLUMN_USAGE kcu
         ON  kcu.TABLE_SCHEMA   = c.TABLE_SCHEMA
         AND kcu.TABLE_NAME     = c.TABLE_NAME
         AND kcu.COLUMN_NAME    = c.COLUMN_NAME
         AND kcu.REFERENCED_TABLE_NAME IS NOT NULL
       WHERE c.TABLE_SCHEMA = ?
       ORDER BY c.TABLE_NAME, c.ORDINAL_POSITION`,
      [dbName],
    );

    // Group by table
    const tables = {};
    for (const row of cols) {
      if (!tables[row.tableName])
        tables[row.tableName] = { name: row.tableName, columns: [] };
      tables[row.tableName].columns.push({
        name: row.columnName,
        type: row.columnType,
        nullable: row.isNullable === "YES",
        default: row.columnDefault,
        isPK: row.columnKey === "PRI",
        isUnique: row.columnKey === "UNI",
        isIndexed: ["MUL", "UNI", "PRI"].includes(row.columnKey),
        autoIncr: row.extra?.includes("auto_increment") ?? false,
        fkTable: row.fkTable || null,
        fkColumn: row.fkColumn || null,
      });
    }

    return res.json({ tables: Object.values(tables) });
  } catch (err) {
    return res.status(500).json({ error: "Failed to fetch schema." });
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
      [req.user.user_id],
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
      [req.user.user_id],
    );
    return res.json({ saved: rows });
  } catch (err) {
    return res.status(500).json({ error: "Failed to fetch saved queries." });
  }
});

router.post("/saved", authenticate, requireAdmin, async (req, res) => {
  const { name, sql: queryText } = req.body ?? {};
  if (!name?.trim())
    return res.status(400).json({ error: "name is required." });
  if (!queryText?.trim())
    return res.status(400).json({ error: "sql is required." });

  // Validate before saving (don't store obviously invalid SQL)
  const v = validateSql(queryText);
  if (!v.ok) return res.status(400).json({ error: v.reason });

  try {
    const [result] = await pool.execute(
      `INSERT INTO Saved_Queries (user_id, name, query_text) VALUES (?, ?, ?)`,
      [
        req.user.user_id,
        name.trim().slice(0, 120),
        queryText.trim().slice(0, 65535),
      ],
    );
    return res
      .status(201)
      .json({ saved_id: result.insertId, name: name.trim() });
  } catch (err) {
    if (err.code === "ER_DUP_ENTRY") {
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
    params.push(id, req.user.user_id);

    const [result] = await pool.execute(
      `UPDATE Saved_Queries SET ${fields.join(", ")} WHERE saved_id = ? AND user_id = ?`,
      params,
    );
    if (result.affectedRows === 0)
      return res.status(404).json({ error: "Saved query not found." });
    return res.json({ ok: true });
  } catch (err) {
    if (err.code === "ER_DUP_ENTRY") {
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
      [id, req.user.user_id],
    );
    if (result.affectedRows === 0)
      return res.status(404).json({ error: "Saved query not found." });
    return res.json({ ok: true });
  } catch (err) {
    return res.status(500).json({ error: "Failed to delete saved query." });
  }
});

export default router;
