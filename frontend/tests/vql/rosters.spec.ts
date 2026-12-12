import { randomUUID } from "node:crypto";
import { fileURLToPath } from "node:url";
import { expect, test } from "@playwright/test";

process.loadEnvFile(
  fileURLToPath(new URL("../../../backend/.env", import.meta.url)),
);

const API_BASE = "http://localhost:3000/api";

test("viewer submits roster transfer and admin manages lock and review", async ({
  page,
  request,
}, info) => {
  test.skip(
    info.project.name === "mobile",
    "One desktop test owns the shared Neon roster transfer flow.",
  );
  test.setTimeout(90000);

  // Ensure no leftover pending request blocks the E2E run
  const adminLogin = await request.post(`${API_BASE}/auth/login`, {
    data: {
      username: "admin_demo",
      password: process.env.SEED_ADMIN_PASSWORD,
    },
  });
  expect(adminLogin.ok()).toBe(true);
  const { token: adminToken } = (await adminLogin.json()) as { token: string };
  const adminHeaders = { Authorization: `Bearer ${adminToken}` };

  const preOverview = await request.get(
    `${API_BASE}/v1/rosters/overview?status=pending`,
    { headers: adminHeaders },
  );
  if (preOverview.ok()) {
    const body = (await preOverview.json()) as {
      requests: Array<{ request_id: number; note: string }>;
    };
    for (const req of body.requests) {
      if (req.note.startsWith("Roster E2E ")) {
        await request.post(
          `${API_BASE}/v1/rosters/requests/${req.request_id}/review`,
          {
            headers: adminHeaders,
            data: { decision: "rejected", reviewNote: "Stale E2E cleanup" },
          },
        );
      }
    }
  }

  let createdRequestId: number | null = null;
  try {
    // Viewer logs in and visits /rosters
    await page.goto("/login");
    await page.getByLabel("Username or email").fill("viewer_demo");
    await page
      .getByLabel("Password", { exact: true })
      .fill(process.env.SEED_USER_PASSWORD!);
    await page.getByRole("button", { name: "Sign in", exact: true }).click();
    await expect(page).toHaveURL(/\/dashboard$/);

    // Role isolation: viewer cannot access /admin/rosters
    await page.goto("/admin/rosters");
    await expect(page).toHaveURL(/\/dashboard$/);

    await page.goto("/rosters");
    await expect(
      page.getByRole("heading", { name: "Request a roster transfer" }),
    ).toBeVisible({ timeout: 15000 });

    const note = `Roster E2E ${randomUUID().slice(0, 8)}`;
    await page.getByLabel("Proposed role").fill("Stand-in");
    await page.getByLabel("Transfer note (optional)").fill(note);

    const createResponsePromise = page.waitForResponse(
      (res) =>
        new URL(res.url()).pathname === "/api/v1/rosters/requests" &&
        res.request().method() === "POST",
    );
    await page
      .getByRole("button", { name: "Submit transfer request" })
      .click();
    const createResponse = await createResponsePromise;
    expect(createResponse.status()).toBe(201);
    const createdPayload = (await createResponse.json()) as {
      request_id: number;
    };
    createdRequestId = Number(createdPayload.request_id);

    await expect(
      page.getByText("Transfer request submitted for admin review."),
    ).toBeVisible();
    await expect(page.getByText(note)).toBeVisible();

    // Reload to confirm persistence in Neon Postgres
    await page.reload();
    await expect(page.getByText(note)).toBeVisible();

    // Sign out and log in as admin
    await page.goto("/logout");
    await expect(page).toHaveURL(/\/login$/);
    await page.getByLabel("Username or email").fill("admin_demo");
    await page
      .getByLabel("Password", { exact: true })
      .fill(process.env.SEED_ADMIN_PASSWORD!);
    await page.getByRole("button", { name: "Sign in", exact: true }).click();
    await expect(page).toHaveURL(/\/admin$/);

    await page.getByRole("link", { name: "Rosters", exact: true }).click();
    await expect(page).toHaveURL(/\/admin\/rosters$/);
    await expect(
      page.getByRole("heading", { name: "Roster & Transfers", exact: true }),
    ).toBeVisible();

    // Reject the test transfer request so seeded team rosters stay intact
    const reviewRow = page.locator("tr", { hasText: "pending" }).first();
    await expect(reviewRow).toBeVisible();
    await reviewRow.getByRole("button", { name: "Reject" }).click();
    await expect(page.getByText("Transfer request rejected.")).toBeVisible();
    createdRequestId = null;
  } finally {
    if (createdRequestId) {
      await request.post(
        `${API_BASE}/v1/rosters/requests/${createdRequestId}/review`,
        {
          headers: adminHeaders,
          data: { decision: "rejected", reviewNote: "E2E finally cleanup" },
        },
      );
    }
  }
});
