USE esports_management;

-- Adds scheduled participants for databases created before Phase 4, using tournament registrations.
CREATE TABLE IF NOT EXISTS Match_Teams (
  match_id BIGINT UNSIGNED NOT NULL,
  team_id BIGINT UNSIGNED NOT NULL,
  slot_number TINYINT UNSIGNED NOT NULL,
  PRIMARY KEY (match_id, team_id),
  CONSTRAINT fk_match_teams_match FOREIGN KEY (match_id) REFERENCES Matches(match_id) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT fk_match_teams_team FOREIGN KEY (team_id) REFERENCES Teams(team_id) ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT uq_match_teams_slot UNIQUE (match_id, slot_number),
  CONSTRAINT chk_match_teams_slot CHECK (slot_number IN (1, 2)),
  INDEX idx_match_teams_team (team_id)
) ENGINE=InnoDB;

-- Assigns a repeatable pair from each tournament's registered teams for older seeded match rows.
INSERT IGNORE INTO Match_Teams (match_id, team_id, slot_number)
WITH ranked_teams AS (
  SELECT tournament_id, team_id,
         ROW_NUMBER() OVER (PARTITION BY tournament_id ORDER BY team_id) - 1 AS team_index,
         COUNT(*) OVER (PARTITION BY tournament_id) AS team_count
  FROM Tournament_Teams
)
SELECT m.match_id, a.team_id, 1
FROM Matches AS m JOIN ranked_teams AS a ON a.tournament_id = m.tournament_id
WHERE a.team_count >= 2 AND a.team_index = (m.match_number - 1) % a.team_count
UNION ALL
SELECT m.match_id, b.team_id, 2
FROM Matches AS m JOIN ranked_teams AS b ON b.tournament_id = m.tournament_id
WHERE b.team_count >= 2 AND b.team_index = m.match_number % b.team_count;

-- Recalculate points from prior winning result rows so an earlier Phase 2 seed gets the leaderboard totals.
UPDATE Teams AS te
LEFT JOIN (
  SELECT team_id, COUNT(*) * 3 AS earned_points
  FROM Match_Results WHERE is_winner = TRUE GROUP BY team_id
) AS wins ON wins.team_id = te.team_id
SET te.points = COALESCE(wins.earned_points, 0);
