import { Router } from "express";
import { z } from "zod";
import { transaction, httpError } from "../config/transaction.js";
import { authenticate, requireAdmin } from "../middleware/auth.js";
import { enqueue } from "./automation-runner.js";

const router = Router();

const wrap = (fn) => (req, res, next) =>
  Promise.resolve()
    .then(() => fn(req, res))
    .catch(next);

function parse(schema, value) {
  const parsed = schema.safeParse(value);
  if (!parsed.success) {
    throw httpError(
      400,
      parsed.error.issues
        .map((issue) => `${issue.path.join(".") || "input"} ${issue.message}`)
        .join("; "),
    );
  }
  return parsed.data;
}

const idParamSchema = z.coerce.number().int().positive();

const overviewQuerySchema = z.object({
  status: z
    .enum(["all", "pending", "approved", "rejected", "cancelled"])
    .default("all"),
  cursor: z.coerce.number().int().positive().optional(),
  limit: z.coerce.number().int().min(1).max(50).default(20),
});

const createRequestSchema = z.strictObject({
  tournamentId: z.number().int().positive(),
  teamId: z.number().int().positive(),
  playerId: z.number().int().positive(),
  action: z.enum(["add", "remove"]),
  proposedRole: z.string().trim().min(1).max(40).default("Player"),
  note: z.string().trim().max(280).default(""),
});

const reviewSchema = z.strictObject({
  decision: z.enum(["approved", "rejected"]),
  reviewNote: z.string().trim().max(280).default(""),
});

const lockSchema = z.strictObject({
  locked: z.boolean(),
  lockReason: z.string().trim().max(240).default(""),
});

router.use(authenticate, (_req, res, next) => {
  res.set("Cache-Control", "no-store");
  next();
});

async function withActor(req, work) {
  return transaction(async (client) => {
    await client.query("SELECT set_config('arena.user_id', $1, true)", [
      String(req.user.userId),
    ]);
    await client.query("SELECT set_config('arena.role', $1, true)", [
      req.user.role,
    ]);
    return work(client);
  });
}

async function assertAdminInTx(client, userId) {
  const result = await client.query(
    "SELECT 1 FROM users WHERE user_id = $1 AND role = 'admin' FOR SHARE",
    [userId],
  );
  if (!result.rowCount) throw httpError(403, "Admin role required.");
}

const REQUEST_SELECT = `
  SELECT r.request_id, r.tournament_id, t.name AS tournament_name,
         r.team_id, tm.name AS team_name,
         r.player_id, p.gamer_tag,
         r.requested_by, u.username AS requester_username,
         r.action, r.proposed_role, r.note, r.status,
         r.reviewed_by, rv.username AS reviewer_username,
         r.review_note, r.reviewed_at, r.created_at
  FROM roster_transfer_requests r
  JOIN tournaments t ON t.tournament_id = r.tournament_id
  JOIN teams tm ON tm.team_id = r.team_id
  JOIN players p ON p.player_id = r.player_id
  JOIN users u ON u.user_id = r.requested_by
  LEFT JOIN users rv ON rv.user_id = r.reviewed_by
`;

async function fetchJoinedRequest(client, requestId) {
  const { rows } = await client.query(
    `${REQUEST_SELECT} WHERE r.request_id = $1 AND r.deleted_at IS NULL`,
    [requestId],
  );
  return rows[0] ?? null;
}

