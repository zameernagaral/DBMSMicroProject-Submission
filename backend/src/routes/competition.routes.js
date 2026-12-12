import { Router } from 'express';
import pool from '../config/db.js';
import { authenticate, requireAdmin } from '../middleware/auth.js';

const router = Router();

router.post('/tournaments/:tournamentId/register/:teamId', authenticate, requireAdmin, async (req, res, next) => {
  try {
    const seed = req.body?.seed_number ?? null;
    // Registration eligibility and game matching are enforced in the stored procedure.
    await pool.execute('CALL sp_register_team(?, ?, ?)', [req.params.tournamentId, req.params.teamId, seed]);
    res.status(201).json({ message: 'Team registered.' });
  } catch (err) { next(err); }
});

router.post('/tournaments/:tournamentId/schedule', authenticate, requireAdmin, async (req, res, next) => {
  try {
    const { venue_id = null, round_number, match_number, scheduled_at, team_1, team_2 } = req.body ?? {};
    if ([round_number, match_number, scheduled_at, team_1, team_2].some(value => value === undefined)) {
      return res.status(400).json({ error: 'round_number, match_number, scheduled_at, team_1, and team_2 are required.' });
    }
    const connection = await pool.getConnection();
    try {
      await connection.beginTransaction();
      await connection.execute('CALL sp_schedule_match(?, ?, ?, ?, ?, ?, ?)', [req.params.tournamentId, venue_id, round_number, match_number, scheduled_at, team_1, team_2]);
      // Read back by the unique schedule slot so the API response does not depend on CALL result-set shape.
      const [rows] = await connection.execute('SELECT match_id FROM Matches WHERE tournament_id = ? AND round_number = ? AND match_number = ?', [req.params.tournamentId, round_number, match_number]);
      await connection.commit();
      res.status(201).json({ match_id: rows[0].match_id, message: 'Match scheduled.' });
    } catch (err) { await connection.rollback(); throw err; }
    finally { connection.release(); }
  } catch (err) { next(err); }
});

router.post('/matches/:matchId/result', authenticate, requireAdmin, async (req, res, next) => {
  try {
    const { team_1, score_1, team_2, score_2, prizes = [] } = req.body ?? {};
    if ([team_1, score_1, team_2, score_2].some(value => value === undefined) || !Array.isArray(prizes)) {
      return res.status(400).json({ error: 'team_1, score_1, team_2, score_2, and an optional prizes array are required.' });
    }
    const connection = await pool.getConnection();
    try {
      await connection.beginTransaction();
      // The procedure validates match participants; triggers award points as the result rows are inserted.
      await connection.execute('CALL sp_record_result(?, ?, ?, ?, ?)', [req.params.matchId, team_1, score_1, team_2, score_2]);
      if (prizes.length) {
        const [matches] = await connection.execute('SELECT tournament_id FROM Matches WHERE match_id = ?', [req.params.matchId]);
        for (const prize of prizes) {
          const { placement, amount, team_id = null, player_id = null } = prize ?? {};
          if (placement === undefined || amount === undefined || ((team_id === null) === (player_id === null))) {
            throw Object.assign(new Error('Each prize requires placement, amount, and exactly one of team_id or player_id.'), { status: 400 });
          }
          // Prize inserts share the result transaction, so a bad recipient or duplicate placement rolls everything back.
          await connection.execute(
            'INSERT INTO Prizes (tournament_id, placement, amount, team_id, player_id) VALUES (?, ?, ?, ?, ?)',
            [matches[0].tournament_id, placement, amount, team_id, player_id]
          );
        }
      }
      await connection.commit();
      res.status(201).json({ message: 'Result recorded and transaction committed.', prizes_distributed: prizes.length });
    } catch (err) { await connection.rollback(); throw err; }
    finally { connection.release(); }
  } catch (err) { next(err); }
});

export default router;
