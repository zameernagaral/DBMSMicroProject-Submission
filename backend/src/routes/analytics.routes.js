import { Router } from "express";
import pool from "../config/db.js";
import { authenticate } from "../middleware/auth.js";

const router = Router();
router.use(authenticate);

// Only these relations and columns can be selected or filtered by the record browser.
// User values are always bound as parameters; identifiers are selected from this map.
const computedLeaderboard = `(SELECT t.team_id, t.name AS team_name, g.name AS game_name, t.region, t.points,
  COALESCE(stats.matches_played, 0) AS matches_played,
  COALESCE(stats.wins, 0) AS wins,
  COALESCE(stats.losses, 0) AS losses,
  CASE WHEN COALESCE(stats.matches_played, 0) = 0 THEN 0
    ELSE ROUND(stats.wins * 100.0 / stats.matches_played, 1) END AS win_rate,
  (1 + (SELECT COUNT(*) FROM Teams t2 WHERE t2.game_id = t.game_id
    AND (t2.points > t.points OR (t2.points = t.points AND (t2.name < t.name OR (t2.name = t.name AND t2.team_id < t.team_id)))))) AS game_rank
  FROM Teams t JOIN Games g ON g.game_id = t.game_id
  LEFT JOIN (SELECT mr.team_id, COUNT(*) AS matches_played,
    SUM(CASE WHEN mr.is_winner = TRUE THEN 1 ELSE 0 END) AS wins,
    SUM(CASE WHEN mr.is_winner = FALSE THEN 1 ELSE 0 END) AS losses
    FROM Match_Results mr JOIN Matches m ON m.match_id = mr.match_id
    WHERE m.status = 'completed' GROUP BY mr.team_id) stats ON stats.team_id = t.team_id) AS ranked_teams`;
const recordSets = {
  teams: {
    relation: "Teams",
    key: "team_id",
    filters: ["name", "game_id", "coach_id", "region", "points"],
    sorts: ["name", "points", "region"],
  },
  players: {
    relation: "Players",
    key: "player_id",
    filters: ["gamer_tag", "email", "date_of_birth", "country"],
    sorts: ["gamer_tag", "country"],
  },
  tournaments: {
    relation: "Tournaments",
    key: "tournament_id",
    filters: [
      "game_id",
      "venue_id",
      "name",
      "start_date",
      "end_date",
      "status",
    ],
    sorts: ["name", "start_date", "prize_pool"],
  },
  matches: {
    relation: "Matches",
    key: "match_id",
    filters: [
      "tournament_id",
      "venue_id",
      "round_number",
      "match_number",
      "scheduled_at",
      "status",
    ],
    sorts: ["scheduled_at", "round_number", "match_number"],
  },
  sponsors: {
    relation: "Sponsors",
    key: "sponsor_id",
    filters: ["name", "contact_email", "website"],
    sorts: ["name", "contact_email"],
  },
  tournament_sponsors: {
    relation: "Tournament_Sponsors",
    key: "tournament_id",
    filters: ["tournament_id", "sponsor_id", "amount", "agreement_date"],
    sorts: ["amount", "agreement_date"],
  },
  games: {
    relation: "Games",
    key: "game_id",
    filters: ["name", "genre", "publisher"],
    sorts: ["name", "genre"],
  },
  coaches: {
    relation: "Coaches",
    key: "coach_id",
    filters: ["full_name"],
    sorts: ["full_name"],
  },
  team_members: {
    relation: "Team_Members",
    key: "team_member_id",
    filters: ["team_id", "player_id", "join_date", "leave_date", "role"],
    sorts: ["join_date", "role"],
  },
  venues: {
    relation: "Venues",
    key: "venue_id",
    filters: ["name", "city", "country", "capacity"],
    sorts: ["name", "city"],
  },
  tournament_teams: {
    relation: "Tournament_Teams",
    key: "tournament_id",
    filters: ["tournament_id", "team_id", "registered_at", "seed_number"],
    sorts: ["seed_number", "registered_at"],
  },
  match_teams: {
    relation: "Match_Teams",
    key: "match_id",
    filters: ["match_id", "team_id", "slot_number"],
    sorts: ["slot_number"],
  },
  match_results: {
    relation: "Match_Results",
    key: "match_id",
    filters: ["match_id", "team_id", "is_winner", "score"],
    sorts: ["score"],
  },
  prizes: {
    relation: "Prizes",
    key: "prize_id",
    filters: ["tournament_id", "team_id", "player_id", "placement"],
    sorts: ["placement", "amount"],
  },
  v_team_leaderboard: {
    relation: computedLeaderboard,
    key: "team_id",
    filters: ["team_name", "game_name", "region", "points", "game_rank"],
    sorts: ["game_rank", "points", "team_name"],
  },
  v_player_stats: {
    relation: "v_player_stats",
    key: "player_id",
    filters: ["gamer_tag", "matches_played", "team_wins", "team_score_total"],
    sorts: ["team_wins", "matches_played", "team_score_total"],
  },
  v_tournament_standings: {
    relation: "v_tournament_standings",
    key: "team_id",
    filters: [
      "tournament_id",
      "team_name",
      "matches_played",
      "wins",
      "losses",
      "score_for",
    ],
    sorts: ["wins", "losses", "score_for"],
  },
};

