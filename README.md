# Arena Control — Esports Management System

Based on [Atharv Joshi’s Arena Control project](https://github.com/coder-joshi/DBMS-MICRO-PROJECT). This repository contains the imported project and the design and scaffold work for this submission.

A DBMS course project for managing esports games, teams, rosters, tournaments, fixtures, results, prizes, sponsors, and user access. The database is the core of the project: schema rules, views, procedures, triggers, and example queries are hand-written and kept in `/database`. The Express API uses raw parameterized `mysql2` SQL; it does not use an ORM.

## Stack

- **Database:** MySQL 8 / InnoDB
- **Backend:** Node.js, Express, `mysql2/promise`
- **Frontend:** React, Vite, Tailwind CSS
- **Authentication:** JWT with `admin` and `viewer` roles; bcrypt password hashes

## Project layout

```text
database/
  schema.sql                Tables, keys, checks, constraints, and indexes
  seed.sql                  Development data
  views.sql                 Leaderboard, player statistics, and standings views
  procedures.sql            Registration, scheduling, and result procedures
  triggers.sql              Points, active roster guard, and delete audit triggers
  queries.sql               Query examples and EXPLAIN comparisons
  phase4_upgrade.sql        Adds Match_Teams to an earlier Phase 2 database
scripts/
  setup-db.sh               Fresh database setup, SQL objects, and seed data
  upgrade-phase4-db.sh      Upgrade a database created before Phase 4
backend/
  src/config/               MySQL pool
  src/middleware/           JWT authorization and database error mapping
  src/routes/               Auth, CRUD, competition, user, and analytics routes
  scripts/create-admin.js   Securely creates or resets an admin password
frontend/
  src/pages/                Login, dashboard, entity pages, leaderboard, query lab
```

## Setup

Prerequisites: MySQL 8, Node.js with npm, and a database setup account allowed to create the project database, tables, views, routines, and triggers. With binary logging enabled, MySQL can additionally require the SUPER privilege (or the server setting `log_bin_trust_function_creators=1`) to create triggers. Use a MySQL administrator for the one-time setup if your app account receives error 1419; keep the app account in `backend/.env` for normal API connections.

### 1. Create and seed the database

From the project root, run this for a fresh database:

```bash
DB_USER=root DB_PASSWORD='your-mysql-password' ./scripts/setup-db.sh
```

The script creates `esports_management`, installs the schema and advanced SQL objects, then inserts the development seed. It is intended for a fresh database. If a previous setup stopped midway, rerun with the explicit `--reset` option to drop and rebuild this project database: `DB_USER=root DB_PASSWORD='your-mysql-password' ./scripts/setup-db.sh --reset`. This deletes all data in `esports_management`; use a MySQL account with DROP privilege. Use the upgrade script for an existing Phase 2 database you want to preserve. For a database created with the earlier Phase 2 schema, run the incremental Phase 4 upgrade instead:

```bash
DB_USER=root DB_PASSWORD='your-mysql-password' ./scripts/upgrade-phase4-db.sh
```

Optional connection variables are `DB_HOST` and `DB_PORT` (defaults: local host and MySQL's default port). The seed includes 6 games, 20 teams, 80 players, 5 tournaments, and 50 matches, along with roster, registration, venue, sponsor, prize, and result data.

Confirm the core seed counts in MySQL:

```sql
USE esports_management;
SELECT 'Games' AS entity, COUNT(*) AS total FROM Games
UNION ALL SELECT 'Teams', COUNT(*) FROM Teams
UNION ALL SELECT 'Players', COUNT(*) FROM Players
UNION ALL SELECT 'Tournaments', COUNT(*) FROM Tournaments
UNION ALL SELECT 'Matches', COUNT(*) FROM Matches;
```

### 2. Configure and start the API

```bash
cd backend
cp .env.example .env
```

Edit `backend/.env` with your MySQL credentials and a random `JWT_SECRET` of at least 32 characters. For the custom SQL query feature, also run `database/readonly_user.sql` and set `READONLY_DB_PASSWORD` to the password configured for `esports_readonly` (the example value is only a placeholder). Then install dependencies and bootstrap an admin account:

```bash
npm install
ADMIN_USERNAME=admin_demo \
ADMIN_EMAIL=admin@example.test \
ADMIN_PASSWORD='choose-a-strong-password' \
npm run create-admin
npm run dev
```

The API listens on `http://localhost:3000`. Check `GET /api/health` for API/database connectivity. The seed's password hash is deliberately a placeholder; run `create-admin` before trying to log in.

### 3. Start the frontend

In a second terminal:

```bash
cd frontend
npm install
cp .env.example .env
npm run dev
```

Open the Vite URL (normally `http://localhost:5173`) and sign in with the admin account. Create viewer accounts through the admin-only `POST /api/auth/users` endpoint. The frontend hides create, edit, and delete controls from viewers; the API enforces the same read-only role.

## ER diagram

```mermaid
erDiagram
    GAMES ||--o{ TEAMS : supports
    GAMES ||--o{ TOURNAMENTS : categorizes
    COACHES o|--o{ TEAMS : coaches
    PLAYERS ||--o{ TEAM_MEMBERS : joins
    TEAMS ||--o{ TEAM_MEMBERS : fields
    VENUES ||--o{ TOURNAMENTS : hosts
    TOURNAMENTS ||--o{ TOURNAMENT_TEAMS : accepts
    TEAMS ||--o{ TOURNAMENT_TEAMS : registers
    TOURNAMENTS ||--o{ MATCHES : contains
    VENUES o|--o{ MATCHES : hosts
    MATCHES ||--o{ MATCH_TEAMS : schedules
    TEAMS ||--o{ MATCH_TEAMS : participates
    MATCHES ||--o{ MATCH_RESULTS : records
    TEAMS ||--o{ MATCH_RESULTS : scores
    TOURNAMENTS ||--o{ TOURNAMENT_SPONSORS : receives
    SPONSORS ||--o{ TOURNAMENT_SPONSORS : funds
    TOURNAMENTS ||--o{ PRIZES : awards
    TEAMS o|--o{ PRIZES : may_receive
    PLAYERS o|--o{ PRIZES : may_receive
    USERS o|--o{ AUDIT_LOG : performs

    GAMES {
      bigint game_id PK
      varchar name UK
      varchar genre
      varchar publisher
    }
    PLAYERS {
      bigint player_id PK
      varchar gamer_tag UK
      varchar email UK
      date date_of_birth
      varchar country
    }
    COACHES {
      bigint coach_id PK
      varchar full_name
      varchar email UK
      varchar phone
    }
    TEAMS {
      bigint team_id PK
      bigint game_id FK
      bigint coach_id FK
      varchar name UK
      varchar region
      int points
    }
    TEAM_MEMBERS {
      bigint team_member_id PK
      bigint team_id FK
      bigint player_id FK
      date join_date
      date leave_date
      varchar role
    }
    VENUES {
      bigint venue_id PK
      varchar name UK
      varchar city
      varchar country
      int capacity
    }
    TOURNAMENTS {
      bigint tournament_id PK
      bigint game_id FK
      bigint venue_id FK
      varchar name UK
      date start_date
      date end_date
      decimal prize_pool
      varchar status
    }
    TOURNAMENT_TEAMS {
      bigint tournament_id PK,FK
      bigint team_id PK,FK
      datetime registered_at
      smallint seed_number
    }
    MATCHES {
      bigint match_id PK
      bigint tournament_id FK
      bigint venue_id FK
      smallint round_number
      smallint match_number
      datetime scheduled_at
      varchar status
    }
    MATCH_TEAMS {
      bigint match_id PK,FK
      bigint team_id PK,FK
      tinyint slot_number
    }
    MATCH_RESULTS {
      bigint match_id PK,FK
      bigint team_id PK,FK
      int score
      boolean is_winner
    }
    SPONSORS {
      bigint sponsor_id PK
      varchar name UK
      varchar contact_email
      varchar website
    }
    TOURNAMENT_SPONSORS {
      bigint tournament_id PK,FK
      bigint sponsor_id PK,FK
      decimal amount
      date agreement_date
    }
    PRIZES {
      bigint prize_id PK
      bigint tournament_id FK
      smallint placement
      decimal amount
      bigint team_id FK
      bigint player_id FK
    }
    USERS {
      bigint user_id PK
      varchar username UK
      varchar email UK
      varchar password_hash
      varchar role
    }
    AUDIT_LOG {
      bigint audit_id PK
      bigint user_id FK
      varchar entity_name
      bigint entity_id
      varchar action
      datetime occurred_at
      json old_values
    }
```

A prize has exactly one recipient: either `team_id` or `player_id`. `Match_Teams` stores scheduled participants before a result exists; `Match_Results` stores each participant's score and winner flag. Membership rows keep roster history through `join_date` and nullable `leave_date`.

## Relational schema and constraints

All entity tables use unsigned auto-incrementing surrogate primary keys except junction tables, whose composite primary keys identify the relationship.

| Table | Key attributes and purpose |
|---|---|
| `Games` | `game_id` PK; unique game name, genre, publisher. |
| `Players` | `player_id` PK; unique gamer tag and email; profile fields. |
| `Coaches` | `coach_id` PK; unique email and contact fields. |
| `Teams` | `team_id` PK; FKs to `Games` and optional `Coaches`; team name, region, points. |
| `Team_Members` | `team_member_id` PK; FKs to `Teams` and `Players`; join/leave dates and role. |
| `Venues` | `venue_id` PK; unique name, location, positive capacity. |
| `Tournaments` | `tournament_id` PK; FKs to game and venue; dates, nonnegative prize pool, status. |
| `Tournament_Teams` | Composite PK (`tournament_id`, `team_id`); registration timestamp and optional seed. |
| `Matches` | `match_id` PK; tournament and optional venue FKs; unique tournament/round/match slot. |
| `Match_Teams` | Composite PK (`match_id`, `team_id`); scheduled participant and slot 1 or 2. |
| `Match_Results` | Composite PK (`match_id`, `team_id`); nonnegative score and winner flag. |
| `Sponsors` | `sponsor_id` PK; unique name and contact information. |
| `Tournament_Sponsors` | Composite PK (`tournament_id`, `sponsor_id`); sponsorship amount and agreement date. |
| `Prizes` | `prize_id` PK; tournament, placement, amount, and exactly one team/player recipient; placement unique per tournament. |
| `Users` | `user_id` PK; unique username/email, bcrypt hash, and role limited to `admin` or `viewer`. |
| `Audit_Log` | `audit_id` PK; optional user FK, entity/action metadata, timestamp, and old row as JSON. |

Foreign keys use `ON UPDATE CASCADE`. Parent records with meaningful history are generally protected using `ON DELETE RESTRICT`; dependent junction/child rows can cascade when a parent delete is allowed. Optional coach/venue/audit-user references use `SET NULL`. Checks enforce dates, positive capacities/placements, nonnegative monetary values and scores, valid match slots, and the single prize recipient rule. Unique keys prevent duplicate names/emails, tournament slots, registrations, and placements.

### Relationships and junction tables

- **1:N:** Game→Teams, Game→Tournaments, Coach→Teams, Venue→Tournaments, Tournament→Matches, Tournament→Prizes. These use a foreign key on the many side.
- **M:N Players↔Teams over time:** `Team_Members` carries membership dates and role.
- **M:N Teams↔Tournaments:** `Tournament_Teams` carries registration time and seeding.
- **M:N Teams↔Matches:** `Match_Teams` records scheduled participants; `Match_Results` holds the score facts for the same match/team pair.
- **M:N Sponsors↔Tournaments:** `Tournament_Sponsors` carries the agreement amount and date.
- Each prize is awarded to a tournament placement and exactly one team or player. `Prizes` uses nullable recipient FKs plus a check constraint to enforce that rule.

### Normalization (1NF to 3NF)

- **1NF:** Attributes store single values. Teams in a tournament and teams in a match are rows in junction tables rather than comma-separated lists. Scores are separate per-team result rows.
- **2NF:** Relationship-specific values depend on the full composite key. For example, a sponsorship amount depends on the tournament/sponsor pair, a seed depends on the tournament/team pair, and a match score depends on the match/team pair.
- **3NF:** Non-key fields describe their table's key and are not copied through transitive dependencies. Game descriptions live in `Games`, venue details in `Venues`, sponsor details in `Sponsors`, and user roles/password hashes in `Users`; other records reference these by key.

## Database features and where they are used

| DBMS concept | Project implementation |
|---|---|
| Keys and referential integrity | PK, FK, composite PKs, `ON DELETE`/`ON UPDATE` rules in `schema.sql`. |
| Domain integrity | `NOT NULL`, `UNIQUE`, `ENUM`, and named `CHECK` constraints in `schema.sql`. |
| Indexing | Foreign-key lookup indexes and workload indexes such as `(game_id, points)` for leaderboard ordering and `(scheduled_at, status)` for match scheduling. |
| Views | `v_team_leaderboard`, `v_player_stats`, `v_tournament_standings` in `views.sql`. |
| Stored procedures | `sp_register_team`, `sp_schedule_match`, `sp_record_result` in `procedures.sql`. |
| Triggers | Winner points, active-team membership guard, and delete audit records in `triggers.sql`. |
| Transactions and rollback | `POST /api/matches/:matchId/result` wraps result insertion and optional prize rows in a transaction; trigger point changes roll back with it. |
| Joins and aggregates | Team/game/coach, match/result, roster, sponsor, and tournament examples in `queries.sql`. |
| Subqueries and HAVING | Comparison to per-game average, correlated latest match, and aggregate filters in `queries.sql`. |
| Window functions | `RANK`, `DENSE_RANK`, and `ROW_NUMBER` examples and standings view. |
| EXPLAIN | Forced-index versus ignored-index plan comparisons for team ranking and match schedule queries at the end of `queries.sql`. |
| Parameterized SQL | API values are bound through `mysql2`; resource/table identifiers come from fixed allowlists. |
| Authentication and roles | JWT middleware protects API routes; admin writes are checked in the API, with bcrypt password hashes in `Users`. |

`Match_Teams` was added to represent participants when a fixture is scheduled but has no score yet. It is kept separate from `Match_Results` so scheduling does not require fake or nullable score rows.

## Custom Query Studio Architecture & Security

The **Custom Query Studio** (`/queries`) provides a free-form SQL console, execution plan analyzer, and live safe DML sandbox alongside preset queries. Because running arbitrary user SQL is inherently dangerous, the system employs defense-in-depth across six distinct layers:

```
[ User Request ]
       │
       ▼
1. Authentication & Role Gate     (JWT token verification + admin-only check)
       │
       ▼
2. Rate Limiting                  (30 requests/minute per admin user via express-rate-limit)
       │
       ▼
3. Multi-layer SQL Validator       (Comment/literal stripping, command allowlist, blocklist)
       │
       ▼
4. Dedicated Read-Only DB User    (esports_readonly with GRANT SELECT only; no DDL/DML/FILE)
       │
       ▼
5. Transaction Safety & Isolation (START TRANSACTION, execute, always ROLLBACK)
       │
       ▼
6. Output Caps & Execution Guard  (Max 500 rows capped server-side + 5000ms execution timeout)
```

### The Six Layers of Protection

| Protection Layer | Implementation | Why It Exists |
|---|---|---|
| **1. Dedicated Read-Only DB User** | Dedicated MySQL user `esports_readonly` with `GRANT SELECT` only on `esports_management.*`. Zero privileges on `mysql`, no `FILE`, `DROP`, `ALTER`, `INSERT`, `UPDATE`, or `DELETE`. | **Database-level defense**: Even if the entire application code or validator is completely bypassed, MySQL will reject write or schema modification operations. |
| **2. Multi-Layer SQL Validator** | AST-like lexical scanner in `backend/src/utils/sqlValidator.js`. Strips string literals and comments (unpacking MySQL `/*! ... */` executable comments), enforces single-statement execution (no chained semicolons), enforces an allowlist (`SELECT`, `WITH`, `EXPLAIN`, `SHOW`, `DESCRIBE`), and bans dangerous keywords (`INTO OUTFILE`, `LOAD_FILE`, `SLEEP`, `BENCHMARK`, etc.). | **Application-level defense**: Blocks stacked query attacks, time-based blind SQL injection (DoS via `SLEEP`), CPU exhaustion attacks, and file read/write vectors before reaching the database. |
| **3. Transaction & Rollback Guarantee** | Every query is executed inside an explicit `START TRANSACTION` block followed by an unconditional `ROLLBACK`. | **Immutability guarantee**: Ensures read isolation and guarantees zero persistent state mutation. |
| **4. Rate Limiting** | Endpoint-specific rate limiter (`30 req/min` keyed by user ID). | **DoS & Brute Force Prevention**: Protects MySQL connection pools from query flooding. |
| **5. Row Capping & Query Timeout** | Results are capped server-side to 500 rows with a client truncation indicator; `MAX_EXECUTION_TIME = 5000` is applied where supported. | **Memory & Resource Protection**: Prevents browser crashes and node memory exhaustion from unbounded `SELECT *` cartesian products. |
| **6. Audit Logging (`Query_Log`)** | Every execution attempt (success, error, or blocked) is recorded in `Query_Log` with user ID, execution duration (ms), status, and query text. | **Accountability & Forensics**: Provides complete auditability for system administrators and examiners. |

### Sandbox Mode (Viva Demonstration Feature)

For viva demonstrations of transactions, triggers, and DML side effects without risking database corruption:
- Allows admins to run `INSERT`, `UPDATE`, and `DELETE` on a separate write-capable connection pool.
- Automatically captures pre- and post-mutation trigger side effects (such as rows written to `Audit_Log` by delete triggers).
- **Always issues `ROLLBACK`**: Live database records are immediately reverted to their original state.
- Strictly blocks DDL (`DROP`, `ALTER`, `TRUNCATE`, `CREATE`), file operations, and stacked statements.

### Running Security & Hardening Tests

To verify that all 27+ malicious input vectors (stacked queries, keyword obfuscation inside comments, time-based blind injection, filesys exfiltration) are blocked:

```bash
cd backend
node tests/security-validator.test.js
```

## API and frontend notes

- CRUD resources are listed in [`backend/README.md`](backend/README.md), including composite-key URL format.
- Admin-only competition operations call the stored procedures for team registration and match scheduling. Result recording uses a transaction and can include prize rows.
- The Run Query page executes a curated list of read-only SQL statements; it does not accept arbitrary SQL text.
- Frontend install and page behavior are in [`frontend/README.md`](frontend/README.md).
- SQL artifacts are in `/database`; runtime backend SQL is also hand-written and parameterized in the route files.

## Viva cheat sheet

The standalone [VIVA_CHEAT_SHEET.md](VIVA_CHEAT_SHEET.md) contains short answers on normalization, junction tables, joins, views, procedures, triggers, transactions, indexes/EXPLAIN, SQL injection prevention, and role enforcement.

For a concise walkthrough, explain the normalized schema first, show a join and a window-function ranking query, then demonstrate registration or scheduling validation, the result points trigger, and rollback when prize insertion fails.
