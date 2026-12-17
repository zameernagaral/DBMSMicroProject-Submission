# Live Website Demo Script — 4 Members (99% DBMS Focus)

**Live Website:** https://dbmsmicroproject-submission.onrender.com  
**Rule:** Stay on the live website the whole time. Every click demonstrates a real **PostgreSQL 16 (Neon)** DBMS concept. Only **Member 1** spends ~20 seconds on the non-DBMS stack — the remaining **99% is pure DBMS**.

---

## Quick Division of Roles (Total Time: ~8–10 Minutes)

| Member | Website Pages to Click | DBMS Topics Owned |
| --- | --- | --- |
| **Member 1** | `/` -> `/login` -> `/dashboard` -> `/teams` -> `/players` -> `/sponsors` | Tiny stack intro (20s), 28-table Schema, **1NF/2NF/3NF Normalization**, Primary/Foreign Keys, **Many-to-Many Junction Tables**, `JOIN`s |
| **Member 2** | `/tournaments` -> `/matches` -> `/leaderboard` | **Stored Procedures** (`sp_register_team`, `sp_schedule_match`, `sp_record_result`), **Points Trigger**, **ACID Transactions**, **3 SQL Views** |
| **Member 3** | `/rosters` -> `/admin` (Rosters tab) | **Row Level Security (RLS)**, **Concurrency Control** (Advisory Locks + Partial Unique Index), **Active Roster Trigger** |
| **Member 4** | `/queries` (SQL Query Lab) -> `/admin` (Audit / CMS) | Live **SQL + `EXPLAIN` Indexing Demo**, **Read-Only DB Role** (SQLi & destructive query block), **Delete Audit Triggers** (15 tables), Migrations & Backups |

---

## Pre-Demo Setup (30 Seconds Before Calling Sir)
1. Open **https://dbmsmicroproject-submission.onrender.com** in one browser tab (logged out on `/`).
2. Keep a second incognito window ready (or switch accounts cleanly) for **Admin** login so you don't waste time typing.
3. Have **Member 4's 3 SQL queries** copied or ready to paste in `/queries`.

---

## Member 1 — Schema, 3NF Normalization & Relational Modeling
**Pages to click:** `/` -> `/login` (sign in as `viewer`) -> `/dashboard` -> `/teams` -> `/players` -> `/sponsors`

### Step 1: On `/` (Home Page) — *The ONLY tiny non-DBMS part (~20 sec)*
- **What to say to Sir:**
  > "Good morning Sir. This is **Arena Control**, our Esports Tournament DBMS deployed live on Render with **PostgreSQL 16 on Neon**. For the stack, React handles the UI and Express handles the API, but we intentionally used **no ORM** — every button on this website executes **raw parameterized SQL** directly on PostgreSQL. Even this homepage text and schedule is loaded live from database tables (`site_settings`, `pages`, `sections`), with zero hardcoded data."

### Step 2: Sign in at `/login` -> lands on `/dashboard`
- **What to say to Sir:**
  > "When we log in, Express queries the `Users` table, checks the `bcryptjs` password hash, and enforces role-based access (`viewer` vs `admin`). Because this is a `viewer` account, it routes strictly to `/dashboard`. All summary cards here run live `COUNT` and aggregate queries across our **28 normalized PostgreSQL tables**."

### Step 3: Click `/teams`, then `/players`, then `/sponsors`
- **What to say to Sir:**
  > "Sir, our database is strictly in **Third Normal Form (3NF)**.
  > - On `/teams`, each team stores `game_id` and `coach_id` as **Foreign Keys** instead of repeating game or coach details — eliminating update anomalies and transitive dependencies. The table you see on screen is rendered using SQL `INNER JOIN` / `LEFT JOIN` across `Teams`, `Games`, and `Coaches`.
  > - On `/players` and `/sponsors`, we resolve **Many-to-Many relationships** using dedicated junction tables: `Team_Members` (connecting `Players` and `Teams` with `join_date` and `leave_date`) and `Tournament_Sponsors` (connecting `Tournaments` and `Sponsors` with `sponsorship_amount`). Every relationship attribute lives in its junction table, never duplicated."
- **Handoff:** *"Now [Member 2] will show how tournaments, matches, stored procedures, triggers, and views work on this schema."*