router.get("/records", (req, res) => {
  res.json({
    datasets: Object.entries(recordSets).map(([key, value]) => ({
      key,
      filters: value.filters,
      sorts: value.sorts,
      keyField: value.key,
    })),
  });
});

router.get("/records/:dataset/filters/:field", async (req, res, next) => {
  const config = recordSets[req.params.dataset];
  const field = req.params.field;
  if (!config || !config.filters.includes(field))
    return res
      .status(400)
      .json({ error: "Filter is not available for this dataset." });
  try {
    const [rows] = await pool.execute(
      `SELECT DISTINCT "${field}" AS value FROM ${config.relation} WHERE "${field}" IS NOT NULL ORDER BY "${field}" LIMIT 200`,
    );
    res.json({ values: rows.map((row) => row.value) });
  } catch (err) {
    next(err);
  }
});

function prepareRecordQuery(config, filters, requestedSort) {
  if (
    !Array.isArray(filters) ||
    filters.some(
      (item) =>
        !item ||
        !config.filters.includes(item.field) ||
        (typeof item.value !== "string" && typeof item.value !== "number"),
    )
  ) {
    return { error: "One or more filters are not available for this dataset." };
  }
  const sort = String(requestedSort || config.key).replace(/_(asc|desc)$/i, "");
  const direction = /_desc$/i.test(String(requestedSort || ""))
    ? "DESC"
    : "ASC";
  if (sort !== config.key && !config.sorts.includes(sort))
    return { error: "Sort is not available for this dataset." };
  const where = filters.length
    ? ` WHERE ${filters.map((item) => `"${item.field}" = ?`).join(" AND ")}`
    : "";
  return {
    sql: `SELECT * FROM ${config.relation}${where} ORDER BY "${sort}" ${direction}, "${config.key}" ASC LIMIT 100`,
    parameters: filters.map((item) => item.value),
  };
}

router.get("/records/:dataset/preview", (req, res) => {
  const config = recordSets[req.params.dataset];
  if (!config)
    return res.status(404).json({ error: "Unknown record dataset." });
  let filters = [];
  try {
    filters = req.query.filters ? JSON.parse(req.query.filters) : [];
  } catch {
    return res.status(400).json({ error: "Filters must be valid JSON." });
  }
  const query = prepareRecordQuery(config, filters, req.query.sort);
  if (query.error) return res.status(400).json({ error: query.error });
  res.json(query);
});

router.get("/records/:dataset", async (req, res, next) => {
  const config = recordSets[req.params.dataset];
  if (!config)
    return res.status(404).json({ error: "Unknown record dataset." });
  let filters = [];
  try {
    filters = req.query.filters ? JSON.parse(req.query.filters) : [];
  } catch {
    return res.status(400).json({ error: "Filters must be valid JSON." });
  }
  const query = prepareRecordQuery(config, filters, req.query.sort);
  if (query.error) return res.status(400).json({ error: query.error });
  try {
    const [rows] = await pool.execute(query.sql, query.parameters);
    res.json({ rows, sql: query.sql, filters, parameters: query.parameters });
  } catch (err) {
    next(err);
  }
});

router.get("/dashboard", async (req, res, next) => {
  try {
    // Aggregate cards are fetched in one statement to keep the dashboard snapshot consistent.
    const [rows] = await pool.execute(`
      SELECT
        (SELECT COUNT(*) FROM Teams) AS teams,
        (SELECT COUNT(*) FROM Players) AS players,
        (SELECT COUNT(*) FROM Tournaments) AS tournaments,
        (SELECT COUNT(*) FROM Matches WHERE status IN ('scheduled','live')) AS upcoming_matches,
        (SELECT COUNT(*) FROM Matches WHERE status = 'completed') AS completed_matches,
        (SELECT COALESCE(SUM(amount), 0) FROM Tournament_Sponsors) AS sponsorship_total
    `);
    res.json(rows[0]);
  } catch (err) {
    next(err);
  }
});

