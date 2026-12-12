import { randomUUID } from "node:crypto";
import { chmod } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { expect, test } from "@playwright/test";

process.loadEnvFile(
  fileURLToPath(new URL("../../../backend/.env", import.meta.url)),
);
const authFile = fileURLToPath(new URL("./auth.json", import.meta.url));
const loginPath = new URL("http://localhost:3000/api/auth/login");

test("live admin edits and automation execution stay role-isolated", async ({
  page,
  request,
}, info) => {
  test.skip(
    info.project.name === "mobile",
    "One desktop test owns the shared Neon headline edit.",
  );
  test.setTimeout(90000);
  const adminChunks: string[] = [];
  page.on("request", (req) => {
    if (/ControlPlane.*\.([tj]sx?|css)(\?|$)/.test(req.url()))
      adminChunks.push(req.url());
  });
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  expect(adminChunks).toEqual([]);
  const shell = () =>
    page.locator(".shell-header").evaluate((header) => ({
      height: header.getBoundingClientRect().height,
      border: getComputedStyle(header).borderBottom,
      brandFont: getComputedStyle(header.querySelector(".shell-brand")!).font,
      brandX: header.querySelector(".shell-brand")!.getBoundingClientRect().x,
    }));
  const publicShell = await shell();
  await page.goto("/login");
  await page.getByLabel("Username or email").fill("admin_demo");
  await page
    .getByLabel("Password", { exact: true })
    .fill(process.env.SEED_ADMIN_PASSWORD!);
  const login = page.waitForResponse(
    (res) =>
      new URL(res.url()).pathname === "/api/auth/login" &&
      res.request().method() === "POST",
  );
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  const response = await login;
  loginPath.href = response.url();
  const { token } = await response.json();
  const headers = { Authorization: "Bearer " + token };
  const api = loginPath.href.replace("/auth/login", "/v1/admin/");
  await expect(page).toHaveURL(/\/admin$/);
  await expect(
    page.getByRole("heading", { name: "Admin overview", exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole("link", { name: "Tournaments", exact: true }),
  ).toHaveCount(0);
  await expect(page.getByText("Season totals")).toHaveCount(0);
  expect(await shell()).toEqual(publicShell);
  expect(adminChunks.length).toBeGreaterThan(0);
  await page.context().storageState({ path: authFile });
  await chmod(authFile, 0o600);

  const original = await (
    await request.get(api + "site_settings", { headers })
  ).json();
  const title = "Arena fixtures " + randomUUID().slice(0, 8);
  try {
    await page
      .getByRole("link", { name: "Content & Theme", exact: true })
      .click();
    await page.getByLabel("Home Hero headline").fill(title);
    await page.getByRole("button", { name: "Save site settings" }).click();
    await expect(page.getByText("Site settings saved.")).toBeVisible();
    await page
      .getByRole("link", { name: "View Live Site ↗", exact: true })
      .click();
    await expect(
      page.getByRole("heading", { level: 1, name: title, exact: true }),
    ).toBeVisible();
  } finally {
    const restore = await request.put(api + "site_settings", {
      headers,
      data: {
        hero: original.hero,
        businessAddress: original.businessAddress,
        maintenance: original.maintenance ?? false,
      },
    });
    expect(restore.ok()).toBe(true);
  }
  const name = "VQL automation " + randomUUID();
  const create = await request.post(api + "automations", {
    headers,
    data: { name, action: "record", trigger: "manual" },
  });
  expect(create.ok()).toBe(true);
  const { id } = await create.json();
  try {
    await page.goto("/admin/automations");
    const row = page.getByRole("row").filter({ hasText: name });
    await row.getByRole("button", { name: "Test Fire" }).click();
    await expect(
      page.getByRole("heading", { name: "Execution logs · " + id }),
    ).toBeVisible();
    await expect(
      page.getByRole("cell", { name: "recorded", exact: true }),
    ).toBeVisible();
    const logs = await (
      await request.get(api + `automations/${id}/logs`, { headers })
    ).json();
    expect(logs[0]).toMatchObject({ event: "test", status: "recorded" });
    const audit = await (
      await request.get(api + "overview", { headers })
    ).json();
    expect(
      audit.audit.some((row: { target: string }) =>
        row.target.includes(`automations/${id}/test`),
      ),
    ).toBe(true);
  } finally {
    expect(
      (await request.delete(api + "automations/" + id, { headers })).ok(),
    ).toBe(true);
  }

  const viewer = await request.post(loginPath.href, {
    data: { username: "viewer_demo", password: process.env.SEED_USER_PASSWORD },
  });
  expect(viewer.ok()).toBe(true);
  const viewerHeaders = {
    Authorization: "Bearer " + (await viewer.json()).token,
  };
  for (const path of [
    "system",
    "site_settings",
    "users",
    "automations",
    "missing",
  ]) {
    expect(
      (await request.get(api + path, { headers: viewerHeaders })).status(),
    ).toBe(403);
  }
  expect(
    (
      await request.put(api + "site_settings", {
        headers: viewerHeaders,
        data: { hero: {} },
      })
    ).status(),
  ).toBe(403);
  await page.evaluate(
    (token) => localStorage.setItem("arena_token", token),
    viewerHeaders.Authorization.slice(7),
  );
  await page.goto("/admin/system");
  await expect(page).toHaveURL(/\/dashboard$/);
});
