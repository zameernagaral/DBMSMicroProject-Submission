# PPT Generation Prompt — Arena Control (DBMS Micro-Project)

Copy the prompt inside the code block below and paste it into **Gamma.app**, **ChatGPT**, **Claude**, **Gemini**, or **PowerPoint Copilot** to generate a clean, viva-ready 12-slide presentation.

> **Tip:** Replace the bracketed placeholders `[Team Member Names]`, `[Roll Numbers]`, `[College / Department Name]`, and `[Guide / Professor Name]` before running.

---

## Ready-to-Paste Prompt

```text
Create a clean, academic yet modern 12-slide PowerPoint presentation (16:9 widescreen) for a college Database Management Systems (DBMS) Micro-Project presentation and viva.

### Project Metadata
- Project Title: Arena Control — Esports Operations & Tournament Management System
- Live Deployed URL: https://dbmsmicroproject-submission.onrender.com
- Team Members: [Team Member 1 (Roll No)], [Team Member 2 (Roll No)]
- Course / Subject: Database Management Systems (DBMS) Micro-Project
- Institution / Department: [College / Department Name]
- Guided By: [Guide / Professor Name]

### Visual & Tone Guidelines
- Style: Clean technical presentation (dark slate or crisp light editorial theme, high contrast, subtle accent color, zero clutter).
- Rule: Maximum 4–5 short bullets per slide (<=12 words per bullet). Prefer diagrams, tables, and visual callouts over paragraphs.
- Include concise **Speaker Notes** (2–3 sentences) for every slide so a student can present it smoothly to the professor.

### Exact Slide-by-Slide Structure

**Slide 1 — Title Slide**
- Title: Arena Control: Esports Operations & Tournament Management System
- Subtitle: A Normalized PostgreSQL (Neon) + Express + React DBMS Application (No ORM)
- Metadata: Team Names, Roll Numbers, Department, Guide Name, Live URL.

**Slide 2 — Problem Statement & Objectives**
- Problem: Manual spreadsheets for esports tournaments cause duplicate player entries, scheduling conflicts, inconsistent standings, and zero audit trails.
- Objectives:
  - Enforce data integrity at the database level (3NF, constraints, triggers, procedures).
  - Support concurrent roster transfers safely with Row Level Security (RLS) & transactions.
  - Provide a sandboxed read-only SQL Query Lab for live analytics.
  - Deploy a real, production-hardened web application.

**Slide 3 — System Architecture & Tech Stack**
- Include a clean 3-tier architecture diagram: Browser (React 18 + TS + Vite + CodeMirror 6) -> Express 4 API (Node 22, `pg` pooled TLS, JWT RBAC, Zod) -> PostgreSQL 16 on Neon (Raw Parameterized SQL, No ORM, Read-Only Query Lab Role).
- Highlight deployment: Hosted live on Render + Neon PostgreSQL (`sslmode=verify-full`).

**Slide 4 — ER Model & 3NF Normalization**
- Show core entity groups and relationships:
  - Entities: Games, Players, Coaches, Teams, Venues, Tournaments, Matches, Sponsors, Prizes, Users.
  - Many-to-Many Junction Tables: `Team_Members`, `Tournament_Teams`, `Match_Teams`, `Tournament_Sponsors`.
  - Explain 3NF: Every non-key attribute depends only on its primary key; zero transitive dependencies; relationship attributes live in junction tables (`join_date`, `seed_number`, `sponsorship_amount`).

**Slide 5 — Database Schema Overview (28 Tables, 8 Reversible Migrations)**
- 3-column visual breakdown:
  - Core Competition (14 tables): Games, Teams, Players, Coaches, Tournaments, Matches, Results, Venues, Sponsors, Prizes.
  - Security & Auditing (5 tables): `Users`, `Audit_Log`, `Query_Log`, `admin_audit`, `data_deletion_requests`.
  - Roster Transfers & Live CMS (9 tables): `roster_locks`, `roster_transfer_requests`, `site_settings`, `site_revision`, `pages`, `sections`, `media_assets`, `legal_documents`, `automations`.

**Slide 6 — Views & Stored Procedures (PL/pgSQL)**
- Left side — Views (3):
  - `v_team_leaderboard` (ranked team points & wins)
  - `v_player_stats` (aggregated player match history)
  - `v_tournament_standings` (computed standings per tournament)
- Right side — Stored Procedures (3):
  - `sp_register_team`: Validates game match, registration status & prevents duplicates.
  - `sp_schedule_match`: Validates fixture setup and participants.
  - `sp_record_result`: Atomically records match scores and winner.

**Slide 7 — Database Triggers & Audit Trail**
- Visual trigger cards:
  1. `trg_match_results_points_after_insert`: Automatically adds +3 points to winning team inside the same transaction.
  2. `trg_team_members_active`: Prevents a player from being active on two teams simultaneously.
  3. `trg_audit_delete` (15 tables): Captures actor ID + old row as JSON into `Audit_Log` before any delete.
  4. `site_revision` triggers: Auto-increments cache revision on CMS/legal updates.

**Slide 8 — Transactions, Concurrency & Row Level Security (RLS)**
- Transactions: Match result + points update run atomically (`BEGIN`/`COMMIT`/`ROLLBACK`).
- Concurrency: PostgreSQL advisory locks + partial unique index `uq_roster_transfer_pending` stop race-condition duplicate transfers.
- Row Level Security (RLS) on `roster_transfer_requests`: 4 policies (`rtr_admin_all`, `rtr_owner_select`, `rtr_owner_insert`, `rtr_owner_update`) enforce tenant/owner isolation directly inside Postgres.

**Slide 9 — Sandboxed SQL Query Lab & Indexing**
- SQL Query Lab: Built with CodeMirror 6; runs on a dedicated **read-only PostgreSQL role** with AST/keyword validation (`SELECT`/`WITH`/`EXPLAIN` only), 5s `statement_timeout`, and rate limiting.
- Indexing: 25+ strategic B-tree & composite indexes (`idx_teams_game_points`, `idx_matches_schedule`, `idx_rtr_status_created`) verified with `EXPLAIN`.

**Slide 10 — Key Application Screens (UI & Role Isolation)**
- Show 4 screenshot placeholders with labels:
  1. Public Program (`/`) — DB-driven schedule & standings.
  2. Roster Transfers (`/rosters`) — RLS-protected user workflow.
  3. SQL Query Lab (`/query-lab`) — Live read-only SQL editor.
  4. Role-Isolated Admin Control Plane (`/admin`) — Unified App Shell for CMS, Rosters, Collections, Users & Automations.

**Slide 11 — Testing, Security Hardening & Performance**
- Metric table / badges:
  - Security: Parameterized SQL (`$1`), JWT RBAC, SSRF guard, Gitleaks (0 secrets), Semgrep (0 issues), `npm audit` (0 vulns).
  - Reliability: Reversible migrations (`up`/`down`), automated Neon backup & restore drills.
  - Testing: Vitest unit/integration suite + 48 Playwright desktop/mobile E2E & axe-core accessibility checks.
  - Performance: Lighthouse LCP 372 ms, CLS 0, 0px horizontal overflow (360px–1440px).

**Slide 12 — Conclusion, Future Scope & Live Demo**
- Conclusion: Demonstrates end-to-end relational DBMS design from 3NF modeling to cloud production deployment.
- Future Scope: Bracket auto-generation, real-time WebSocket live scores, multi-region read replicas.
- Call to Action: Live Demo at `https://dbmsmicroproject-submission.onrender.com` — Thank You & Q&A.
```
