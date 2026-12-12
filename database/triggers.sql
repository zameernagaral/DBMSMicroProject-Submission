USE esports_management;
DELIMITER $$

DROP TRIGGER IF EXISTS trg_match_results_points_after_insert$$
DROP TRIGGER IF EXISTS trg_team_members_no_two_active_teams_insert$$
DROP TRIGGER IF EXISTS trg_team_members_no_two_active_teams_update$$
DROP TRIGGER IF EXISTS trg_audit_delete_games$$
DROP TRIGGER IF EXISTS trg_audit_delete_players$$
DROP TRIGGER IF EXISTS trg_audit_delete_coaches$$
DROP TRIGGER IF EXISTS trg_audit_delete_teams$$
DROP TRIGGER IF EXISTS trg_audit_delete_team_members$$
DROP TRIGGER IF EXISTS trg_audit_delete_venues$$
DROP TRIGGER IF EXISTS trg_audit_delete_tournaments$$
DROP TRIGGER IF EXISTS trg_audit_delete_tournament_teams$$
DROP TRIGGER IF EXISTS trg_audit_delete_matches$$
DROP TRIGGER IF EXISTS trg_audit_delete_match_teams$$
DROP TRIGGER IF EXISTS trg_audit_delete_match_results$$
DROP TRIGGER IF EXISTS trg_audit_delete_sponsors$$
DROP TRIGGER IF EXISTS trg_audit_delete_tournament_sponsors$$
DROP TRIGGER IF EXISTS trg_audit_delete_prizes$$
DROP TRIGGER IF EXISTS trg_audit_delete_users$$

CREATE TRIGGER trg_match_results_points_after_insert
AFTER INSERT ON Match_Results
FOR EACH ROW
BEGIN
  -- Award three leaderboard points once, when a winning result row is inserted.
  IF NEW.is_winner = TRUE THEN
    UPDATE Teams SET points = points + 3 WHERE team_id = NEW.team_id;
  END IF;
END$$

CREATE TRIGGER trg_team_members_no_two_active_teams_insert
BEFORE INSERT ON Team_Members
FOR EACH ROW
BEGIN
  DECLARE v_active_count INT DEFAULT 0;
  DECLARE v_player_lock BIGINT UNSIGNED;
  IF NEW.leave_date IS NULL THEN
    SELECT player_id INTO v_player_lock FROM Players WHERE player_id = NEW.player_id FOR UPDATE;
    SELECT COUNT(*) INTO v_active_count FROM Team_Members
      WHERE player_id = NEW.player_id AND team_id <> NEW.team_id AND leave_date IS NULL;
    IF v_active_count > 0 THEN
      SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Player already has an active membership on another team';
    END IF;
  END IF;
END$$

CREATE TRIGGER trg_team_members_no_two_active_teams_update
BEFORE UPDATE ON Team_Members
FOR EACH ROW
BEGIN
  DECLARE v_active_count INT DEFAULT 0;
  DECLARE v_player_lock BIGINT UNSIGNED;
  IF NEW.leave_date IS NULL THEN
    SELECT player_id INTO v_player_lock FROM Players WHERE player_id = NEW.player_id FOR UPDATE;
    SELECT COUNT(*) INTO v_active_count FROM Team_Members
      WHERE player_id = NEW.player_id AND team_id <> NEW.team_id
        AND leave_date IS NULL AND team_member_id <> OLD.team_member_id;
    IF v_active_count > 0 THEN
      SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Player already has an active membership on another team';
    END IF;
  END IF;
END$$

-- Delete audit triggers: serialize removed row as JSON string using CONCAT (MySQL 5.5 compatible)
CREATE TRIGGER trg_audit_delete_games BEFORE DELETE ON Games FOR EACH ROW
BEGIN INSERT INTO Audit_Log (user_id, entity_name, entity_id, old_values) VALUES (@app_user_id, 'Games', OLD.game_id, CONCAT('{"game_id":', OLD.game_id, ',"name":"', REPLACE(OLD.name, '"', '\\"'), '","genre":"', REPLACE(OLD.genre, '"', '\\"'), '","publisher":"', REPLACE(OLD.publisher, '"', '\\"'), '"}')); END$$

CREATE TRIGGER trg_audit_delete_players BEFORE DELETE ON Players FOR EACH ROW
BEGIN INSERT INTO Audit_Log (user_id, entity_name, entity_id, old_values) VALUES (@app_user_id, 'Players', OLD.player_id, CONCAT('{"player_id":', OLD.player_id, ',"gamer_tag":"', REPLACE(OLD.gamer_tag, '"', '\\"'), '","email":"', REPLACE(OLD.email, '"', '\\"'), '","country":"', REPLACE(OLD.country, '"', '\\"'), '"}')); END$$

CREATE TRIGGER trg_audit_delete_coaches BEFORE DELETE ON Coaches FOR EACH ROW
BEGIN INSERT INTO Audit_Log (user_id, entity_name, entity_id, old_values) VALUES (@app_user_id, 'Coaches', OLD.coach_id, CONCAT('{"coach_id":', OLD.coach_id, ',"full_name":"', REPLACE(OLD.full_name, '"', '\\"'), '","email":"', REPLACE(OLD.email, '"', '\\"'), '"}')); END$$

CREATE TRIGGER trg_audit_delete_teams BEFORE DELETE ON Teams FOR EACH ROW
BEGIN INSERT INTO Audit_Log (user_id, entity_name, entity_id, old_values) VALUES (@app_user_id, 'Teams', OLD.team_id, CONCAT('{"team_id":', OLD.team_id, ',"name":"', REPLACE(OLD.name, '"', '\\"'), '","game_id":', OLD.game_id, ',"points":', OLD.points, '}')); END$$

