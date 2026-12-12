UPDATE site_settings SET settings = settings || jsonb_build_object('headings', $titles${
  "/dashboard": [
    "Overview",
    "See current event activity, team totals, and useful next steps."
  ],
  "/teams": [
    "Teams",
    "Find teams, review active rosters, and update team details."
  ],
  "/players": [
    "Players",
    "Find player profiles and see their current teams."
  ],
  "/tournaments": [
    "Tournaments",
    "Manage event dates, venues, prize pools, and standings."
  ],
  "/matches": [
    "Matches",
    "Schedule fixtures, record results, and review the match list."
  ],
  "/sponsors": [
    "Sponsors",
    "Manage partner details and tournament funding agreements."
  ],
  "/leaderboard": [
    "Leaderboard",
    "Compare team rankings and points across games."
  ],
  "/queries": [
    "Run Query",
    "Build, run, save, and review SQL queries."
  ],
  "/admin": [
    "Admin overview",
    "Manage competition records and operations."
  ]
}$titles$::jsonb);
