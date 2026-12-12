import { Router } from 'express';
import pool from '../config/db.js';
import { authenticate, requireAdmin } from '../middleware/auth.js';

const router = Router();

// Identifiers come only from this fixed allowlist; all record values use placeholders.
const resources = {
  games: { table: 'Games', keys: ['game_id'], fields: ['name','genre','publisher'] },
  players: { table: 'Players', keys: ['player_id'], fields: ['gamer_tag','email','date_of_birth','country'] },
  coaches: { table: 'Coaches', keys: ['coach_id'], fields: ['full_name','email','phone'] },
  teams: { table: 'Teams', keys: ['team_id'], fields: ['game_id','coach_id','name','region','points'] },
  team_members: { table: 'Team_Members', keys: ['team_member_id'], fields: ['team_id','player_id','join_date','leave_date','role'] },
  venues: { table: 'Venues', keys: ['venue_id'], fields: ['name','city','country','capacity'] },
  tournaments: { table: 'Tournaments', keys: ['tournament_id'], fields: ['game_id','venue_id','name','start_date','end_date','prize_pool','status'] },
  tournament_teams: { table: 'Tournament_Teams', keys: ['tournament_id','team_id'], fields: ['tournament_id','team_id','registered_at','seed_number'] },
  match_teams: { table: 'Match_Teams', keys: ['match_id','team_id'], fields: ['match_id','team_id','slot_number'] },
  matches: { table: 'Matches', keys: ['match_id'], fields: ['tournament_id','venue_id','round_number','match_number','scheduled_at','status'] },
  match_results: { table: 'Match_Results', keys: ['match_id','team_id'], fields: ['match_id','team_id','score','is_winner'] },
  sponsors: { table: 'Sponsors', keys: ['sponsor_id'], fields: ['name','contact_email','website'] },
  tournament_sponsors: { table: 'Tournament_Sponsors', keys: ['tournament_id','sponsor_id'], fields: ['tournament_id','sponsor_id','amount','agreement_date'] },
  prizes: { table: 'Prizes', keys: ['prize_id'], fields: ['tournament_id','placement','amount','team_id','player_id'] }
};

router.use(authenticate);

router.get('/:resource', async (req, res, next) => {
  try {
    const cfg = resources[req.params.resource];
    if (!cfg) return res.status(404).json({ error: 'Unknown resource.' });
    const page = Math.max(1, Number.parseInt(req.query.page, 10) || 1);
    const limit = Math.min(100, Math.max(1, Number.parseInt(req.query.limit, 10) || 50));
    const offset = (page - 1) * limit;
    // Pagination values are parameters, keeping list endpoints safe from input injection.
    const [rows] = await pool.execute(`SELECT * FROM ${cfg.table} ORDER BY ${cfg.keys[0]} LIMIT ? OFFSET ?`, [limit, offset]);
    res.json({ data: rows, page, limit });
  } catch (err) { next(err); }
});

router.get('/:resource/:id', async (req, res, next) => {
  try {
    const cfg = resources[req.params.resource];
    if (!cfg) return res.status(404).json({ error: 'Unknown resource.' });
    const ids = req.params.id.split(',');
    if (ids.length !== cfg.keys.length || ids.some(v => !/^\d+$/.test(v))) return res.status(400).json({ error: `Expected ${cfg.keys.length} numeric key value(s), comma-separated.` });
    const where = cfg.keys.map(key => `${key} = ?`).join(' AND ');
    // Composite-key resources encode key values in route order, e.g. /tournament_teams/1,2.
    const [rows] = await pool.execute(`SELECT * FROM ${cfg.table} WHERE ${where}`, ids);
    if (!rows.length) return res.status(404).json({ error: 'Record not found.' });
    res.json(rows[0]);
  } catch (err) { next(err); }
});

router.post('/:resource', requireAdmin, async (req, res, next) => {
  try {
    const cfg = resources[req.params.resource];
    if (!cfg) return res.status(404).json({ error: 'Unknown resource.' });
    const entries = Object.entries(req.body ?? {}).filter(([key]) => cfg.fields.includes(key));
    if (!entries.length) return res.status(400).json({ error: 'Provide at least one allowed field.' });
    const columns = entries.map(([key]) => key);
    const values = entries.map(([, value]) => value);
    // Dynamic columns are selected from the allowlist; submitted data remains parameterized.
    const [result] = await pool.execute(`INSERT INTO ${cfg.table} (${columns.join(', ')}) VALUES (${columns.map(() => '?').join(', ')}) RETURNING ${cfg.keys[0]} AS id`, values);
    res.status(201).json({ id: result.insertId || null, message: 'Record created.' });
  } catch (err) { next(err); }
});

router.put('/:resource/:id', requireAdmin, async (req, res, next) => {
  try {
    const cfg = resources[req.params.resource];
    if (!cfg) return res.status(404).json({ error: 'Unknown resource.' });
    const ids = req.params.id.split(',');
    if (ids.length !== cfg.keys.length || ids.some(v => !/^\d+$/.test(v))) return res.status(400).json({ error: `Expected ${cfg.keys.length} numeric key value(s), comma-separated.` });
    const entries = Object.entries(req.body ?? {}).filter(([key]) => cfg.fields.includes(key) && !cfg.keys.includes(key));
    if (!entries.length) return res.status(400).json({ error: 'Provide at least one editable field.' });
    const where = cfg.keys.map(key => `${key} = ?`).join(' AND ');
    // Key columns cannot be changed through updates; every value is bound separately.
    const [result] = await pool.execute(`UPDATE ${cfg.table} SET ${entries.map(([key]) => `${key} = ?`).join(', ')} WHERE ${where}`, [...entries.map(([, value]) => value), ...ids]);
    if (!result.affectedRows) return res.status(404).json({ error: 'Record not found or unchanged.' });
    res.json({ message: 'Record updated.' });
  } catch (err) { next(err); }
});

router.delete('/:resource/:id', requireAdmin, async (req, res, next) => {
  try {
    const cfg = resources[req.params.resource];
    if (!cfg) return res.status(404).json({ error: 'Unknown resource.' });
    const ids = req.params.id.split(',');
    if (ids.length !== cfg.keys.length || ids.some(v => !/^\d+$/.test(v))) return res.status(400).json({ error: `Expected ${cfg.keys.length} numeric key value(s), comma-separated.` });
    const where = cfg.keys.map(key => `${key} = ?`).join(' AND ');
    const connection = await pool.getConnection();
    let result;
    try {
      await connection.beginTransaction();
      await connection.execute("SELECT set_config('arena.user_id', ?, true)", [String(req.user.userId)]);
      [result] = await connection.execute(`DELETE FROM ${cfg.table} WHERE ${where}`, ids);
      await connection.commit();
    } catch (error) {
      await connection.rollback();
      throw error;
    } finally {
      connection.release();
    }
    if (!result.affectedRows) return res.status(404).json({ error: 'Record not found.' });
    res.json({ message: 'Record deleted.' });
  } catch (err) { next(err); }
});

export default router;
