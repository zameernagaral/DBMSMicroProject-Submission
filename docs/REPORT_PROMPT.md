# Report Generation Prompt — Arena Control (DBMS Micro-Project)

Use this prompt to generate a complete, academic DBMS Micro-Project report that strictly follows your college's / professor's given format with **100% accurate facts** from our real codebase (zero hallucinated tables or features).

### How to Use
1. Copy the entire prompt inside the code block below.
2. Paste your college's / Sir's **given report format** (Table of Contents, section headings, page limits, font/formatting rules, or rubric) inside the `[PASTE GIVEN REPORT FORMAT HERE]` block.
3. Fill in `[Team Member Names]`, `[Roll Numbers]`, `[College / Department]`, and `[Professor Name]`.
4. Paste into ChatGPT / Claude / Gemini (or right back into this IDE chat) to generate the full report in Markdown or DOCX-ready format.

---

## Ready-to-Paste Prompt

```text
Write a complete, submission-ready academic DBMS Micro-Project Report for the project described in the Verified Project Fact Sheet below.

### STRICT FORMAT REQUIREMENT
Follow the exact section order, headings, numbering, and rubric specified below. Do NOT invent fake tables, fake metrics, or fake features — use ONLY the verified facts provided in the Fact Sheet. Where screenshots or diagrams are required, include clean Mermaid diagrams (ER diagram, Architecture diagram, Schema flowchart) and clearly marked `[INSERT SCREENSHOT: <route & description>]` placeholders.

=== GIVEN REPORT FORMAT ===
[PASTE GIVEN REPORT FORMAT / TABLE OF CONTENTS / RUBRIC HERE]
(If no custom format is pasted, use the Default University DBMS Report Format:
1. Title Page & Certificate / Acknowledgement
2. Abstract
3. Introduction, Problem Statement & Objectives
4. System Requirements & Tech Stack
5. System Architecture (with Mermaid diagram)
6. Database Design: ER Model, 3NF Normalization & Data Dictionary
7. Advanced DBMS Concepts Implemented (Views, Stored Procedures, Triggers, Transactions, Advisory Locks, Row Level Security, Indexing & EXPLAIN)
8. Security, Testing & Performance Verification
9. Implementation & User Interface Overview (with Screenshot Placeholders)
10. Deployment & Live Verification
11. Conclusion & Future Scope
12. References)
===========================

### Student & Institution Metadata
- Project Title: Arena Control — Esports Operations & Tournament Management System
- Live Deployed URL: https://dbmsmicroproject-submission.onrender.com
- Team Members & Roll Numbers: [Name 1 - Roll No], [Name 2 - Roll No]
- Department / College: [Department & College Name]
- Subject: Database Management Systems (DBMS)
- Academic Year / Semester: [Year / Semester]
- Guide / Faculty Name: [Professor Name]

---

### VERIFIED PROJECT FACT SHEET (Use these exact details)

1. **Overview & Design Philosophy**
   - Full-stack esports tournament & operations management system built on **PostgreSQL 16 (Neon Cloud)**, **Node.js 22 / Express 4**, and **React 18 / TypeScript / Vite**.
   - **No ORM:** All database access uses raw, parameterized SQL (`pg` pooled TLS with `sslmode=verify-full`) so relational design, joins, transactions, triggers, and query plans are explicit.
   - Deployed live on **Render** (web service serving Express API + built React SPA) connected to **Neon PostgreSQL**.

2. **Database Schema (28 Tables across 8 Reversible Migrations `001`–`008`)**
   - **Core Esports Entities (3NF, 14 tables):**
     - `Games`, `Players`, `Coaches`, `Teams`, `Venues`, `Tournaments`, `Matches`, `Sponsors`, `Prizes`
     - Many-to-Many Junction Tables: `Team_Members` (stores `join_date`, `leave_date`), `Tournament_Teams` (stores `seed_number`), `Match_Teams` (fixture participants), `Match_Results` (scores & winner flag separated from scheduling to avoid NULL bloat), `Tournament_Sponsors` (sponsorship amounts).
   - **Authentication, Auditing & Privacy (5 tables):**
     - `Users` (roles: `admin`, `viewer`; `bcryptjs` password hashes), `Audit_Log` (JSON snapshots of deleted records + actor user ID), `Query_Log` (SQL Query Lab history), `admin_audit`, `data_deletion_requests`.
   - **Roster Transfers & Live Control Plane CMS (9 tables):**
     - `roster_locks`, `roster_transfer_requests`, `site_settings`, `site_revision`, `pages`, `sections`, `media_assets`, `legal_documents`, `automations`, `automation_logs`, `automation_unsubscribes`.

3. **Normalization (1NF -> 2NF -> 3NF)**
   - **1NF:** Atomic columns, primary keys on every table, no repeating groups.
   - **2NF:** All composite-key junction tables (`Team_Members`, `Tournament_Teams`, `Match_Teams`, `Tournament_Sponsors`) have attributes fully dependent on the whole composite key.
   - **3NF:** Zero transitive dependencies (e.g., `Tournaments` stores `game_id` and `venue_id` foreign keys instead of duplicating game/venue descriptions).

4. **Views (3)**
   - `v_team_leaderboard` — Computes team rankings, wins, and points.
   - `v_player_stats` — Aggregates player participation and statistics across teams/matches.
   - `v_tournament_standings` — Calculates tournament-level wins, scores, and standings from completed `Match_Results`.

5. **Stored Procedures (3, PL/pgSQL)**
   - `sp_register_team(p_tournament_id, p_team_id, p_seed_number)` — Verifies tournament and team exist, checks tournament is open for registration, validates matching `game_id`, and inserts registration (composite key blocks duplicates).
   - `sp_schedule_match(...)` — Schedules a match and links participating teams.
   - `sp_record_result(p_match_id, p_team_1, p_score_1, p_team_2, p_score_2)` — Records match results atomically inside a transaction.

6. **Triggers**
   - `trg_match_results_points_after_insert` (`arena_award_points()`): After a winning row is inserted into `Match_Results`, awards +3 points to the winning team within the same transaction.
   - `trg_team_members_active` (`arena_check_membership()`): Prevents a player from holding active membership on more than one team at the same time.
   - `trg_audit_delete` (`arena_audit_delete()`): Attached `BEFORE DELETE` on 15 core tables; records entity name, entity ID, actor user ID, timestamp, and `row_to_json(OLD)` into `Audit_Log`.
   - `discard_open_deletion_requests`: Cleans up open deletion requests when a user is deleted.
   - `site_settings_revision`, `pages_revision`, `sections_revision`, `legal_revision`, `media_revision`: Maintain cache revision counter in `site_revision`.

7. **Transactions, Concurrency Control & Row Level Security (RLS)**
   - **ACID Transactions:** Match result recording and roster transfer approvals execute inside `BEGIN` / `COMMIT` / `ROLLBACK` blocks.
   - **Concurrency Control:** PostgreSQL advisory locks + partial unique index `uq_roster_transfer_pending` prevent concurrent duplicate pending transfer requests.
   - **Row Level Security (RLS):** Enabled on `roster_transfer_requests` with 4 policies (`rtr_admin_all`, `rtr_owner_select`, `rtr_owner_insert`, `rtr_owner_update`), enforcing owner/admin access control inside PostgreSQL itself.

8. **Indexing & Query Optimization**
   - 25+ B-tree and composite indexes including `idx_teams_game_points`, `idx_players_country`, `idx_members_team_active`, `idx_matches_schedule`, `idx_matches_tournament_status`, `idx_audit_entity_time`, `idx_rtr_requester_created`, `idx_rtr_status_created`, and foreign-key hardening indexes (`008_harden_indexes.up.sql`).
   - Query plans verified using PostgreSQL `EXPLAIN`.

9. **Sandboxed SQL Query Lab**
   - Interactive SQL editor built with CodeMirror 6 (`/query-lab`).
   - Connects via a **dedicated read-only PostgreSQL role** with server-side AST/keyword filtering (permits only `SELECT`, `WITH`, `EXPLAIN`), a 5-second `statement_timeout`, and API rate limiting.

10. **Application Architecture & Role Isolation**
    - **Unified App Shell:** Consistent navigation, typography, and DB-driven theme tokens across public pages (`/`), user routes (`/dashboard`, `/rosters`, `/tournaments`, `/matches`, `/leaderboard`, `/query-lab`), and `/admin`.
    - **Role-Isolated Routing:** Post-login redirect checks `user.role`; `admin` routes directly to `/admin` (CMS, Theme, Legal, Collections, Users/Privacy, Rosters, Automations, System); `viewer` routes to `/dashboard`.

11. **Testing, Security Hardening & Performance Metrics**
    - **Security:** Parameterized SQL (SQLi prevention), JWT + `bcryptjs` auth, RBAC + IDOR tests, SSRF-guarded automation webhooks, strict Zod `.env` validation, Gitleaks (0 secrets), Semgrep (0 findings), `npm audit` (0 vulnerabilities).
    - **Database Resilience:** Reversible `up`/`down` migrations + automated Neon backup (`db:backup`) and restore drill (`db:restore:drill`).
    - **Automated Testing:** Vitest unit & integration suite (6 test files / 11 tests) + Playwright & axe-core E2E/visual/accessibility suite (48 passed across desktop 1440px and mobile 360px–390px).
    - **Performance:** LCP 372 ms, CLS 0, 0px horizontal overflow across 360px–1440px viewports.

### Writing Style Requirements
- Clear, formal academic tone suitable for engineering/CS university evaluation.
- Include concrete SQL snippets (from the Fact Sheet concepts) and Markdown tables for Data Dictionary, Triggers, Views, and Test Results.
- Keep explanations crisp and well-structured with no generic filler.
```
