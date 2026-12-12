/** Safe-to-preview mutation examples for the sandbox SQL editor. */
export const dmlPresets = [
  {
    topic: 'INSERT Statements',
    items: [
      {
        title: 'Register New Team (INSERT INTO Teams)',
        description: 'Adds a new esports roster with its game, initial region, and points.',
        sql: `INSERT INTO Teams (game_id, name, region, points)
VALUES (1, 'Sample Esports Roster', 'North America', 0);`,
      },
      {
        title: 'Log Sponsorship Deal (INSERT INTO Tournament_Sponsors)',
        description: 'Adds a $30,000 sponsor deal to tournament 4 when that pair is not already recorded.',
        sql: `INSERT INTO Tournament_Sponsors (tournament_id, sponsor_id, amount, agreement_date)
SELECT 4, 4, 30000.00, CURRENT_DATE
WHERE NOT EXISTS (
  SELECT 1 FROM Tournament_Sponsors
  WHERE tournament_id = 4 AND sponsor_id = 4
);`,
      },
    ],
  },
  {
    topic: 'UPDATE Statements',
    items: [
      {
        title: 'Award Match Win Points (UPDATE Teams)',
        description: 'Adds three points to a team with an active player roster, filtered by team ID.',
        sql: `UPDATE Teams
SET points = points + 3
WHERE team_id = 1
  AND EXISTS (
    SELECT 1 FROM Team_Members tm
    JOIN Players p ON p.player_id = tm.player_id
    WHERE tm.team_id = Teams.team_id
      AND tm.leave_date IS NULL
  );`,
      },
      {
        title: 'Reassign Team Coach (UPDATE Teams)',
        description: 'Assigns coach 2 to team 1 using a precise team_id filter.',
        sql: `UPDATE Teams
SET coach_id = 2
WHERE team_id = 1;`,
      },
    ],
  },
  {
    topic: 'DELETE Statements',
    items: [
      {
        title: 'Remove Canceled Match (DELETE FROM Matches)',
        description: 'Removes canceled match entries; dependent match rows follow the schema cascade rules.',
        sql: `DELETE FROM Matches
WHERE status = 'cancelled';`,
      },
      {
        title: 'Purge Zero-Point Inactive Teams (DELETE FROM Teams)',
        description: 'Targets zero-point teams with no match history, using NOT EXISTS for a safe filter.',
        sql: `DELETE FROM Teams
WHERE points = 0
  AND NOT EXISTS (
    SELECT 1 FROM Match_Teams mt
    WHERE mt.team_id = Teams.team_id
  );`,
      },
    ],
  },
];