CREATE TRIGGER trg_audit_delete_team_members BEFORE DELETE ON Team_Members FOR EACH ROW
BEGIN INSERT INTO Audit_Log (user_id, entity_name, entity_id, old_values) VALUES (@app_user_id, 'Team_Members', OLD.team_member_id, CONCAT('{"team_member_id":', OLD.team_member_id, ',"team_id":', OLD.team_id, ',"player_id":', OLD.player_id, ',"role":"', REPLACE(OLD.role, '"', '\\"'), '"}')); END$$

CREATE TRIGGER trg_audit_delete_venues BEFORE DELETE ON Venues FOR EACH ROW
BEGIN INSERT INTO Audit_Log (user_id, entity_name, entity_id, old_values) VALUES (@app_user_id, 'Venues', OLD.venue_id, CONCAT('{"venue_id":', OLD.venue_id, ',"name":"', REPLACE(OLD.name, '"', '\\"'), '","city":"', REPLACE(OLD.city, '"', '\\"'), '","country":"', REPLACE(OLD.country, '"', '\\"'), '"}')); END$$

CREATE TRIGGER trg_audit_delete_tournaments BEFORE DELETE ON Tournaments FOR EACH ROW
BEGIN INSERT INTO Audit_Log (user_id, entity_name, entity_id, old_values) VALUES (@app_user_id, 'Tournaments', OLD.tournament_id, CONCAT('{"tournament_id":', OLD.tournament_id, ',"name":"', REPLACE(OLD.name, '"', '\\"'), '","status":"', OLD.status, '"}')); END$$

CREATE TRIGGER trg_audit_delete_tournament_teams BEFORE DELETE ON Tournament_Teams FOR EACH ROW
BEGIN INSERT INTO Audit_Log (user_id, entity_name, entity_id, old_values) VALUES (@app_user_id, 'Tournament_Teams', OLD.tournament_id, CONCAT('{"tournament_id":', OLD.tournament_id, ',"team_id":', OLD.team_id, ',"seed_number":', IFNULL(OLD.seed_number, 'null'), '}')); END$$

CREATE TRIGGER trg_audit_delete_matches BEFORE DELETE ON Matches FOR EACH ROW
BEGIN INSERT INTO Audit_Log (user_id, entity_name, entity_id, old_values) VALUES (@app_user_id, 'Matches', OLD.match_id, CONCAT('{"match_id":', OLD.match_id, ',"tournament_id":', OLD.tournament_id, ',"status":"', OLD.status, '"}')); END$$

CREATE TRIGGER trg_audit_delete_match_teams BEFORE DELETE ON Match_Teams FOR EACH ROW
BEGIN INSERT INTO Audit_Log (user_id, entity_name, entity_id, old_values) VALUES (@app_user_id, 'Match_Teams', OLD.match_id, CONCAT('{"match_id":', OLD.match_id, ',"team_id":', OLD.team_id, ',"slot_number":', OLD.slot_number, '}')); END$$

CREATE TRIGGER trg_audit_delete_match_results BEFORE DELETE ON Match_Results FOR EACH ROW
BEGIN INSERT INTO Audit_Log (user_id, entity_name, entity_id, old_values) VALUES (@app_user_id, 'Match_Results', OLD.match_id, CONCAT('{"match_id":', OLD.match_id, ',"team_id":', OLD.team_id, ',"score":', OLD.score, ',"is_winner":', IF(OLD.is_winner, 'true', 'false'), '}')); END$$

CREATE TRIGGER trg_audit_delete_sponsors BEFORE DELETE ON Sponsors FOR EACH ROW
BEGIN INSERT INTO Audit_Log (user_id, entity_name, entity_id, old_values) VALUES (@app_user_id, 'Sponsors', OLD.sponsor_id, CONCAT('{"sponsor_id":', OLD.sponsor_id, ',"name":"', REPLACE(OLD.name, '"', '\\"'), '","contact_email":"', REPLACE(OLD.contact_email, '"', '\\"'), '"}')); END$$

CREATE TRIGGER trg_audit_delete_tournament_sponsors BEFORE DELETE ON Tournament_Sponsors FOR EACH ROW
BEGIN INSERT INTO Audit_Log (user_id, entity_name, entity_id, old_values) VALUES (@app_user_id, 'Tournament_Sponsors', OLD.tournament_id, CONCAT('{"tournament_id":', OLD.tournament_id, ',"sponsor_id":', OLD.sponsor_id, ',"amount":', OLD.amount, '}')); END$$

CREATE TRIGGER trg_audit_delete_prizes BEFORE DELETE ON Prizes FOR EACH ROW
BEGIN INSERT INTO Audit_Log (user_id, entity_name, entity_id, old_values) VALUES (@app_user_id, 'Prizes', OLD.prize_id, CONCAT('{"prize_id":', OLD.prize_id, ',"tournament_id":', OLD.tournament_id, ',"placement":', OLD.placement, ',"amount":', OLD.amount, '}')); END$$

CREATE TRIGGER trg_audit_delete_users BEFORE DELETE ON Users FOR EACH ROW
BEGIN INSERT INTO Audit_Log (user_id, entity_name, entity_id, old_values) VALUES (@app_user_id, 'Users', OLD.user_id, CONCAT('{"user_id":', OLD.user_id, ',"username":"', REPLACE(OLD.username, '"', '\\"'), '","email":"', REPLACE(OLD.email, '"', '\\"'), '","role":"', OLD.role, '"}')); END$$

DELIMITER ;