### Likely Questions from Sir for Member 1
- **Q: Why didn't you use Prisma or MongoDB?**  
  A: Because a relational DBMS with raw SQL lets us enforce strict foreign keys, 3NF integrity, PL/pgSQL triggers, stored procedures, and Row Level Security directly in the database.
- **Q: How is SQL Injection prevented if you write raw SQL?**  
  A: Every user input is bound as a parameterized query (`$1, $2`) via `pg`, and table/column names come only from fixed server allowlists.

---

## Member 2 — Stored Procedures, Triggers, Transactions & Views
**Pages to click:** `/tournaments` -> `/matches` -> `/leaderboard`

### Step 1: Click `/tournaments`
- **What to say to Sir:**
  > "Sir, on `/tournaments`, each row joins `Tournaments` with `Games` and `Venues` via foreign keys. When a team registers for a tournament, we don't just run a raw `INSERT` — we call our PL/pgSQL **Stored Procedure `sp_register_team`**. Inside PostgreSQL, it validates four business rules: the tournament exists, the team exists, the tournament status is open for registration, and the team's `game_id` matches the tournament's `game_id`. The composite primary key `(tournament_id, team_id)` on `Tournament_Teams` guarantees a team can never register twice."

### Step 2: Click `/matches`
- **What to say to Sir:**
  > "On `/matches`, notice we separated scheduling from scoring into two tables: `Match_Teams` (participants in a scheduled fixture) and `Match_Results` (scores and winner flag once played). This avoids storing `NULL` scores for upcoming matches.
  > - Scheduling uses **`sp_schedule_match`** and recording final scores uses **`sp_record_result`** inside an **ACID Transaction (`BEGIN` ... `COMMIT`)**.
  > - The moment a winning row is inserted into `Match_Results`, our PostgreSQL **Trigger `trg_match_results_points_after_insert`** (`arena_award_points()`) automatically adds **+3 points** to that team in the `Teams` table. Because it runs inside the same transaction, if any step fails, **`ROLLBACK`** undoes both the match result and the trigger-updated points — zero partial data."

### Step 3: Click `/leaderboard`
- **What to say to Sir:**
  > "Finally, `/leaderboard` is powered directly by our **3 PostgreSQL Views**: `v_team_leaderboard`, `v_player_stats`, and `v_tournament_standings`. Instead of rewriting complex `JOIN`, `GROUP BY`, `HAVING`, and ranking queries in application code, the views store reusable, consistent aggregation logic inside the database."
- **Handoff:** *"Next, [Member 3] will demonstrate Row Level Security and concurrency control on the Roster Transfers page."*

### Likely Questions from Sir for Member 2
- **Q: Difference between a View and a Table?**  
  A: A view is a virtual saved query — it doesn't duplicate data, it always reflects live updates from base tables like `Match_Results` and `Teams`.
- **Q: Why put points calculation in a Trigger instead of Node.js?**  
  A: Placing it in an `AFTER INSERT` trigger guarantees points stay consistent even if a result is inserted from another client or SQL console, and it participates in the same ACID transaction.

---

## Member 3 — Row Level Security (RLS), Concurrency & Roster Triggers
**Pages to click:** `/rosters` (as `viewer`), then log in as `admin` -> `/admin` (Rosters section)

### Step 1: Click `/rosters` (still logged in as `viewer`)
- **What to say to Sir:**
  > "Sir, `/rosters` demonstrates our advanced PostgreSQL security and concurrency features on `roster_transfer_requests` and `roster_locks`.
  > - First, we enabled native PostgreSQL **Row Level Security (RLS)** on `roster_transfer_requests` with **4 policies**: `rtr_owner_select`, `rtr_owner_insert`, `rtr_owner_update`, and `rtr_admin_all`. Even if someone tried to query another user's transfer request, **PostgreSQL itself filters the rows** based on the session's user ID and role — security is enforced at the database engine level, not just in backend code."

### Step 2: Submit a Transfer Request (or point to the form & status badges)
- **What to say to Sir:**
  > "Second, to handle **concurrency and race conditions**, if two requests try to transfer the same player into the same tournament at the exact same millisecond, PostgreSQL blocks the duplicate using:
  > 1. **Advisory Locks** inside the transaction, and
  > 2. A **Partial Unique Index (`uq_roster_transfer_pending`)** that allows only one `pending` transfer per player/tournament at a time.
  > - Also, when a transfer is approved and updates `Team_Members`, our **Trigger `trg_team_members_active`** (`arena_check_membership()`) fires `BEFORE INSERT OR UPDATE` to guarantee a player can never be active on two teams at the same time."

