# Esports Management API (Phase 3)

Express REST API using pooled PostgreSQL connections from Neon and hand-written parameterized SQL. Follow the [root setup guide](../README.md#run-with-neon) for migration, seed data, and startup.

Health and readiness are available at `/api/v1/healthz` and `/api/v1/readyz`. For development, run `npm run dev` inside `backend/` and start Vite separately.

## Authentication and access

- `POST /api/auth/login` with `{ "username": "admin_demo", "password": "..." }` returns a JWT.
- Send `Authorization: Bearer <token>` to all entity endpoints.
- Any authenticated role can list and read. Only admins can create, update, or delete.
- `POST /api/auth/users` creates an admin or viewer; admin only. `GET`, `PUT`, and `DELETE /api/users/:id` manage accounts (admin only; hashes are never returned). Passwords are bcrypt-hashed.

## CRUD resources

`/api/games`, `/api/players`, `/api/coaches`, `/api/teams`, `/api/team_members`, `/api/venues`, `/api/tournaments`, `/api/tournament_teams`, `/api/matches`, `/api/match_teams`, `/api/match_results`, `/api/sponsors`, `/api/tournament_sponsors`, `/api/prizes`.

Each collection supports `?page=1&limit=50` (maximum 100). Standard `GET`, `POST`, `PUT /:id`, and `DELETE /:id` are available. For composite primary keys, use comma-separated values in declared key order: for example `GET /api/tournament_teams/1,2`; `match_results` and `tournament_sponsors` follow the same pattern. POST/PUT bodies use the table's column names. Fields not on the resource allowlist are ignored; database constraints validate values and foreign keys.

## Examples

```bash
curl -X POST http://localhost:3000/api/auth/login \
  -H 'Content-Type: application/json' \
  -d '{"username":"admin_demo","password":"choose-a-password"}'

curl http://localhost:3000/api/teams?page=1\&limit=10 \
  -H 'Authorization: Bearer YOUR_TOKEN'
```

The API maps duplicate keys to HTTP 409, missing foreign keys and check/field violations to HTTP 400, and restricted deletes to HTTP 409.

## Advanced database endpoints (Phase 4)

- `POST /api/tournaments/:tournamentId/register/:teamId` calls `sp_register_team`; optional body: `{ "seed_number": 2 }`.
- `POST /api/tournaments/:tournamentId/schedule` calls `sp_schedule_match`; body: `{ "venue_id": 1, "round_number": 1, "match_number": 1, "scheduled_at": "2026-03-01 10:00:00", "team_1": 1, "team_2": 7 }`.
- `POST /api/matches/:matchId/result` calls `sp_record_result` and commits the result, trigger-awarded points, and optional prize rows in one transaction. Example body: `{ "team_1": 1, "score_1": 13, "team_2": 7, "score_2": 8, "prizes": [{ "placement": 1, "amount": 50000, "team_id": 1 }] }`. Any invalid prize causes rollback of the result and points as well.
- Views: `v_team_leaderboard`, `v_player_stats`, `v_tournament_standings`. SQL examples and EXPLAIN statements are in `/database/queries.sql`.


## Frontend analytics endpoints (Phase 5)

- `GET /api/analytics/dashboard` returns dashboard card totals.
- `GET /api/analytics/standings/:tournamentId` returns the standings view rows.
- `GET /api/analytics/queries` lists approved demo queries; `GET /api/analytics/queries/:key` executes one fixed read-only query. The Run Query screen cannot submit arbitrary SQL.

## Frontend (Phase 5)

Run the React client in a second terminal: `cd frontend && npm install && npm run dev`. Copy `frontend/.env.example` to `frontend/.env` if the API URL differs. See `frontend/README.md` for page and role behavior.
