# Harden Report — Arena Control

**Date:** 2026-12-13 · **Database:** Live Neon Postgres (`sslmode=verify-full`) · **Status:** PASS

## 1. Security, Secrets & Dependency Scans (Pass A)

| Check | Tool / Method | Result | Notes |
| --- | --- | --- | --- |
| Git history secrets | `gitleaks detect --no-banner` | PASS (0 real secrets) | Only doc placeholder `YOUR_TOKEN` in `backend/README.md` |
| Client bundle secrets | `gitleaks detect --source frontend/dist --no-git` | PASS (0 leaks) | 784 KB bundle scanned clean |
| Env boot validation | `npm --prefix backend run env:check` | PASS | Zod rejects blank/dummy/placeholder values at boot |
| Static SAST | `semgrep scan --config p/javascript --no-git-ignore` | PASS (0 findings) | 74 rules across 67 JS/TS source files |
| Dependency audit | `npm audit` (`backend` & `frontend`) | PASS (0 vulns) | Patched `react-router-dom@7.18.7`, `vitest@5.1.2`, `minimatch` |
| Prod HTTP headers | `NODE_ENV=production` HTTP check (`:3100`) | PASS | Enforced CSP (`script-src 'self'; frame-ancestors 'none'`), HSTS (`max-age=31536000`), `nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy`, `Permissions-Policy` |
| Prod `/dev/kit` gate | `GET /dev/kit` (`NODE_ENV=production` & `vite preview`) | PASS (`404`) | Returns HTTP 404 + `X-Robots-Tag: noindex` |

## 2. Attack, Role-Isolation, SSRF & Rate-Limit Suite

| Vector | Test Coverage | Result |
| --- | --- | --- |
| Anonymous & wrong-role (`401`/`403`) | `harden-security.test.ts`, `rosters.test.ts` | PASS — Anonymous gets `401`; `viewer_demo` gets `403` on `/api/v1/admin/*`, `/api/users`, `/api/query/*`, `/api/teams` writes, `/api/v1/rosters/locks/*` |
| User A vs User B IDOR | `rosters.test.ts` | PASS — Isolated viewer cannot list or cancel another viewer's transfer request (`403`) |
| Role-pure `/admin` routing | `admin.spec.ts`, `rosters.spec.ts`, `vql.spec.ts` | PASS — Admin lands on `/admin`; viewer redirected to `/dashboard`; zero user widgets in `/admin` |
| Mass assignment & bcrypt 72B cap | `auth.routes.js`, `users.routes.js`, `harden-security.test.ts` | PASS — Unknown body keys return `400`; passwords enforced at 12–72 UTF-8 bytes |
| SQLi & multi-statement blocking | `security-validator.test.js`, `harden-security.test.ts` | PASS — Parameterized queries, read-only transaction + 5s timeout, extended protocol, AST/validator block |
| Upload MIME & magic-byte spoof | `admin.routes.js`, `harden-security.test.ts` | PASS — Verifies PNG/JPEG/WebP binary headers and `<= 512 KiB` byte cap |
| CSV formula & XSS neutralization | `admin.routes.js`, `harden-security.test.ts` | PASS — React text escaping + strict CSP + leading `'` on `=`, `+`, `-`, `@` CSV cells |
| Webhook/Mail SSRF & DNS rebinding | `automation-runner.js`, `ssrf.test.ts` | PASS — Blocks non-HTTPS, credentials, `localhost`/`.internal`, RFC1918, loopback, link-local/`169.254.169.254`, IPv6 private, and private DNS resolution |
| Rate-limit burst (`429`) | `server.js` (`/api/query`), `auth.routes.js` (`/login`), `site.routes.js` (`/signup`) | PASS — Verified live `429` burst response on `/api/query` + failed-login brute-force limiter (`max: 15 / 15m`) |

## 3. 14-Point Production DB + RLS & Backup Audit

