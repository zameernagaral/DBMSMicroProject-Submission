-- Esports Management System schema -- compatible with MySQL 5.5+
CREATE DATABASE IF NOT EXISTS esports_management CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
USE esports_management;

CREATE TABLE Games (
  game_id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(100) NOT NULL UNIQUE,
  genre VARCHAR(60) NOT NULL,
  publisher VARCHAR(100) NOT NULL
) ENGINE=InnoDB;

CREATE TABLE Players (
  player_id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  gamer_tag VARCHAR(40) NOT NULL UNIQUE,
  email VARCHAR(191) NOT NULL UNIQUE,
  date_of_birth DATE NOT NULL,
  country VARCHAR(80) NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_players_country (country)
) ENGINE=InnoDB;

CREATE TABLE Coaches (
  coach_id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  full_name VARCHAR(120) NOT NULL,
  email VARCHAR(191) NOT NULL UNIQUE,
  phone VARCHAR(30)
) ENGINE=InnoDB;

CREATE TABLE Teams (
  team_id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  game_id BIGINT UNSIGNED NOT NULL,
  coach_id BIGINT UNSIGNED NULL,
  name VARCHAR(120) NOT NULL UNIQUE,
  region VARCHAR(80) NOT NULL,
  points INT UNSIGNED NOT NULL DEFAULT 0,
  CONSTRAINT fk_teams_game FOREIGN KEY (game_id) REFERENCES Games(game_id) ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT fk_teams_coach FOREIGN KEY (coach_id) REFERENCES Coaches(coach_id) ON DELETE SET NULL ON UPDATE CASCADE,
  INDEX idx_teams_game_points (game_id, points DESC),
  INDEX idx_teams_region (region)
) ENGINE=InnoDB;

CREATE TABLE Team_Members (
  team_member_id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  team_id BIGINT UNSIGNED NOT NULL,
  player_id BIGINT UNSIGNED NOT NULL,
  join_date DATE NOT NULL,
  leave_date DATE NULL,
  role VARCHAR(40) NOT NULL,
  CONSTRAINT fk_members_team FOREIGN KEY (team_id) REFERENCES Teams(team_id) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT fk_members_player FOREIGN KEY (player_id) REFERENCES Players(player_id) ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT chk_members_dates CHECK (leave_date IS NULL OR leave_date >= join_date),
  INDEX idx_members_team_active (team_id, leave_date),
  INDEX idx_members_player_dates (player_id, join_date, leave_date)
) ENGINE=InnoDB;

CREATE TABLE Venues (
  venue_id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(120) NOT NULL UNIQUE,
  city VARCHAR(100) NOT NULL,
  country VARCHAR(80) NOT NULL,
  capacity INT UNSIGNED NOT NULL,
  CONSTRAINT chk_venues_capacity CHECK (capacity > 0),
  INDEX idx_venues_city_country (city, country)
) ENGINE=InnoDB;

CREATE TABLE Tournaments (
  tournament_id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  game_id BIGINT UNSIGNED NOT NULL,
  venue_id BIGINT UNSIGNED NOT NULL,
  name VARCHAR(150) NOT NULL UNIQUE,
  start_date DATE NOT NULL,
  end_date DATE NOT NULL,
  prize_pool DECIMAL(12,2) NOT NULL DEFAULT 0,
  status ENUM('planned','registration','ongoing','completed','cancelled') NOT NULL DEFAULT 'planned',
  CONSTRAINT fk_tournaments_game FOREIGN KEY (game_id) REFERENCES Games(game_id) ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT fk_tournaments_venue FOREIGN KEY (venue_id) REFERENCES Venues(venue_id) ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT chk_tournaments_dates CHECK (end_date >= start_date),
  CONSTRAINT chk_tournaments_pool CHECK (prize_pool >= 0),
  INDEX idx_tournaments_game_status (game_id, status),
  INDEX idx_tournaments_dates (start_date, end_date)
) ENGINE=InnoDB;

CREATE TABLE Tournament_Teams (
    tournament_id BIGINT UNSIGNED NOT NULL,
    team_id BIGINT UNSIGNED NOT NULL,
    registered_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    seed_number SMALLINT UNSIGNED NULL,
    PRIMARY KEY (tournament_id, team_id),
    CONSTRAINT fk_tt_tournament FOREIGN KEY (tournament_id) REFERENCES Tournaments(tournament_id) ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT fk_tt_team FOREIGN KEY (team_id) REFERENCES Teams(team_id) ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT chk_tt_seed CHECK (seed_number IS NULL OR seed_number > 0),
    INDEX idx_tt_team (team_id)
) ENGINE=InnoDB;

CREATE TABLE Matches (
  match_id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  tournament_id BIGINT UNSIGNED NOT NULL,
  venue_id BIGINT UNSIGNED NULL,
  round_number SMALLINT UNSIGNED NOT NULL,
  match_number SMALLINT UNSIGNED NOT NULL,
  scheduled_at DATETIME NOT NULL,
  status ENUM('scheduled','live','completed','cancelled') NOT NULL DEFAULT 'scheduled',
  CONSTRAINT fk_matches_tournament FOREIGN KEY (tournament_id) REFERENCES Tournaments(tournament_id) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT fk_matches_venue FOREIGN KEY (venue_id) REFERENCES Venues(venue_id) ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT uq_matches_slot UNIQUE (tournament_id, round_number, match_number),
  CONSTRAINT chk_matches_round CHECK (round_number > 0),
  CONSTRAINT chk_matches_number CHECK (match_number > 0),
  INDEX idx_matches_schedule (scheduled_at, status),
  INDEX idx_matches_tournament_status (tournament_id, status)
) ENGINE=InnoDB;

