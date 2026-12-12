# Arena Control — Teammate Walkthrough & "Explain to Sir" Guide

Use this guide to understand the entire project in 10 minutes and confidently present it during the viva / demo.

- **Project Title:** Arena Control — Esports Operations & Tournament Management System
- **Live Deployed App:** https://dbmsmicroproject-submission.onrender.com
- **Core Pitch (30 seconds):**
  > "Sir, we built **Arena Control**, a production-deployed esports tournament and operations DBMS using **PostgreSQL 16 (Neon)**, **Express/Node.js**, and **React**. Instead of using an ORM, we wrote **raw parameterized SQL** across **28 normalized (3NF) tables**, **3 views**, **3 stored procedures**, **triggers**, **Row Level Security (RLS)**, **transactions with advisory locks**, and a **sandboxed read-only SQL Query Lab** so anyone can inspect and query live data safely."

---

## 1. Architecture at a Glance

```mermaid
flowchart LR
  User["Browser (React 18 + TS + Vite)"] -->|HTTPS| API["Express 4 API (Node 22 on Render)"]
  API -->|Pooled TLS + Parameterized SQL + RLS| DB[("PostgreSQL 16 (Neon)")]
  API -->|Read-Only DB Role| DB
```

| Layer | Technology | Why we chose it (Tell Sir) |
| --- | --- | --- |
| **Database** | PostgreSQL 16 (Neon Cloud, TLS `verify-full`) | Real ACID transactions, PL/pgSQL procedures/triggers, native Row Level Security (RLS), and branching/backups. |
| **Backend** | Node.js 22, Express 4, `pg` driver, Zod, JWT, `bcryptjs` | Uses **raw SQL** (no ORM) so every query, join, transaction, and lock is explicit and auditable. |
| **Frontend** | React 18, TypeScript, Vite, Tailwind, CodeMirror 6 | Fast SPA with a Unified App Shell across public pages, `/dashboard`, `/rosters`, and `/admin`, plus a real SQL editor. |
| **Testing & Security** | Vitest, Playwright + axe-core, Gitleaks, Semgrep | Automated unit, integration, RBAC/IDOR, and 48 desktop+mobile E2E/accessibility checks. |

---

## 2. Database Design (The Heart of the Viva)

We have **8 reversible SQL migrations** (`database/postgres/001` to `008`) organized into 3 layers:

| Layer | Tables (28 Total) | Purpose |
| --- | --- | --- |
| **Core Esports (3NF)** | `Games`, `Players`, `Coaches`, `Teams`, `Team_Members`, `Venues`, `Tournaments`, `Tournament_Teams`, `Matches`, `Match_Teams`, `Match_Results`, `Sponsors`, `Tournament_Sponsors`, `Prizes` | Core entities + junction tables resolving Many-to-Many relationships (`Team_Members`, `Tournament_Teams`, `Match_Teams`, `Tournament_Sponsors`). |
| **Auth & Auditing** | `Users`, `Audit_Log`, `Query_Log`, `admin_audit`, `data_deletion_requests` | Role-based auth (`admin` / `viewer`), automatic delete audit trail, SQL Query Lab execution history, and privacy/GDPR deletion requests. |
| **Roster Transfers & CMS** | `roster_locks`, `roster_transfer_requests`, `site_settings`, `site_revision`, `pages`, `sections`, `media_assets`, `legal_documents`, `automations`, `automation_logs`, `automation_unsubscribes` | Transactional player transfer workflow (with RLS), live DB-driven CMS/theme/legal pages, and SSRF-guarded webhook automations. |

### Key DBMS Features Built Inside PostgreSQL

