# Arena Control — Esports Management System

A full-stack esports operations and tournament management app built on PostgreSQL (Neon), Express, and React. It manages games, teams, rosters, transfer requests, tournaments, fixtures, results, sponsors, a read-only SQL Query Lab, and a role-isolated `/admin` control plane — using raw parameterized SQL with Row Level Security (no ORM).

*Originally based on [Atharv Joshi's Arena Control DBMS project](https://github.com/coder-joshi/DBMS-MICRO-PROJECT).*

- **Live Demo:** https://dbmsmicroproject-submission.onrender.com
- **Deploy Guide:** [docs/DEPLOY.md](docs/DEPLOY.md) · **Security & Perf Audit:** [docs/HARDEN-REPORT.md](docs/HARDEN-REPORT.md)

## Architecture

```mermaid
flowchart LR
  Browser["Browser (React + Vite SPA)"] -->|HTTPS| Server["Node / Express Server"]
  Server -->|"Static /dist (Prod)"| Browser
  Server -->|"/api/* (Pooled TLS + RLS)"| NeonDB[("Neon Postgres")]
  Server -->|"/api/query (Read-Only Role)"| NeonDB
  Server -.->|"Signed Webhooks / Mail (SSRF-guarded)"| External["Automation Endpoints"]
  Server -.->|"Optional SENTRY_DSN"| Sentry["Error Monitoring"]
```

## Stack

- **Frontend:** React 18, TypeScript, Vite, Tailwind CSS, CodeMirror 6 (SQL editor)
- **Backend:** Node.js 22, Express 4, `pg` (pooled TLS), Zod env validation, `bcryptjs`, `jsonwebtoken`
- **Database:** PostgreSQL 16 on Neon (`sslmode=verify-full`, 8 reversible migrations, RLS on `roster_transfer_requests`, dedicated read-only Query Lab role)
- **Testing & Security:** Vitest (unit & integration), Playwright + axe-core (desktop & mobile VQL/E2E), Gitleaks, Semgrep

## Key Features

- **Unified App Shell:** Consistent navigation and design tokens across public program pages, `/dashboard`, `/rosters`, and `/admin`.
- **Strict Role Isolation:** `admin` users route directly to `/admin` (CMS, Theme, Legal, Collections, Users/Privacy, Rosters, Automations, System); standard `viewer` accounts route to `/dashboard`.
- **Roster Transfers & Locks:** Transactional roster transfer requests protected by Postgres RLS and advisory locks.
- **SQL Query Lab:** Sandboxed read-only SQL runner with AST validation, 5-second statement timeout, and rate limiting.

## Local Setup

```bash
# 1. Install dependencies
npm install && npm --prefix backend install && npm --prefix frontend install

# 2. Configure environment (copy templates and fill real values)
cp backend/.env.example backend/.env
cp frontend/.env.example frontend/.env

# 3. Validate env, apply migrations, and seed initial data
npm --prefix backend run env:check
npm --prefix backend run db:migrate
npm --prefix backend run db:seed

# 4. Run API (port 3000) and Vite dev server (port 5173) in separate terminals
npm --prefix backend run dev
npm --prefix frontend run dev
```

### Verification Commands

```bash
npm --prefix frontend run lint && npm --prefix frontend run typecheck
npm --prefix frontend run test
npm --prefix frontend run build
npm --prefix frontend run vql
```

## Screenshots

| Public Program (`/`) | Admin Control Plane (`/admin`) |
| --- | --- |
| `![Public Program](docs/screenshots/home.png)` | `![Admin Control Plane](docs/screenshots/admin.png)` |

| Roster Transfers (`/rosters`) | Mobile View (`390px`) |
| --- | --- |
| `![Roster Transfers](docs/screenshots/rosters.png)` | `![Mobile View](docs/screenshots/mobile.png)` |
