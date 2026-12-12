import { randomUUID } from "node:crypto";
import { fileURLToPath } from "node:url";
import { expect, test } from "@playwright/test";

process.loadEnvFile(
  fileURLToPath(new URL("../../../backend/.env", import.meta.url)),
);

test("new viewer consents, signs up, and requests deletion", async ({
  page,
  request,
}) => {
  const email = `ui-${randomUUID()}@tests.invalid`;
  await page.goto("/signup");
  await page.getByLabel("Email", { exact: true }).fill(email);
  await page.getByLabel("Password", { exact: true }).fill(randomUUID());
  const consent = page.getByRole("checkbox");
  await expect(consent).not.toBeChecked();
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(consent).toBeFocused();
  await consent.check();
  const authenticated = page.waitForResponse(
    (response) =>
      new URL(response.url()).pathname.endsWith("/api/auth/login") &&
      response.request().method() === "POST",
  );
  await page.getByRole("button", { name: "Create account" }).click();
  const response = await authenticated;
  const { user } = await response.json();
  expect(user.email).toBe(email);
  expect(user.role).toBe("viewer");
  expect(Number.isSafeInteger(user.id)).toBe(true);
  const api = response.url().replace(/\/auth\/login$/, "");
  try {
    await expect(page).toHaveURL(/\/dashboard$/);
    await page.goto("/account");
    await page.getByRole("button", { name: "Request data deletion" }).click();
    await expect(page.getByRole("status")).toHaveText(
      "Your deletion request has been recorded.",
    );
  } finally {
    const admin = await request.post(api + "/auth/login", {
      data: {
        username: "admin_demo",
        password: process.env.SEED_ADMIN_PASSWORD,
      },
    });
    expect(admin.ok()).toBe(true);
    const { token } = await admin.json();
    const headers = { Authorization: "Bearer " + token };
    const account = await request.get(api + "/users/" + user.id, { headers });
    expect((await account.json()).email).toBe(email);
    expect(
      (await request.delete(api + "/users/" + user.id, { headers })).ok(),
    ).toBe(true);
  }
});