router.get(
  "/overview",
  wrap(async (req, res) => {
    const query = parse(overviewQuerySchema, req.query ?? {});
    const data = await withActor(req, async (client) => {
      const result = await client.query(
        `
        SELECT
          (
            SELECT COALESCE(json_agg(t_row), '[]'::json)
            FROM (
              SELECT t.tournament_id, t.name, g.name AS game_name, t.start_date, t.end_date, t.status,
                     COALESCE(rl.locked, false) AS locked,
                     COALESCE(rl.lock_reason, '') AS lock_reason,
                     rl.locked_at
              FROM tournaments t
              JOIN games g ON g.game_id = t.game_id
              LEFT JOIN roster_locks rl ON rl.tournament_id = t.tournament_id
              ORDER BY t.start_date DESC, t.tournament_id DESC
            ) t_row
          ) AS tournaments,
          (
            SELECT COALESCE(json_agg(tm_row), '[]'::json)
            FROM (
              SELECT t.team_id, t.name, g.name AS game_name, t.region,
                     COALESCE((
                       SELECT json_agg(m_row ORDER BY m_row.join_date ASC, m_row.team_member_id ASC)
                       FROM (
                         SELECT tm.team_member_id, tm.team_id, tm.player_id, p.gamer_tag, p.country, tm.role, tm.join_date
                         FROM team_members tm
                         JOIN players p ON p.player_id = tm.player_id
                         WHERE tm.team_id = t.team_id AND tm.leave_date IS NULL
                       ) m_row
                     ), '[]'::json) AS active_members
              FROM teams t
              JOIN games g ON g.game_id = t.game_id
              ORDER BY t.name ASC
            ) tm_row
          ) AS teams,
          (
            SELECT COALESCE(json_agg(p_row), '[]'::json)
            FROM (
              SELECT player_id, gamer_tag, country
              FROM players
              ORDER BY gamer_tag ASC
            ) p_row
          ) AS players,
          (
            SELECT COALESCE(json_agg(r_row), '[]'::json)
            FROM (
              ${REQUEST_SELECT}
              WHERE r.deleted_at IS NULL
                AND ($1::text = 'admin' OR r.requested_by = $2::bigint)
                AND ($3::text = 'all' OR r.status = $3)
                AND ($4::bigint IS NULL OR r.request_id < $4)
              ORDER BY r.request_id DESC
              LIMIT $5
            ) r_row
          ) AS requests
        `,
        [
          req.user.role,
          req.user.userId,
          query.status,
          query.cursor ?? null,
          query.limit + 1,
        ],
      );

      const row = result.rows[0];
      const teams = (row.teams ?? []).map((team) => ({
        ...team,
        active_count: (team.active_members ?? []).length,
      }));
      const rawRequests = row.requests ?? [];
      const hasMore = rawRequests.length > query.limit;
      const requests = hasMore
        ? rawRequests.slice(0, query.limit)
        : rawRequests;
      const nextCursor = hasMore
        ? Number(requests[requests.length - 1].request_id)
        : null;

      return {
        tournaments: row.tournaments ?? [],
        teams,
        players: row.players ?? [],
        requests,
        nextCursor,
      };
    });

    res.json(data);
  }),
);