| Requirement | Implementation & Verification |
| --- | --- |
| 1–2. FKs, Unique & Check constraints | Enforced across `001_arena`..`008_harden_indexes` (partial unique `uq_roster_transfer_pending`, date/score/status checks) |
| 3–4. FK/Filter Indexes & Zero N+1 | Added `008_harden_indexes` (`admin_audit`, `sections`, `roster_locks`, `roster_transfer_requests`); `GET /v1/rosters/overview` & `/v1/site` run in 1 aggregated SQL roundtrip |
| 5. Connection pooling & TLS | `pg.Pool` (`max: 10`, `idleTimeoutMillis: 30000`, `connectionTimeoutMillis: 10000`, `sslmode=verify-full` on Neon) |
| 6. Row Level Security (RLS) | Active on `roster_transfer_requests` (`rtr_admin_all`, `rtr_owner_select`, `rtr_owner_insert`, `rtr_owner_update`) with transaction-scoped `arena.user_id` & `arena.role` |
| 7–8. Reversible migrations & rollback | `001`..`008` `.up.sql`/`.down.sql`; live rollback rehearsed via `neon-migrate.js down 008_harden_indexes --confirm-rollback` then re-applied |
| 9. Backup & restore drill | `npm --prefix backend run db:backup` (22 tables, SHA-256 verified) + `db:restore:drill` (transactional `BEGIN...ROLLBACK` restore verified live) |
| 10–11. ACID transactions & locking | `transaction()` helper, `pg_advisory_xact_lock`, `FOR UPDATE` / `FOR SHARE` / `SKIP LOCKED` on transfers, locks, deletions, and automations |
| 12–14. Soft deletes & cursor pagination | `deleted_at` on `roster_transfer_requests`; cursor pagination on `/api/v1/admin/:name` and `/api/v1/rosters/overview` |

## 4. 20-Point Legal, Privacy, Trust & Error Monitoring Audit

- **DB-Editable Legal Pages:** `/privacy`, `/terms`, `/cookies` live from `legal_documents` (app is 100% free; zero hidden fees, fake reviews, or dark patterns).
- **Consent & Minimization:** Opt-in `CookieConsentBanner` (optional off by default, withdrawable in footer); unchecked `/signup` consent checkbox storing `consent_at`; minimal account fields.
- **Self-Serve Deletion & Unsubscribe:** `/account` deletion request -> Admin two-step approve/fulfill scrubbing user, `query_log`, and `audit_log`; RFC 8058 `List-Unsubscribe-Post` signed HTTPS unsubscribe on outbound automation emails.
- **Media, A11y & Fonts:** Self-hosted OFL fonts (`Instrument Serif`, `Inter`, `IBM Plex Mono`) + original inline SVG `BracketSheet`; required `alt` text on uploaded CMS images; 0 serious/critical axe-core violations across all routes.
- **Error Monitoring Hook:** Optional `SENTRY_DSN` / `VITE_SENTRY_DSN` wired in `backend/src/utils/sentry.js` (`errorHandler`) and `frontend/src/lib/telemetry.ts` (`RouteErrorBoundary`), no-op when unset.

## 5. Performance, SEO & Multi-Viewport Audit (Pass B)

| Metric / Check | Target | Measured (`vite preview` + Prod `:3100`) |
| --- | --- | --- |
| Lazy `/admin` chunk on public `/` | 0 requests | PASS — `0` `ControlPlane-*` requests on `/`; separate 21.14 kB chunk loads only on `/admin` |
| Core Web Vitals (`/` built preview) | LCP `< 2500 ms`, CLS `< 0.1` | PASS — **LCP `372 ms`**, **CLS `0`**, **TTFB `2 ms`** (preloaded WOFF2 fonts) |
| Accessibility (axe-core) | 0 critical/serious | PASS — 0 violations across all ready desktop & mobile VQL routes (48/48 passed) |
| DB-Driven SEO / OG / JSON-LD | Title, desc, OG, canonical, JSON-LD, robots, sitemap | PASS — Dynamic title/meta/OG/canonical + `WebSite`/`WebPage` JSON-LD + `/robots.txt` (`200`) + DB-driven `/sitemap.xml` (`200`) |
| 0px Horizontal Scroll | `360`, `390`, `768`, `1024`, `1440` px | PASS — 35/35 route × viewport checks measured `0px` horizontal overflow |
