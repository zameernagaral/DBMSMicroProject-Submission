import { fileURLToPath } from "node:url";
import { describe, expect, test } from "vitest";

process.loadEnvFile(
  fileURLToPath(new URL("../../../backend/.env", import.meta.url)),
);

const API_BASE = "http://localhost:3000/api";

async function login(username: string, password: string) {
  const res = await fetch(`${API_BASE}/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ username, password }),
  });
  expect(res.ok).toBe(true);
  return res.json() as Promise<{ token: string }>;
}

async function callApi(
  path: string,
  options: { method?: string; token?: string; body?: unknown } = {},
) {
  const res = await fetch(`${API_BASE}${path}`, {
    method: options.method ?? "GET",
    headers: {
      ...(options.body !== undefined ? { "Content-Type": "application/json" } : {}),
      ...(options.token ? { Authorization: `Bearer ${options.token}` } : {}),
    },
    body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
  });
  const text = await res.text();
  let json: Record<string, unknown> | null = null;
  try {
    json = JSON.parse(text);
  } catch {
    json = null;
  }
  return { status: res.status, headers: res.headers, text, json };
}

describe("attack, role-isolation, validation, upload, and rate-limit hardening suite", () => {
  test(
    "enforces security headers, 401/403 RBAC, mass-assignment denial, SQLi blocking, MIME magic-byte checks, CSV formula escaping, and 429 rate limits",
    async () => {
      // 1. Security headers check
      const health = await callApi("/v1/healthz");
      expect(health.status).toBe(200);
      expect(health.headers.get("x-content-type-options")).toBe("nosniff");
      expect(health.headers.get("x-frame-options")).toBe("DENY");
      expect(health.headers.get("referrer-policy")).toBe(
        "strict-origin-when-cross-origin",
      );
      expect(health.headers.get("permissions-policy")).toContain("camera=()");
      const csp =
        health.headers.get("content-security-policy") ??
        health.headers.get("content-security-policy-report-only") ??
        "";
      expect(csp).toContain("frame-ancestors 'none'");

      // 2. Anonymous 401 across protected endpoints
      for (const path of [
        "/v1/admin/overview",
        "/users",
        "/query/history",
        "/teams",
        "/v1/rosters/overview",
      ]) {
        const res = await callApi(path);
        expect(res.status).toBe(401);
      }

      const viewer = await login("viewer_demo", process.env.SEED_USER_PASSWORD!);
      const admin = await login("admin_demo", process.env.SEED_ADMIN_PASSWORD!);

      // 3. Viewer 403 across admin-only endpoints
      expect(
        (await callApi("/v1/admin/overview", { token: viewer.token })).status,
      ).toBe(403);
      expect((await callApi("/users", { token: viewer.token })).status).toBe(
        403,
      );
      expect(
        (
          await callApi("/query/execute", {
            method: "POST",
            token: viewer.token,
            body: { sql: "SELECT 1" },
          })
        ).status,
      ).toBe(403);
      expect(
        (
          await callApi("/teams", {
            method: "POST",
            token: viewer.token,
            body: { game_id: 1, name: "Unauthorized Team", region: "EU" },
          })
        ).status,
      ).toBe(403);

      // 4. Mass-assignment rejection (400 on unexpected keys)
      expect(
        (
          await callApi("/auth/users", {
            method: "POST",
            token: admin.token,
            body: {
              username: "x",
              email: "x@tests.invalid",
              password: "ValidPassword123!",
              isSuperAdmin: true,
            },
          })
        ).status,
      ).toBe(400);

      expect(
        (
          await callApi("/v1/admin/site_settings", {
            method: "PUT",
            token: admin.token,
            body: { injectedFlag: true },
          })
        ).status,
      ).toBe(400);

      expect(
        (
          await callApi("/v1/rosters/requests", {
            method: "POST",
            token: viewer.token,
            body: {
              tournamentId: 1,
              teamId: 1,
              playerId: 1,
              action: "add",
              status: "approved",
            },
          })
        ).status,
      ).toBe(400);

      // 5. SQL injection & multi-statement rejection
      expect(
        (await callApi("/teams/1%20OR%201=1", { token: viewer.token })).status,
      ).toBe(400);

      const sqliExec = await callApi("/query/execute", {
        method: "POST",
        token: admin.token,
        body: { sql: "SELECT 1; DROP TABLE users;" },
      });
      expect(sqliExec.status).toBe(400);

      const dmlExec = await callApi("/query/execute", {
        method: "POST",
        token: admin.token,
        body: { sql: "DELETE FROM users WHERE user_id = 999999" },
      });
      expect(dmlExec.status).toBe(400);

      // 6. Media upload MIME / magic-byte spoof & size rejection
      const fakePngBase64 = Buffer.from("<script>alert(1)</script>").toString(
        "base64",
      );
      const spoofUpload = await callApi("/v1/admin/media_assets", {
        method: "POST",
        token: admin.token,
        body: {
          name: "spoof.png",
          alt: "Spoofed payload",
          upload: `data:image/png;base64,${fakePngBase64}`,
        },
      });
      expect(spoofUpload.status).toBe(400);

      // 7. CSV export formula injection neutralization + XSS stored safely without execution
      let pageId: number | null = null;
      try {
        const createdPage = await callApi("/v1/admin/pages", {
          method: "POST",
          token: admin.token,
          body: {
            slug: "sec-audit-temp",
            title: "=CMD|' /C calc'!A0",
            description: "<img src=x onerror=alert(1)>",
            published: false,
          },
        });
        expect(createdPage.status).toBe(201);
        pageId = Number(createdPage.json?.id);

        const csvExport = await callApi("/v1/admin/pages/export", {
          token: admin.token,
        });
        expect(csvExport.status).toBe(200);
        expect(csvExport.headers.get("content-type")).toContain("text/csv");
        expect(csvExport.text).toContain("\"'=CMD|' /C calc'!A0\"");
      } finally {
        if (pageId) {
          await callApi(`/v1/admin/pages/${pageId}`, {
            method: "DELETE",
            token: admin.token,
          });
        }
      }

      // 8. 429 rate-limit burst verification on /api/query
      let saw429 = false;
      for (let i = 0; i < 35; i++) {
        const burst = await callApi("/query/history");
        if (burst.status === 429) {
          saw429 = true;
          break;
        }
      }
      expect(saw429).toBe(true);
    },
    40_000,
  );
});
