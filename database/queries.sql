USE esports_management;

-- 1. Basic join: list teams with their game and coach.
SELECT te.team_id, te.name AS team_name, g.name AS game_name, c.full_name AS coach
FROM Teams AS te JOIN Games AS g ON g.game_id = te.game_id
LEFT JOIN Coaches AS c ON c.coach_id = te.coach_id
ORDER BY g.name, te.name;

-- 2. One-to-many join: tournaments with venue details.
SELECT t.name, g.name AS game_name, v.name AS venue, v.city, t.start_date, t.status
FROM Tournaments AS t JOIN Games AS g ON g.game_id = t.game_id
JOIN Venues AS v ON v.venue_id = t.venue_id
ORDER BY t.start_date;

-- 3. Many-to-many join: registered teams for each tournament.
SELECT t.name AS tournament, te.name AS team, tt.seed_number
FROM Tournament_Teams AS tt JOIN Tournaments AS t ON t.tournament_id = tt.tournament_id
JOIN Teams AS te ON te.team_id = tt.team_id
ORDER BY t.tournament_id, tt.seed_number;

-- 4. GROUP BY aggregate: roster size per team, including teams with no players.
SELECT te.team_id, te.name, COUNT(tm.player_id) AS roster_size
FROM Teams AS te LEFT JOIN Team_Members AS tm ON tm.team_id = te.team_id AND tm.leave_date IS NULL
GROUP BY te.team_id, te.name ORDER BY roster_size DESC;

-- 5. HAVING: only teams with at least four active roster members.
SELECT te.name, COUNT(tm.player_id) AS active_players
FROM Teams AS te JOIN Team_Members AS tm ON tm.team_id = te.team_id
WHERE tm.leave_date IS NULL GROUP BY te.team_id, te.name
HAVING COUNT(tm.player_id) >= 4;

-- 6. Aggregate: total sponsorship by tournament.
SELECT t.name, COALESCE(SUM(ts.amount), 0) AS sponsorship_total
FROM Tournaments AS t LEFT JOIN Tournament_Sponsors AS ts ON ts.tournament_id = t.tournament_id
GROUP BY t.tournament_id, t.name ORDER BY sponsorship_total DESC;

-- 7. Subquery: teams whose points exceed their own game's average.
SELECT te.name, g.name AS game_name, te.points
FROM Teams AS te JOIN Games AS g ON g.game_id = te.game_id
WHERE te.points > (SELECT AVG(te2.points) FROM Teams AS te2 WHERE te2.game_id = te.game_id);

-- 8. Correlated subquery: latest match scheduled for each tournament.
SELECT t.name, m.match_id, m.scheduled_at
FROM Tournaments AS t JOIN Matches AS m ON m.tournament_id = t.tournament_id
WHERE m.scheduled_at = (SELECT MAX(m2.scheduled_at) FROM Matches AS m2 WHERE m2.tournament_id = t.tournament_id);

-- 9. Teams use the view's deterministic sequential rank within each game.
SELECT game_name, game_rank AS points_rank, team_name, points
FROM v_team_leaderboard ORDER BY game_name, game_rank;

-- 10. Window function: rank tournament standings from completed match results.
SELECT tournament_name, team_name, wins, score_for, standing
FROM v_tournament_standings ORDER BY tournament_id, standing;

-- 11. Player-level view: players with at least one completed team match.
SELECT gamer_tag, matches_played, team_wins, team_score_total
FROM v_player_stats WHERE matches_played > 0 ORDER BY team_wins DESC, team_score_total DESC;

-- 12. Match results with tournament, game, team, and score.
SELECT t.name AS tournament, m.round_number, m.match_number, te.name AS team,
       mr.score, mr.is_winner
FROM Match_Results AS mr JOIN Matches AS m ON m.match_id = mr.match_id
JOIN Tournaments AS t ON t.tournament_id = m.tournament_id
JOIN Teams AS te ON te.team_id = mr.team_id
ORDER BY t.tournament_id, m.round_number, m.match_number;

-- 13. Subquery: sponsors funding at least one tournament above the average sponsorship amount.
SELECT s.name, SUM(ts.amount) AS total_funding
FROM Sponsors AS s JOIN Tournament_Sponsors AS ts ON ts.sponsor_id = s.sponsor_id
GROUP BY s.sponsor_id, s.name
HAVING SUM(ts.amount) > (SELECT AVG(amount) FROM Tournament_Sponsors);

-- 14. Conditional aggregate: completed, scheduled, and live matches per tournament.
SELECT t.name,
       SUM(m.status = 'completed') AS completed_matches,
       SUM(m.status = 'scheduled') AS scheduled_matches,
       SUM(m.status = 'live') AS live_matches
