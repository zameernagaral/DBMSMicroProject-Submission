/**
 * src/data/conceptPresets.js
 *
 * DBMS Viva Presets categorized by topic.
 * Each preset comes with:
 *  - title: name of the SQL concept demo
 *  - description: 1-line plain-English explanation for professors/interviewers
 *  - sql: executable SQL query demonstrating the topic
 */

export const conceptPresets = [
  {
    topic: 'JOINs',
    items: [
      {
        title: 'INNER JOIN (Teams & Games)',
        description: 'Retrieves only teams that have an associated game record.',
        sql: `SELECT t.name AS team_name, t.region, g.name AS game_title, g.genre
FROM Teams t
INNER JOIN Games g ON t.game_id = g.game_id
ORDER BY t.name ASC
LIMIT 10;`,
      },
      {
        title: 'LEFT JOIN (Teams & Coaches)',
        description: 'Shows all teams, including teams with NULL coach assignment.',
        sql: `SELECT t.name AS team_name, t.region, COALESCE(c.full_name, 'No Coach') AS coach_name
FROM Teams t
LEFT JOIN Coaches c ON t.coach_id = c.coach_id
ORDER BY coach_name DESC;`,
      },
      {
        title: 'Multi-table JOIN (Matches, Venues, Tournaments)',
        description: 'Combines match schedules with tournament titles and physical venue locations.',
        sql: `SELECT m.match_id, tr.name AS tournament, v.name AS venue, v.city, m.scheduled_at, m.status
FROM Matches m
JOIN Tournaments tr ON m.tournament_id = tr.tournament_id
LEFT JOIN Venues v ON m.venue_id = v.venue_id
ORDER BY m.scheduled_at DESC
LIMIT 15;`,
      },
    ],
  },
  {
    topic: 'GROUP BY & HAVING',
    items: [
      {
        title: 'GROUP BY with Aggregation',
        description: 'Calculates total teams and max points per competitive region.',
        sql: `SELECT region, COUNT(*) AS team_count, MAX(points) AS top_points, AVG(points) AS avg_points
FROM Teams
GROUP BY region
ORDER BY team_count DESC;`,
      },
      {
        title: 'HAVING Clause Filtering',
        description: 'Filters aggregated groups: regions having more than 1 team.',
        sql: `SELECT region, COUNT(*) AS total_teams, SUM(points) AS combined_points
FROM Teams
GROUP BY region
HAVING COUNT(*) > 1
ORDER BY combined_points DESC;`,
      },
    ],
  },
  {
    topic: 'Subqueries',
    items: [
      {
        title: 'Scalar Subquery in WHERE',
        description: 'Finds teams whose points are strictly above the league average.',
        sql: `SELECT name, region, points
FROM Teams
WHERE points > (SELECT AVG(points) FROM Teams)
ORDER BY points DESC;`,
      },
      {
        title: 'Correlated Subquery with EXISTS',
        description: 'Returns players who are currently active roster members in any team.',
        sql: `SELECT p.player_id, p.gamer_tag, p.country
FROM Players p
WHERE EXISTS (
  SELECT 1 FROM Team_Members tm
  WHERE tm.player_id = p.player_id
    AND tm.leave_date IS NULL
)
LIMIT 10;`,
      },
    ],
  },
  {
    topic: 'Window Functions & Ranking',
    items: [
      {
        title: 'Rank / Simulated Row Ranking',
        description: 'Ranks teams by points within their respective region.',
        sql: `SELECT team_name, region, points,
       (SELECT COUNT(*) + 1 FROM Teams t2 WHERE t2.region = t1.region AND t2.points > t1.points) AS regional_rank
FROM Teams t1
ORDER BY region, regional_rank;`,
      },
      {
        title: 'Cross-table Running Aggregates',
        description: 'Inspects prize placement distributions across tournaments.',
        sql: `SELECT tournament_id, placement, amount,
       (SELECT SUM(p2.amount) FROM Prizes p2 WHERE p2.tournament_id = p1.tournament_id AND p2.placement <= p1.placement) AS cumulative_payout
FROM Prizes p1
ORDER BY tournament_id, placement;`,
      },
    ],
  },
  {
    topic: 'Views & Virtual Tables',
    items: [
      {
        title: 'Querying View: v_team_leaderboard',
        description: 'Consumes pre-computed standing calculations from an indexed view.',
        sql: `SELECT game_name, team_name, points, game_rank
FROM v_team_leaderboard
ORDER BY game_name, game_rank
LIMIT 15;`,
      },
      {
        title: 'Querying View: v_player_stats',
        description: 'Reads aggregated match performance metrics from view.',
        sql: `SELECT gamer_tag, matches_played, team_wins, team_score_total
FROM v_player_stats
ORDER BY team_wins DESC
LIMIT 10;`,
      },
    ],
  },
  {
    topic: 'Aggregate Functions',
    items: [
      {
        title: 'Financial Summary (SUM, AVG, MIN, MAX)',
        description: 'Calculates complete sponsorship portfolio statistics.',
        sql: `SELECT
  COUNT(*) AS total_sponsorship_deals,
  SUM(amount) AS total_sponsorship_usd,
  AVG(amount) AS average_deal_size,
  MIN(amount) AS smallest_deal,
  MAX(amount) AS largest_deal
FROM Tournament_Sponsors;`,
      },
    ],
  },
  {
    topic: 'Set Operations (UNION / UNION ALL)',
    items: [
      {
        title: 'UNION (Player and Coach Contacts)',
        description: 'Combines two distinct entity tables into a single contact roster.',
        sql: `SELECT gamer_tag AS contact_name, email, 'Player' AS role
FROM Players
UNION
SELECT full_name AS contact_name, email, 'Coach' AS role
FROM Coaches
ORDER BY contact_name ASC
LIMIT 15;`,
      },
    ],
  },
];