### Step 3: Sign out -> Sign in as `admin` -> lands automatically on `/admin` -> open Rosters
- **What to say to Sir:**
  > "Notice that logging in as `admin` routes directly to `/admin`. Because the `rtr_admin_all` RLS policy grants full visibility to the admin role, the admin sees all pending requests across users and can approve or reject them transactionally, or lock a tournament's roster via the `roster_locks` table."
- **Handoff:** *"Now [Member 4] will run live SQL queries, `EXPLAIN` index plans, and show our read-only sandbox and delete audit triggers."*

### Likely Questions from Sir for Member 3
- **Q: What is a Partial Unique Index?**  
  A: An index with a `WHERE` clause (here `WHERE status = 'pending'`). It enforces uniqueness only for pending requests while still allowing past approved/rejected history rows for the same player.
- **Q: Why use RLS if you already have JWT middleware in Express?**  
  A: Defense-in-depth — RLS prevents IDOR (Insecure Direct Object Reference) bugs at the database layer even if an API route forgets a `WHERE user_id = $1` check.

---

## Member 4 — Live SQL Query Lab, Indexing (`EXPLAIN`), Read-Only Role & Audit Triggers
**Pages to click:** Stay logged in as **`admin`** -> click **`SQL Editor`** directly in the Admin top navbar (`/admin/sql`) -> then click **`Overview`** (`/admin`)

### Step 1: Click **`SQL Editor`** in the Admin Navbar (`/admin/sql`)
1. The page opens directly onto the **`SQL Editor`** tab with the live **`Schema`** browser on the right (showing all 28 tables, PKs, FKs, and indexes) and **`DBMS concepts`** presets on the left.
2. **Run these 3 live queries in the `SQL Editor` in front of Sir:**

   **Query 1 — Prove Live Views & Query Logging:**
   ```sql
   SELECT * FROM v_team_leaderboard LIMIT 5;
   ```
   - **Say to Sir:** *"This runs directly against our PostgreSQL view `v_team_leaderboard`, and every execution is logged in `Query_Log` with execution time."*

   **Query 2 — Prove Indexing with `EXPLAIN`:**
   ```sql
   EXPLAIN SELECT * FROM Teams WHERE game_id = 1 ORDER BY points DESC;
   ```
   - **Say to Sir:** *"We created **25+ B-tree and composite indexes** across our migrations (`001`, `007`, `008`) — such as `idx_teams_game_points`, `idx_matches_schedule`, and `idx_rtr_status_created`. `EXPLAIN` shows the PostgreSQL query planner's execution plan."*

   **Query 3 — Prove Database-Level Security (Destructive Query Blocked):**
   ```sql
   DELETE FROM Teams;
   ```
   - **Say to Sir:** *"Watch what happens when even an admin tries a destructive query in the Query Lab — it is immediately blocked. Why? Because `/queries` uses a **dedicated read-only PostgreSQL role** (principle of least privilege), statement validation allowing only `SELECT`/`WITH`/`EXPLAIN`, and a **5-second `statement_timeout`**."*

### Step 2: Open `/admin` -> Show Audit / Collections / Settings
- **What to say to Sir:**
  > "Finally, in `/admin`, whenever any record is deleted across our **15 core tables**, our `BEFORE DELETE` **Audit Trigger (`trg_audit_delete`)** automatically captures the actor's user ID, timestamp, and the full deleted row as JSON (`row_to_json(OLD)`) into `Audit_Log`. Similarly, `site_revision` triggers automatically bump the revision counter whenever CMS or legal tables change. All schema changes are managed through **8 reversible SQL migrations** (`001_up/down` to `008_up/down`), and we verified full **backup and restore drills** on Neon. Thank you Sir, we are ready for questions!"

### Likely Questions from Sir for Member 4
- **Q: What happens if a user writes a slow Cartesian join in the Query Lab?**  
  A: PostgreSQL's `statement_timeout` aborts it after 5 seconds, and API rate limiting prevents flooding.
- **Q: Why store deleted rows as JSON in `Audit_Log`?**  
  A: One single `Audit_Log` table and one trigger function (`arena_audit_delete`) can audit all 15 different tables regardless of their different column structures.
