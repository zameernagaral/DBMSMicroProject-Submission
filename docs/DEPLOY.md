# Deployment & Operations Guide — Arena Control

Arena Control builds into a single Node.js service (`NODE_ENV=production`) where Express serves both `/api/*` and the compiled `frontend/dist` SPA, backed by Neon Postgres.

## 1. Production Readiness Checklist

- **Database:** Managed PostgreSQL (Neon) with `sslmode=verify-full` — no SQLite or ephemeral local storage.
- **No `localhost` in Production:** Frontend defaults to same-origin `/api` when `VITE_API_URL` is unset; Express disables the `localhost:5173` CORS fallback and enables `trust proxy` when `NODE_ENV=production`.
- **Hosting License Check:** Personal/portfolio/academic projects fit free tiers (Render Free, Railway Trial, Fly.io, Cloudflare). If you monetize or run commercially, use a paid commercial plan (never Vercel Hobby for commercial use).
- **DB Idle / Pause Behavior:** Neon free tier scales compute to zero after inactivity (~500 ms cold wake, never deletes data). If using Supabase free tier instead, note it pauses after 7 days of inactivity.
- **AWS / GCP Note:** If deploying to AWS/GCP, use a least-privilege IAM role and set a monthly billing budget alert before go-live.

## 2. Generate Fresh Production Secrets

Run this 3 times locally (never commit the output) to generate unique 64-character hex secrets for `AUTH_SECRET`, `JWT_SECRET`, and `WEBHOOK_SIGNING_SECRET`:

```bash
openssl rand -hex 32
openssl rand -hex 32
openssl rand -hex 32
```

## 3. Required & Optional Environment Variables

Paste these into your hosting provider's Environment / Secrets dashboard (never commit real values):

| Variable | Scope | Required | Purpose |
| --- | --- | --- | --- |
| `NODE_ENV` | Runtime | Yes | Set to `production` (enables HSTS, strict CSP, static SPA serving, and `404` on `/dev/kit`) |
| `PORT` | Runtime | Auto | Injected by host (defaults to `3000`) |
| `DATABASE_URL` | Runtime | Yes | Pooled Neon Postgres URL (`-pooler` host, `sslmode=verify-full`) |
| `DATABASE_URL_UNPOOLED` | Migrations | Yes (local/CI) | Direct Neon Postgres URL (no `-pooler`) used by `db:migrate` |
| `READONLY_DATABASE_URL` | Runtime | Recommended | Read-only Postgres role URL for SQL Query Lab (`npm --prefix backend run db:query-role`) |
| `AUTH_SECRET` | Runtime | Yes | Fresh 32+ char hex secret (`openssl rand -hex 32`) |
| `JWT_SECRET` | Runtime | Yes | Fresh 32+ char hex secret (`openssl rand -hex 32`) |
| `WEBHOOK_SIGNING_SECRET` | Runtime | Yes | Fresh 32+ char hex secret (`openssl rand -hex 32`) |
| `JWT_EXPIRES_IN` | Runtime | No | Token lifetime (default `8h`) |
| `CORS_ORIGIN` | Runtime | Only if split host | Exact HTTPS frontend origin if API and UI are hosted separately |
| `SENTRY_DSN` | Runtime | Optional | Sentry HTTPS ingest DSN for backend error tracking |
| `VITE_SENTRY_DSN` | Build-time | Optional | Sentry HTTPS ingest DSN for browser error boundary |
| `AUTOMATION_WEBHOOK_URL` | Runtime | Optional | Trusted HTTPS webhook endpoint (SSRF-guarded) |
| `AUTOMATION_MAIL_URL` | Runtime | Optional | Trusted HTTPS mail relay endpoint |
| `AUTOMATION_MAIL_TOKEN` | Runtime | Optional | Bearer token for mail relay |
| `AUTOMATION_MAIL_TO` | Runtime | Optional | Operator alert recipient email |
| `AUTOMATION_PUBLIC_ORIGIN` | Runtime | Optional | Live `https://<your-domain>` for confirmation & unsubscribe links |

### Build & Start Commands (Host Dashboard)

- **Install & Build Command:** `npm ci && npm --prefix backend ci && npm --prefix frontend ci --include=dev && npm --prefix frontend run build`
- **Start Command:** `npm --prefix backend start`
- **Health Check Path:** `/api/v1/healthz`

## 4. Database Migrations & Seed (Run Locally Against Prod)

```bash
DATABASE_URL="<PROD_POOLED_URL>" DATABASE_URL_UNPOOLED="<PROD_UNPOOLED_URL>" \
AUTH_SECRET="<SECRET>" JWT_SECRET="<SECRET>" WEBHOOK_SIGNING_SECRET="<SECRET>" \
npm --prefix backend run db:migrate

DATABASE_URL="<PROD_POOLED_URL>" DATABASE_URL_UNPOOLED="<PROD_UNPOOLED_URL>" \
AUTH_SECRET="<SECRET>" JWT_SECRET="<SECRET>" WEBHOOK_SIGNING_SECRET="<SECRET>" \
SEED_ADMIN_EMAIL="<ADMIN_EMAIL>" SEED_ADMIN_PASSWORD="<STRONG_12+_PASS>" \
SEED_USER_EMAIL="<USER_EMAIL>" SEED_USER_PASSWORD="<STRONG_12+_PASS>" \
npm --prefix backend run db:seed
```

## 5. Rollback Commands

- **Application Rollback:** Redeploy the previous known-good commit or tag (`v4-hardened`) from your host dashboard, or revert on `main`:
  ```bash
  git checkout main && git revert --no-edit HEAD && git push origin main
  ```
- **Schema Rollback (Single Migration):**
  ```bash
  DATABASE_URL="<PROD_POOLED_URL>" DATABASE_URL_UNPOOLED="<PROD_UNPOOLED_URL>" \
  AUTH_SECRET="<SECRET>" JWT_SECRET="<SECRET>" WEBHOOK_SIGNING_SECRET="<SECRET>" \
  node backend/scripts/neon-migrate.js down 008_harden_indexes --confirm-rollback
  ```

## 6. Backup & Restore Commands

- **Create Verified JSON Snapshot (22 tables + SHA-256 checksum):**
  ```bash
  npm --prefix backend run db:backup
  ```
- **Verify Snapshot Integrity & Transactional Restore Drill:**
  ```bash
  npm --prefix backend run db:restore:drill
  ```
- **Point-in-Time Recovery (Neon):** Use **Neon Console -> Branches -> Restore** to create a branch at any timestamp within your retention window, verify data, and swap `DATABASE_URL`.