router.get("/standings/:tournamentId", async (req, res, next) => {
  try {
    // The view centralizes tournament ranking rules so all clients see the same standings.
    const [rows] = await pool.execute(
      "SELECT * FROM v_tournament_standings WHERE tournament_id = ? ORDER BY wins DESC, score_for DESC, team_name",
      [req.params.tournamentId],
    );
    // Assign standings in JS (RANK-style: ties get the same number, next rank skips)
    let standing = 1;
    const ranked = rows.map((row, i) => {
      if (
        i > 0 &&
        (row.wins !== rows[i - 1].wins ||
          row.score_for !== rows[i - 1].score_for)
      ) {
        standing = i + 1;
      }
      return { ...row, standing };
    });
    res.json(ranked);
  } catch (err) {
    next(err);
  }
});

const leaderboardSql = `SELECT * FROM ${computedLeaderboard}`;

router.get("/leaderboard", async (req, res, next) => {
  try {
    const game =
      typeof req.query.game === "string" && req.query.game !== "all"
        ? req.query.game
        : null;
    const sql = `${leaderboardSql}${game ? " WHERE game_name = ?" : ""} ORDER BY game_name, game_rank, team_name`;
    const [rows] = await pool.execute(sql, game ? [game] : []);
    res.json({ rows, sql });
  } catch (err) {
    next(err);
  }
});

const demos = {
  leaderboard: {
    title: "Team leaderboard",
    sql: `${leaderboardSql} ORDER BY game_name, game_rank, team_name`,
    run: () =>
      pool.execute(
        `${leaderboardSql} ORDER BY game_name, game_rank, team_name`,
      ),
  },
  player_stats: {
    title: "Player stats",
    sql: "SELECT gamer_tag, matches_played, team_wins, team_score_total FROM v_player_stats ORDER BY team_wins DESC, team_score_total DESC LIMIT 25",
    run: () =>
      pool.execute(
        "SELECT gamer_tag, matches_played, team_wins, team_score_total FROM v_player_stats ORDER BY team_wins DESC, team_score_total DESC LIMIT 25",
      ),
  },
  sponsor_totals: {
    title: "Tournament sponsorship totals",
    sql: "SELECT t.name, COALESCE(SUM(ts.amount), 0) AS sponsorship_total FROM Tournaments t LEFT JOIN Tournament_Sponsors ts ON ts.tournament_id = t.tournament_id GROUP BY t.tournament_id, t.name ORDER BY sponsorship_total DESC",
    run: () =>
      pool.execute(
        "SELECT t.name, COALESCE(SUM(ts.amount), 0) AS sponsorship_total FROM Tournaments t LEFT JOIN Tournament_Sponsors ts ON ts.tournament_id = t.tournament_id GROUP BY t.tournament_id, t.name ORDER BY sponsorship_total DESC",
      ),
  },
  match_summary: {
    title: "Match summary by tournament",
    sql: "SELECT t.name, COUNT(*) FILTER (WHERE m.status = 'completed') AS completed, COUNT(*) FILTER (WHERE m.status = 'scheduled') AS scheduled FROM Tournaments t LEFT JOIN Matches m ON m.tournament_id = t.tournament_id GROUP BY t.tournament_id, t.name, t.start_date ORDER BY t.start_date",
    run: () =>
      pool.execute(
        "SELECT t.name, COUNT(*) FILTER (WHERE m.status = 'completed') AS completed, COUNT(*) FILTER (WHERE m.status = 'scheduled') AS scheduled FROM Tournaments t LEFT JOIN Matches m ON m.tournament_id = t.tournament_id GROUP BY t.tournament_id, t.name, t.start_date ORDER BY t.start_date",
      ),
  },
};

router.get("/queries", (req, res) => {
  res.json(
    Object.entries(demos).map(([key, query]) => ({
      key,
      title: query.title,
      sql: query.sql,
    })),
  );
});

router.get("/queries/:key", async (req, res, next) => {
  const query = demos[req.params.key];
  if (!query) return res.status(404).json({ error: "Unknown demo query." });
  try {
    const [rows] = await query.run();
    res.json({ key: req.params.key, title: query.title, sql: query.sql, rows });
  } catch (err) {
    next(err);
  }
});

export default router;