router.post(
  "/requests",
  wrap(async (req, res) => {
    const body = parse(createRequestSchema, req.body ?? {});
    const proposedRole = body.action === "remove" ? "Removal" : body.proposedRole;

    const created = await withActor(req, async (client) => {
      const tournamentRes = await client.query(
        `
        SELECT t.tournament_id, t.status, COALESCE(rl.locked, false) AS locked
        FROM tournaments t
        LEFT JOIN roster_locks rl ON rl.tournament_id = t.tournament_id
        WHERE t.tournament_id = $1
        FOR UPDATE OF t
        `,
        [body.tournamentId],
      );
      const tournament = tournamentRes.rows[0];
      if (!tournament) throw httpError(404, "Tournament not found.");
      if (["completed", "cancelled"].includes(tournament.status)) {
        throw httpError(
          409,
          "Transfers are closed for completed or cancelled tournaments.",
        );
      }
      if (tournament.locked) {
        throw httpError(409, "Roster is locked for this tournament.");
      }

      const [teamRes, playerRes] = await Promise.all([
        client.query("SELECT team_id FROM teams WHERE team_id = $1", [
          body.teamId,
        ]),
        client.query("SELECT player_id FROM players WHERE player_id = $1", [
          body.playerId,
        ]),
      ]);
      if (!teamRes.rowCount) throw httpError(404, "Team not found.");
      if (!playerRes.rowCount) throw httpError(404, "Player not found.");

      const activeRes = await client.query(
        `
        SELECT team_member_id
        FROM team_members
        WHERE team_id = $1 AND player_id = $2 AND leave_date IS NULL
        FOR SHARE
        `,
        [body.teamId, body.playerId],
      );
      const isActive = activeRes.rowCount > 0;
      if (body.action === "add" && isActive) {
        throw httpError(409, "Player is already on this team's active roster.");
      }
      if (body.action === "remove" && !isActive) {
        throw httpError(409, "Player is not currently active on this team.");
      }

      let insertedId;
      try {
        const insertRes = await client.query(
          `
          INSERT INTO roster_transfer_requests
            (tournament_id, team_id, player_id, requested_by, action, proposed_role, note)
          VALUES ($1, $2, $3, $4, $5, $6, $7)
          RETURNING request_id
          `,
          [
            body.tournamentId,
            body.teamId,
            body.playerId,
            req.user.userId,
            body.action,
            proposedRole,
            body.note,
          ],
        );
        insertedId = insertRes.rows[0].request_id;
      } catch (error) {
        if (error.code === "23505") {
          throw httpError(
            409,
            "A pending transfer request already exists for this player and team.",
          );
        }
        throw error;
      }

      await enqueue(client, "roster.requested", {
        subject: `${body.action}:${body.teamId}:${body.playerId}`,
      });

      return fetchJoinedRequest(client, insertedId);
    });

    res.status(201).json(created);
  }),
);

router.post(
  "/requests/:id/cancel",
  wrap(async (req, res) => {
    const requestId = parse(idParamSchema, req.params.id);

    const updated = await withActor(req, async (client) => {
      const existingRes = await client.query(
        `
        SELECT request_id, requested_by, status
        FROM roster_transfer_requests
        WHERE request_id = $1 AND deleted_at IS NULL
        FOR UPDATE
        `,
        [requestId],
      );
      const existing = existingRes.rows[0];
      if (!existing) throw httpError(404, "Transfer request not found.");

      if (
        req.user.role !== "admin" &&
        Number(existing.requested_by) !== Number(req.user.userId)
      ) {
        throw httpError(403, "You can only cancel your own transfer requests.");
      }
      if (existing.status !== "pending") {
        throw httpError(409, "Only pending requests can be cancelled.");
      }

      await client.query(
        `
        UPDATE roster_transfer_requests
        SET status = 'cancelled'
        WHERE request_id = $1
        `,
        [requestId],
      );

      return fetchJoinedRequest(client, requestId);
    });

    res.json(updated);
  }),
);

