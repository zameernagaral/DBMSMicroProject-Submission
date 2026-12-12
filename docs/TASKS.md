# Tasks

- [x] `/design` — Direction A approved and visual QA configuration recorded.
- [x] `/scaffold` — Shared shell and dev kit implemented. Desktop and mobile VQL passed.
- [x] `/build-ui` — Neon-backed public program, account flows, and shared shell verified. Gate 1 passed with 32 desktop and mobile Playwright checks.
- [x] `/admin` — Role-pure, unified-shell Control Plane (CMS, Theme, Legal, Collections, Users/Privacy, Automation Hub, System) verified with live Playwright E2E and VQL checks (43 passed, 1 mobile duplicate intentionally skipped).
- [x] `/feature` — Team Roster & Transfer Requests slice implemented and verified on `feat/roster-transfers` (`007_roster_transfers` migration, RBAC/IDOR API, `/rosters` + `/admin/rosters` UI, Vitest + Playwright E2E & VQL).
- [x] `/critique` — Gate 2 passed; 5 approved polish edits applied (mobile roster lists, admin badges/timestamps, filter alignment, dashboard hierarchy + roster shortcut, deletion-request labels). VQL: 48 passed, 2 skipped.
- [x] `/harden` — Pass A (gitleaks, semgrep, 0 npm vulns, SSRF/RBAC/IDOR/429 suite, `008_harden_indexes` + rollback & backup/restore drills, 20-point legal audit, optional `SENTRY_DSN` hook) and Pass B (LCP 372 ms, CLS 0, DB-driven SEO/OG/JSON-LD/sitemap/robots, 360–1440px 0px overflow, VQL 48 passed) recorded in `docs/HARDEN-REPORT.md`.
- [x] `/deploy` — Pinned CI/CD workflow (`.github/workflows/ci.yml`), production proxy/CORS config, `README.md`, `docs/DEPLOY.md`, and live Render + Neon Postgres deployment verified at `https://dbmsmicroproject-submission.onrender.com` (`/api/v1/healthz` OK, `/dev/kit` 404, role-pure `/admin` CMS roundtrip).
