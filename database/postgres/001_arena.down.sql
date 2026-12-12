DROP VIEW v_tournament_standings, v_player_stats, v_team_leaderboard;
DROP PROCEDURE sp_record_result(bigint, bigint, integer, bigint, integer);
DROP PROCEDURE sp_schedule_match(bigint, bigint, smallint, smallint, timestamp, bigint, bigint);
DROP PROCEDURE sp_register_team(bigint, bigint, smallint);
DROP TABLE Saved_Queries, Query_Log, Audit_Log, Users, Prizes, Tournament_Sponsors,
  Sponsors, Match_Results, Match_Teams, Matches, Tournament_Teams, Tournaments,
  Venues, Team_Members, Teams, Coaches, Players, Games;
DROP FUNCTION arena_audit_delete(), arena_check_membership(), arena_award_points();