FROM Tournaments AS t LEFT JOIN Matches AS m ON m.tournament_id = t.tournament_id
GROUP BY t.tournament_id, t.name;

-- 15. Outer join anti-match: registered teams that have not appeared in any match.
SELECT t.name AS tournament, te.name AS team
FROM Tournament_Teams AS tt JOIN Tournaments AS t ON t.tournament_id = tt.tournament_id
JOIN Teams AS te ON te.team_id = tt.team_id
WHERE NOT EXISTS (
  SELECT 1 FROM Matches AS m JOIN Match_Teams AS mt ON mt.match_id = m.match_id
  WHERE m.tournament_id = tt.tournament_id AND mt.team_id = tt.team_id
);

-- 16. Aggregate: prize money by tournament and placement.
SELECT t.name, p.placement, p.amount, te.name AS team_recipient, pl.gamer_tag AS player_recipient
FROM Prizes AS p JOIN Tournaments AS t ON t.tournament_id = p.tournament_id
LEFT JOIN Teams AS te ON te.team_id = p.team_id
LEFT JOIN Players AS pl ON pl.player_id = p.player_id
ORDER BY t.tournament_id, p.placement;

-- 17. Window function: number each team's matches in chronological order.
SELECT t.name AS tournament, te.name AS team, m.match_id, m.scheduled_at,
       ROW_NUMBER() OVER (PARTITION BY t.tournament_id, te.team_id ORDER BY m.scheduled_at) AS team_match_number
FROM Match_Teams AS mt JOIN Matches AS m ON m.match_id = mt.match_id
JOIN Tournaments AS t ON t.tournament_id = m.tournament_id
JOIN Teams AS te ON te.team_id = mt.team_id;

-- 18. EXPLAIN A1/A2: compare the composite game/points index against a forced table scan for the same leaderboard query.
EXPLAIN SELECT team_id, name, points FROM Teams FORCE INDEX (idx_teams_game_points)
WHERE game_id = 1 ORDER BY points DESC LIMIT 10;
EXPLAIN SELECT team_id, name, points FROM Teams IGNORE INDEX (idx_teams_game_points)
WHERE game_id = 1 ORDER BY points DESC LIMIT 10;

-- 19. EXPLAIN B1/B2: compare the schedule index against a forced table scan for the same schedule query.
EXPLAIN SELECT match_id, tournament_id, scheduled_at FROM Matches FORCE INDEX (idx_matches_schedule)
WHERE status = 'scheduled' AND scheduled_at >= '2026-03-01 00:00:00'
ORDER BY scheduled_at LIMIT 20;
EXPLAIN SELECT match_id, tournament_id, scheduled_at FROM Matches IGNORE INDEX (idx_matches_schedule)
WHERE status = 'scheduled' AND scheduled_at >= '2026-03-01 00:00:00'
ORDER BY scheduled_at LIMIT 20;


-- 20. Dashboard aggregates: KPI values are calculated together in one SELECT snapshot.
SELECT
  (SELECT COUNT(*) FROM Teams) AS teams,
  (SELECT COUNT(*) FROM Players) AS players,
  (SELECT COUNT(*) FROM Tournaments) AS tournaments,
  (SELECT COUNT(*) FROM Matches WHERE status IN ('scheduled','live')) AS upcoming_matches,
  (SELECT COUNT(*) FROM Matches WHERE status = 'completed') AS completed_matches,
  (SELECT COALESCE(SUM(amount), 0) FROM Tournament_Sponsors) AS sponsorship_total;

-- 21. Demo query used by the Run Query page: leaderboard rows from the leaderboard view.
SELECT game_name, team_name, points, game_rank
FROM v_team_leaderboard ORDER BY game_name, game_rank;

-- 22. Demo query used by the Run Query page: top player aggregate rows.
SELECT gamer_tag, matches_played, team_wins, team_score_total
FROM v_player_stats ORDER BY team_wins DESC, team_score_total DESC LIMIT 25;

-- 23. Demo query used by the Run Query page: sponsorship totals per tournament.
SELECT t.name, COALESCE(SUM(ts.amount), 0) AS sponsorship_total
FROM Tournaments AS t LEFT JOIN Tournament_Sponsors AS ts ON ts.tournament_id = t.tournament_id
GROUP BY t.tournament_id, t.name ORDER BY sponsorship_total DESC;

-- 24. Demo query used by the Run Query page: completed and scheduled fixture counts.
SELECT t.name, SUM(m.status = 'completed') AS completed, SUM(m.status = 'scheduled') AS scheduled
FROM Tournaments AS t LEFT JOIN Matches AS m ON m.tournament_id = t.tournament_id
GROUP BY t.tournament_id, t.name ORDER BY t.start_date;