| DBMS Concept | Exact Implementation in Our Project | File Reference |
| --- | --- | --- |
| **Normalization (3NF)** | Zero repeating groups; every non-key column depends only on its table's primary key. Junction tables hold relationship attributes (`join_date`, `seed_number`, `sponsorship_amount`). | `database/postgres/001_arena.up.sql` |
| **Views (3)** | `v_team_leaderboard`, `v_player_stats`, `v_tournament_standings` — pre-built reusable aggregations & rankings. | `database/postgres/001_arena.up.sql` |
| **Stored Procedures (3)** | `sp_register_team` (validates game match & registration status), `sp_schedule_match`, `sp_record_result` (atomic match scoring). | `database/postgres/001_arena.up.sql` |
| **Triggers** | `trg_match_results_points_after_insert` (+3 pts to winner automatically), `trg_team_members_active` (blocks player being active on 2 teams at once), `trg_audit_delete` (logs JSON snapshot of deleted rows on 15 tables), `site_revision` cache triggers. | `001_arena.up.sql`, `005`, `006` |
| **Row Level Security (RLS)** | Enabled on `roster_transfer_requests` with 4 policies (`rtr_admin_all`, `rtr_owner_select`, `rtr_owner_insert`, `rtr_owner_update`) — database itself enforces who can read/edit rows. | `database/postgres/007_roster_transfers.up.sql` |
| **Concurrency & Locking** | Transactions (`BEGIN`/`COMMIT`/`ROLLBACK`) + PostgreSQL **advisory locks** + partial unique index `uq_roster_transfer_pending` prevent duplicate/race-condition transfers. | `backend/src/routes/rosters.routes.js`, `007` |
| **Indexing & Performance** | 25+ B-tree & composite indexes (e.g., `idx_teams_game_points`, `idx_matches_schedule`, `idx_rtr_status_created`) verified with `EXPLAIN`. | `001`, `007`, `008_harden_indexes.up.sql` |
| **SQL Query Lab Security** | Dedicated **read-only PostgreSQL role**, AST/keyword validation (only `SELECT`/`WITH`/`EXPLAIN`), 5-second `statement_timeout`, and rate limiting. | `backend/src/routes/query.routes.js` |

---

## 3. Live Demo Script (5 Minutes in Front of Sir)

Open **https://dbmsmicroproject-submission.onrender.com** and follow this exact order:

1. **Public Program (`/`):** Show that all content, schedules, and theme tokens load live from PostgreSQL (zero hardcoded mock data).
2. **Sign in as `viewer` -> `/dashboard`:** Point out **Role-Isolated Routing** — viewers go straight to `/dashboard` and cannot access `/admin`.
3. **Explore Core Entities & Standings:** Open **Tournaments**, **Matches**, and **Leaderboard** (powered by `v_tournament_standings` and `v_team_leaderboard`).
4. **Roster Transfers (`/rosters`):** Submit a transfer request. Explain that PostgreSQL **RLS** ensures a user only sees/edits their own requests, and a partial unique index prevents duplicate pending requests.
5. **SQL Query Lab (`/query-lab`):** Run a live `SELECT` query (e.g. `SELECT * FROM v_team_leaderboard LIMIT 5;`), then try `DELETE FROM Teams;` to show Sir it is **blocked** by both API validation and the read-only PostgreSQL role.
6. **Sign in as `admin` -> `/admin`:** Show the **Unified App Shell** (same navbar/design tokens) and role-pure Admin Control Plane: approve/reject roster transfers, manage collections, edit CMS/theme live, and view audit logs.

---

## 4. Likely Questions from Sir (Short, Confident Answers)

- **Q1: Why didn't you use Prisma / Mongoose / an ORM?**
  > Because this is a DBMS project — writing raw parameterized SQL lets us directly demonstrate joins, views, PL/pgSQL triggers, stored procedures, RLS policies, and `EXPLAIN` plans without hiding SQL behind an abstraction.
- **Q2: How do you prevent SQL Injection if you write raw SQL?**
  > Every user input is passed as a bound parameter (`$1, $2`) via `pg`, never string-concatenated. Dynamic table/column identifiers are validated against strict server-side allowlists.
- **Q3: Why have both `Match_Teams` and `Match_Results`?**
  > A match is scheduled before it is played. `Match_Teams` stores the participating teams in a fixture; `Match_Results` stores the final scores and winner flag only after completion (avoiding NULL-heavy tables).
- **Q4: What happens if a match result insert fails halfway?**
  > Result recording runs inside an ACID transaction (`BEGIN` ... `COMMIT`). If any insert or trigger fails, `ROLLBACK` undoes both the result and the trigger-awarded team points atomically.
- **Q5: What is Row Level Security (RLS) and where did you use it?**
  > RLS enforces authorization inside PostgreSQL itself, not just in Node.js. On `roster_transfer_requests`, policies ensure standard users can only read/update their own rows while admins can review all rows.
- **Q6: How did you verify performance and security?**
  > We ran `gitleaks` (0 leaked secrets), `semgrep` (0 security issues), `npm audit` (0 vulnerabilities), backup & restore drills on Neon, Vitest unit/integration tests, and 48 Playwright E2E/accessibility checks (LCP 372 ms, CLS 0).