CREATE TABLE Match_Teams (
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

CREATE TABLE Match_Results (
  match_id BIGINT UNSIGNED NOT NULL,
  team_id BIGINT UNSIGNED NOT NULL,
  score INT UNSIGNED NOT NULL,
  is_winner BOOLEAN NOT NULL DEFAULT FALSE,
  PRIMARY KEY (match_id, team_id),
  CONSTRAINT fk_results_match FOREIGN KEY (match_id) REFERENCES Matches(match_id) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT fk_results_team FOREIGN KEY (team_id) REFERENCES Teams(team_id) ON DELETE RESTRICT ON UPDATE CASCADE,
  INDEX idx_results_team (team_id)
) ENGINE=InnoDB;

CREATE TABLE Sponsors (
  sponsor_id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(120) NOT NULL UNIQUE,
  contact_email VARCHAR(191) NOT NULL UNIQUE,
  website VARCHAR(191),
  INDEX idx_sponsors_contact (contact_email)
) ENGINE=InnoDB;

CREATE TABLE Tournament_Sponsors (
  tournament_id BIGINT UNSIGNED NOT NULL,
  sponsor_id BIGINT UNSIGNED NOT NULL,
  amount DECIMAL(12,2) NOT NULL,
  agreement_date DATE NOT NULL,
  PRIMARY KEY (tournament_id, sponsor_id),
  CONSTRAINT fk_ts_tournament FOREIGN KEY (tournament_id) REFERENCES Tournaments(tournament_id) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT fk_ts_sponsor FOREIGN KEY (sponsor_id) REFERENCES Sponsors(sponsor_id) ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT chk_ts_amount CHECK (amount >= 0),
  INDEX idx_ts_sponsor (sponsor_id)
) ENGINE=InnoDB;

CREATE TABLE Prizes (
  prize_id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  tournament_id BIGINT UNSIGNED NOT NULL,
  placement SMALLINT UNSIGNED NOT NULL,
  amount DECIMAL(12,2) NOT NULL,
  team_id BIGINT UNSIGNED NULL,
  player_id BIGINT UNSIGNED NULL,
  CONSTRAINT fk_prizes_tournament FOREIGN KEY (tournament_id) REFERENCES Tournaments(tournament_id) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT fk_prizes_team FOREIGN KEY (team_id) REFERENCES Teams(team_id),
  CONSTRAINT fk_prizes_player FOREIGN KEY (player_id) REFERENCES Players(player_id),
  CONSTRAINT uq_prizes_placement UNIQUE (tournament_id, placement),
  CONSTRAINT chk_prizes_placement CHECK (placement > 0),
  CONSTRAINT chk_prizes_amount CHECK (amount >= 0),
  CONSTRAINT chk_prizes_single_recipient CHECK ((team_id IS NOT NULL AND player_id IS NULL) OR (team_id IS NULL AND player_id IS NOT NULL)),
  INDEX idx_prizes_team (team_id),
  INDEX idx_prizes_player (player_id)
) ENGINE=InnoDB;

CREATE TABLE Users (
  user_id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  username VARCHAR(60) NOT NULL UNIQUE,
  email VARCHAR(191) NOT NULL UNIQUE,
  password_hash VARCHAR(191) NOT NULL,
  role ENUM('admin','viewer') NOT NULL DEFAULT 'viewer',
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB;

CREATE TABLE Audit_Log (
  audit_id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  user_id BIGINT UNSIGNED NULL,
  entity_name VARCHAR(80) NOT NULL,
  entity_id BIGINT UNSIGNED NOT NULL,
  action ENUM('DELETE') NOT NULL DEFAULT 'DELETE',
  occurred_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  old_values TEXT NULL,
  CONSTRAINT fk_audit_user FOREIGN KEY (user_id) REFERENCES Users(user_id) ON DELETE SET NULL ON UPDATE CASCADE,
  INDEX idx_audit_entity_time (entity_name, entity_id, occurred_at),
  INDEX idx_audit_user_time (user_id, occurred_at)
) ENGINE=InnoDB;

-- ---------------------------------------------------------------------------
-- Custom Query feature: audit log for every SQL execution via the editor
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS Query_Log (
  log_id         BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  user_id        BIGINT UNSIGNED NULL,                          -- NULL if user deleted
  query_text     TEXT NOT NULL,
  status         ENUM('success','error','blocked') NOT NULL,
  rows_returned  INT UNSIGNED NULL,                             -- NULL on error/blocked
  exec_time_ms   INT UNSIGNED NULL,                             -- NULL on error/blocked
  error_message  VARCHAR(500) NULL,                             -- MySQL message on error
  executed_at    TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_qlog_user FOREIGN KEY (user_id) REFERENCES Users(user_id) ON DELETE SET NULL ON UPDATE CASCADE,
  INDEX idx_qlog_user_time (user_id, executed_at),
  INDEX idx_qlog_status (status, executed_at)
) ENGINE=InnoDB;

-- ---------------------------------------------------------------------------
-- Custom Query feature: user-saved queries (Phase 3)
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS Saved_Queries (
  saved_id    BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  user_id     BIGINT UNSIGNED NOT NULL,
  name        VARCHAR(120) NOT NULL,
  query_text  TEXT NOT NULL,
  created_at  TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_sq_user FOREIGN KEY (user_id) REFERENCES Users(user_id) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT uq_sq_user_name UNIQUE (user_id, name),
  INDEX idx_sq_user_updated (user_id, updated_at)
) ENGINE=InnoDB;
