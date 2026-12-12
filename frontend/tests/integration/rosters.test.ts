import { randomUUID } from "node:crypto";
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
  return res.json() as Promise<{
    token: string;
    user: { id: number; username: string; role: string };
  }>;
}

async function apiJson(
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
  const data = await res.json().catch(() => null);
  return { status: res.status, data };
}

describe("rosters API RBAC, IDOR, locking, and edge cases", () => {
  test("rejects unauthenticated requests and enforces RBAC, IDOR, and lock rules", async () => {
    const unauth = await apiJson("/v1/rosters/overview");
    expect(unauth.status).toBe(401);

    const viewer = await login("viewer_demo", process.env.SEED_USER_PASSWORD!);
    const admin = await login("admin_demo", process.env.SEED_ADMIN_PASSWORD!);

    // Create a second isolated viewer to verify IDOR scoping
    const secondEmail = `idor-${randomUUID()}@tests.invalid`;
    const secondPassword = randomUUID() + "Aa1!";
    const signup = await apiJson("/v1/auth/signup", {
      method: "POST",
      body: { email: secondEmail, password: secondPassword, consent: true },
    });
    expect(signup.status).toBe(201);
    const secondViewer = await login(secondEmail, secondPassword);

    const overviewRes = await apiJson("/v1/rosters/overview", {
      token: viewer.token,
    });
    expect(overviewRes.status).toBe(200);
    const openTournament = overviewRes.data.tournaments.find(
      (t: { status: string; locked: boolean }) =>
        !["completed", "cancelled"].includes(t.status) && !t.locked,
    );
    expect(openTournament).toBeTruthy();

    const team = overviewRes.data.teams[0];
    expect(team).toBeTruthy();
    const activeSet = new Set(
      team.active_members.map((m: { player_id: number }) => Number(m.player_id)),
    );
    const candidatePlayer = overviewRes.data.players.find(
      (p: { player_id: number }) => !activeSet.has(Number(p.player_id)),
    );
    expect(candidatePlayer).toBeTruthy();

    const tournamentId = Number(openTournament.tournament_id);
    const teamId = Number(team.team_id);
    const playerId = Number(candidatePlayer.player_id);

    let createdRequestId: number | null = null;

    try {
      // Viewer cannot toggle tournament lock or review requests
      const viewerLock = await apiJson(`/v1/rosters/locks/${tournamentId}`, {
        method: "PUT",
        token: viewer.token,
        body: { locked: true, lockReason: "Denied" },
      });
      expect(viewerLock.status).toBe(403);

      // Viewer submits a valid transfer request
      const createRes = await apiJson("/v1/rosters/requests", {
        method: "POST",
        token: viewer.token,
        body: {
          tournamentId,
          teamId,
          playerId,
          action: "add",
          proposedRole: "Substitute",
          note: "Integration test transfer",
        },
      });
      expect(createRes.status).toBe(201);
      createdRequestId = Number(createRes.data.request_id);
      expect(createRes.data.status).toBe("pending");

      // Duplicate pending request returns 409
      const dupRes = await apiJson("/v1/rosters/requests", {
        method: "POST",
        token: viewer.token,
        body: {
          tournamentId,
          teamId,
          playerId,
          action: "add",
          proposedRole: "Substitute",
          note: "Duplicate attempt",
        },
      });
      expect(dupRes.status).toBe(409);

      // Second viewer cannot see or cancel the first viewer's request (IDOR)
      const secondOverview = await apiJson("/v1/rosters/overview", {
        token: secondViewer.token,
      });
      expect(secondOverview.status).toBe(200);
      expect(
        secondOverview.data.requests.some(
          (r: { request_id: number }) => Number(r.request_id) === createdRequestId,
        ),
      ).toBe(false);

      const idorCancel = await apiJson(
        `/v1/rosters/requests/${createdRequestId}/cancel`,
        {
          method: "POST",
          token: secondViewer.token,
          body: {},
        },
      );
      expect(idorCancel.status).toBe(403);

      // Viewer cannot review their own request
      const viewerReview = await apiJson(
        `/v1/rosters/requests/${createdRequestId}/review`,
        {
          method: "POST",
          token: viewer.token,
          body: { decision: "approved", reviewNote: "Self-approve attempt" },
        },
      );
      expect(viewerReview.status).toBe(403);

      // Admin locks tournament -> new request is blocked with 409
      const lockRes = await apiJson(`/v1/rosters/locks/${tournamentId}`, {
        method: "PUT",
        token: admin.token,
        body: { locked: true, lockReason: "Playoff freeze" },
      });
      expect(lockRes.status).toBe(200);
      expect(lockRes.data.locked).toBe(true);

      const anotherPlayer = overviewRes.data.players.find(
        (p: { player_id: number }) =>
          !activeSet.has(Number(p.player_id)) && Number(p.player_id) !== playerId,
      );
      if (anotherPlayer) {
        const lockedCreate = await apiJson("/v1/rosters/requests", {
          method: "POST",
          token: viewer.token,
          body: {
            tournamentId,
            teamId,
            playerId: Number(anotherPlayer.player_id),
            action: "add",
            proposedRole: "Coach",
            note: "Should fail lock",
          },
        });
        expect(lockedCreate.status).toBe(409);
      }

      // Admin rejects the test request cleanly (leaves seeded rosters untouched)
      const rejectRes = await apiJson(
        `/v1/rosters/requests/${createdRequestId}/review`,
        {
          method: "POST",
          token: admin.token,
          body: { decision: "rejected", reviewNote: "Test cleanup" },
        },
      );
      expect(rejectRes.status).toBe(200);
      expect(rejectRes.data.status).toBe("rejected");
    } finally {
      await apiJson(`/v1/rosters/locks/${tournamentId}`, {
        method: "PUT",
        token: admin.token,
        body: { locked: false, lockReason: "" },
      });
      await apiJson(`/users/${secondViewer.user.id}`, {
        method: "DELETE",
        token: admin.token,
      });
    }
  }, 30_000);
});