router.post(
  "/requests/:id/review",
  requireAdmin,
  wrap(async (req, res) => {
    const requestId = parse(idParamSchema, req.params.id);
    const body = parse(reviewSchema, req.body ?? {});

    const updated = await withActor(req, async (client) => {
      await client.query("SELECT pg_advisory_xact_lock(63122526)");
      await assertAdminInTx(client, req.user.userId);

      const existingRes = await client.query(
        `
        SELECT request_id, tournament_id, team_id, player_id, action, proposed_role, status
        FROM roster_transfer_requests
        WHERE request_id = $1 AND deleted_at IS NULL
        FOR UPDATE
        `,
        [requestId],
      );
      const existing = existingRes.rows[0];
      if (!existing) throw httpError(404, "Transfer request not found.");
      if (existing.status !== "pending") {
        throw httpError(409, "Only pending requests can be reviewed.");
      }

      if (body.decision === "approved") {
        const lockRes = await client.query(
          `
          SELECT COALESCE(rl.locked, false) AS locked
          FROM tournaments t
          LEFT JOIN roster_locks rl ON rl.tournament_id = t.tournament_id
          WHERE t.tournament_id = $1
          FOR UPDATE OF t
          `,
          [existing.tournament_id],
        );
        if (lockRes.rows[0]?.locked) {
          throw httpError(
            409,
            "Unlock the tournament roster before approving transfers.",
          );
        }

        if (existing.action === "add") {
          const activeCheck = await client.query(
            `
            SELECT team_member_id
            FROM team_members
            WHERE team_id = $1 AND player_id = $2 AND leave_date IS NULL
            FOR UPDATE
            `,
            [existing.team_id, existing.player_id],
          );
          if (activeCheck.rowCount > 0) {
            throw httpError(
              409,
              "Player is already active on this team's roster.",
            );
          }
          await client.query(
            `
            INSERT INTO team_members (team_id, player_id, join_date, role)
            VALUES ($1, $2, CURRENT_DATE, $3)
            `,
            [existing.team_id, existing.player_id, existing.proposed_role],
          );
        } else {
          const removeRes = await client.query(
            `
            UPDATE team_members
            SET leave_date = CURRENT_DATE
            WHERE team_id = $1 AND player_id = $2 AND leave_date IS NULL
            `,
            [existing.team_id, existing.player_id],
          );
          if (!removeRes.rowCount) {
            throw httpError(
              409,
              "Player is no longer active on this team's roster.",
            );
          }
        }
      }

      await client.query(
        `
        UPDATE roster_transfer_requests
        SET status = $1,
            reviewed_by = $2,
            review_note = $3,
            reviewed_at = now()
        WHERE request_id = $4
        `,
        [body.decision, req.user.userId, body.reviewNote, requestId],
      );

      await client.query(
        "INSERT INTO admin_audit(actor_id, operation, target) VALUES ($1, $2, $3)",
        [req.user.userId, "POST", `/rosters/requests/${requestId}/review`],
      );

      await enqueue(client, "roster.resolved", {
        subject: `${body.decision}:${requestId}`,
      });

      return fetchJoinedRequest(client, requestId);
    });

    res.json(updated);
  }),
);

router.put(
  "/locks/:tournamentId",
  requireAdmin,
  wrap(async (req, res) => {
    const tournamentId = parse(idParamSchema, req.params.tournamentId);
    const body = parse(lockSchema, req.body ?? {});

    const updated = await withActor(req, async (client) => {
      await client.query("SELECT pg_advisory_xact_lock(63122526)");
      await assertAdminInTx(client, req.user.userId);

      const tournamentRes = await client.query(
        "SELECT tournament_id, name FROM tournaments WHERE tournament_id = $1",
        [tournamentId],
      );
      if (!tournamentRes.rowCount) {
        throw httpError(404, "Tournament not found.");
      }

      const lockRes = await client.query(
        `
        INSERT INTO roster_locks (tournament_id, locked, lock_reason, locked_by, locked_at, updated_at)
        VALUES ($1, $2, $3, $4, CASE WHEN $2 THEN now() ELSE NULL END, now())
        ON CONFLICT (tournament_id) DO UPDATE
        SET locked = EXCLUDED.locked,
            lock_reason = EXCLUDED.lock_reason,
            locked_by = EXCLUDED.locked_by,
            locked_at = CASE WHEN EXCLUDED.locked THEN now() ELSE NULL END,
            updated_at = now()
        RETURNING tournament_id, locked, lock_reason, locked_by, locked_at, updated_at
        `,
        [tournamentId, body.locked, body.lockReason, req.user.userId],
      );

      await client.query(
        "INSERT INTO admin_audit(actor_id, operation, target) VALUES ($1, $2, $3)",
        [req.user.userId, "PUT", `/rosters/locks/${tournamentId}`],
      );

      await enqueue(client, "roster.lock_changed", {
        subject: `${tournamentId}:${body.locked ? "locked" : "unlocked"}`,
      });

      return lockRes.rows[0];
    });

    res.json(updated);
  }),
);

export default router;
