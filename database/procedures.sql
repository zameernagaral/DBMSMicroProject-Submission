USE esports_management;
DELIMITER $$

DROP PROCEDURE IF EXISTS sp_register_team$$
DROP PROCEDURE IF EXISTS sp_schedule_match$$
DROP PROCEDURE IF EXISTS sp_record_result$$

CREATE PROCEDURE sp_register_team(
  IN p_tournament_id BIGINT UNSIGNED,
  IN p_team_id BIGINT UNSIGNED,
  IN p_seed_number SMALLINT UNSIGNED
)
BEGIN
  DECLARE v_status VARCHAR(20);
  DECLARE v_tournament_game BIGINT UNSIGNED;
  DECLARE v_team_game BIGINT UNSIGNED;
  SELECT status, game_id INTO v_status, v_tournament_game
    FROM Tournaments WHERE tournament_id = p_tournament_id;
  IF v_tournament_game IS NULL THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Tournament does not exist';
  END IF;
  SELECT game_id INTO v_team_game FROM Teams WHERE team_id = p_team_id;
  IF v_team_game IS NULL THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Team does not exist';
  END IF;
  IF v_status <> 'registration' THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Tournament is not open for registration';
  END IF;
  IF v_team_game <> v_tournament_game THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Team game does not match tournament game';
  END IF;
  -- The composite primary key also prevents registering the same team twice.
  INSERT INTO Tournament_Teams (tournament_id, team_id, seed_number)
  VALUES (p_tournament_id, p_team_id, p_seed_number);
END$$

CREATE PROCEDURE sp_schedule_match(
  IN p_tournament_id BIGINT UNSIGNED,
  IN p_venue_id BIGINT UNSIGNED,
  IN p_round_number SMALLINT UNSIGNED,
  IN p_match_number SMALLINT UNSIGNED,
  IN p_scheduled_at DATETIME,
  IN p_team_1 BIGINT UNSIGNED,
  IN p_team_2 BIGINT UNSIGNED
)
BEGIN
  DECLARE v_tournament_game BIGINT UNSIGNED;
  DECLARE v_game_1 BIGINT UNSIGNED;
  DECLARE v_game_2 BIGINT UNSIGNED;
  DECLARE v_reg_1 INT DEFAULT 0;
  DECLARE v_reg_2 INT DEFAULT 0;
  DECLARE v_match_id BIGINT UNSIGNED;
  SELECT game_id INTO v_tournament_game FROM Tournaments WHERE tournament_id = p_tournament_id;
  IF v_tournament_game IS NULL THEN SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Tournament does not exist'; END IF;
  IF p_team_1 = p_team_2 THEN SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'A match requires two different teams'; END IF;
  SELECT game_id INTO v_game_1 FROM Teams WHERE team_id = p_team_1;
  SELECT game_id INTO v_game_2 FROM Teams WHERE team_id = p_team_2;
  IF v_game_1 IS NULL OR v_game_2 IS NULL OR v_game_1 <> v_tournament_game OR v_game_2 <> v_tournament_game THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Both teams must belong to the tournament game';
  END IF;
  SELECT COUNT(*) INTO v_reg_1 FROM Tournament_Teams WHERE tournament_id = p_tournament_id AND team_id = p_team_1;
  SELECT COUNT(*) INTO v_reg_2 FROM Tournament_Teams WHERE tournament_id = p_tournament_id AND team_id = p_team_2;
  IF v_reg_1 = 0 OR v_reg_2 = 0 THEN SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Both teams must be registered'; END IF;
  INSERT INTO Matches (tournament_id, venue_id, round_number, match_number, scheduled_at)
    VALUES (p_tournament_id, p_venue_id, p_round_number, p_match_number, p_scheduled_at);
  SET v_match_id = LAST_INSERT_ID();
  INSERT INTO Match_Teams (match_id, team_id, slot_number)
    VALUES (v_match_id, p_team_1, 1), (v_match_id, p_team_2, 2);
  SELECT v_match_id AS match_id;
END$$

CREATE PROCEDURE sp_record_result(
  IN p_match_id BIGINT UNSIGNED,
  IN p_team_1 BIGINT UNSIGNED,
  IN p_score_1 INT UNSIGNED,
  IN p_team_2 BIGINT UNSIGNED,
  IN p_score_2 INT UNSIGNED
)
BEGIN
  DECLARE v_match_status VARCHAR(20);
  DECLARE v_team_1_count INT DEFAULT 0;
  DECLARE v_team_2_count INT DEFAULT 0;
  IF p_team_1 = p_team_2 THEN SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'A match requires two different teams'; END IF;
  SELECT status INTO v_match_status FROM Matches WHERE match_id = p_match_id;
  IF v_match_status IS NULL THEN SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Match does not exist'; END IF;
  IF v_match_status NOT IN ('scheduled', 'live') THEN SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Only scheduled or live matches can receive a result'; END IF;
  SELECT COUNT(*) INTO v_team_1_count FROM Match_Teams WHERE match_id = p_match_id AND team_id = p_team_1;
  SELECT COUNT(*) INTO v_team_2_count FROM Match_Teams WHERE match_id = p_match_id AND team_id = p_team_2;
  IF v_team_1_count = 0 OR v_team_2_count = 0 THEN SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Result teams must be scheduled for this match'; END IF;
  IF p_score_1 = p_score_2 THEN SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Tied scores are not supported'; END IF;
  -- Each inserted winner row fires the points trigger; the caller owns the encompassing transaction.
  INSERT INTO Match_Results (match_id, team_id, score, is_winner)
  VALUES (p_match_id, p_team_1, p_score_1, p_score_1 > p_score_2),
         (p_match_id, p_team_2, p_score_2, p_score_2 > p_score_1);
  UPDATE Matches SET status = 'completed' WHERE match_id = p_match_id;
END$$
DELIMITER ;
