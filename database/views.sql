USE esports_management;

-- game_rank: deterministic sequential rank within each game, emulated for MySQL 5.5 compatibility.
CREATE OR REPLACE VIEW v_team_leaderboard AS
SELECT t.team_id, t.name AS team_name, g.name AS game_name, t.region,
       t.points,
       (1 + (SELECT COUNT(*)
             FROM Teams AS t2
             WHERE t2.game_id = t.game_id
               AND (t2.points > t.points OR (t2.points = t.points AND (t2.name < t.name OR (t2.name = t.name AND t2.team_id < t.team_id)))))) AS game_rank
FROM Teams AS t
JOIN Games AS g ON g.game_id = t.game_id;

-- Membership dates attribute each team's completed match record to the players who were rostered then.
CREATE OR REPLACE VIEW v_player_stats AS
SELECT p.player_id, p.gamer_tag,
       COUNT(DISTINCT CASE WHEN m.match_id IS NOT NULL THEN mt.match_id END) AS matches_played,
       COUNT(DISTINCT CASE WHEN m.match_id IS NOT NULL AND mr.is_winner = TRUE THEN mt.match_id END) AS team_wins,
       COALESCE(SUM(CASE WHEN m.match_id IS NOT NULL THEN mr.score ELSE 0 END), 0) AS team_score_total
FROM Players AS p
LEFT JOIN Team_Members AS tm ON tm.player_id = p.player_id
LEFT JOIN Match_Teams AS mt ON mt.team_id = tm.team_id
LEFT JOIN Matches AS m ON m.match_id = mt.match_id AND m.status = 'completed'
  AND DATE(m.scheduled_at) >= tm.join_date
  AND (tm.leave_date IS NULL OR DATE(m.scheduled_at) <= tm.leave_date)
LEFT JOIN Match_Results AS mr ON mr.match_id = mt.match_id AND mr.team_id = mt.team_id
GROUP BY p.player_id, p.gamer_tag;

-- Standings count only completed match results.
-- `standing` is computed by the application layer (analytics route) for MySQL 5.5 compatibility.
CREATE OR REPLACE VIEW v_tournament_standings AS
SELECT
  t.tournament_id,
  t.name AS tournament_name,
  tm.team_id,
  te.name AS team_name,
  COUNT(mr.match_id) AS matches_played,
  SUM(CASE WHEN mr.is_winner = TRUE THEN 1 ELSE 0 END) AS wins,
  SUM(CASE WHEN mr.is_winner = FALSE THEN 1 ELSE 0 END) AS losses,
  COALESCE(SUM(mr.score), 0) AS score_for
FROM Tournaments AS t
JOIN Tournament_Teams AS tm ON tm.tournament_id = t.tournament_id
JOIN Teams AS te ON te.team_id = tm.team_id
LEFT JOIN Matches AS m ON m.tournament_id = t.tournament_id AND m.status = 'completed'
LEFT JOIN Match_Results AS mr ON mr.match_id = m.match_id AND mr.team_id = te.team_id
GROUP BY t.tournament_id, t.name, tm.team_id, te.name;
