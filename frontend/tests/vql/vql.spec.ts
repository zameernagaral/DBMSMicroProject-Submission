import { mkdir } from "node:fs/promises";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import config from "../../../docs/design/vql.json" with { type: "json" };

const shots = fileURLToPath(new URL("../../shots/", import.meta.url));

process.loadEnvFile(
  fileURLToPath(new URL("../../../backend/.env", import.meta.url)),
);
async function login(page: Page, admin = false) {
  await page.goto("/login");
  await page
    .getByLabel("Username or email")
    .fill(admin ? "admin_demo" : "viewer_demo");
  await page
    .getByLabel("Password", { exact: true })
    .fill(process.env[admin ? "SEED_ADMIN_PASSWORD" : "SEED_USER_PASSWORD"]!);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page).toHaveURL(new RegExp(admin ? "/admin$" : "/dashboard$"));
}

for (const route of config.routes.filter((entry) => entry.ready)) {
  test(`${route.path} visual quality`, async ({ page }, testInfo) => {
    const errors: string[] = [];
    page.on("pageerror", (error) => errors.push(error.message));
    page.on("console", (message) => {
      if (message.type() === "error") errors.push(message.text());
    });

    const adminRoute = route.path.startsWith("/admin");
    if (
      adminRoute ||
      ["/dashboard", "/account", "/logout", "/rosters"].includes(route.path)
    )
      await login(page, adminRoute);
    const response = await page.goto(route.path);
    expect(response?.ok()).toBe(true);
    if (route.devOnly)
      expect(response?.headers()["x-robots-tag"]).toContain("noindex");
    await expect(page.locator("h1")).toHaveCount(1);
    await expect(page.locator("h1")).toBeVisible();
    if (adminRoute)
      await expect(page.getByText("Loading…", { exact: true })).toHaveCount(0);
    if (route.path === "/rosters")
      await expect(
        page.getByRole("heading", { name: "Request a roster transfer" }),
      ).toBeVisible({ timeout: 15000 });
    await expect(page.locator("body")).not.toContainText(/lorem\s+ipsum/i);

    const loadedFonts = await page.evaluate(async (fonts) => {
      await document.fonts.ready;
      return Promise.all(
        fonts.map(async (name) => {
          const faces = await document.fonts.load(
            `16px "${name}"`,
            "Arena Control 01",
          );
          return faces.some(
            (face) => face.status === "loaded" && face.display === "swap",
          );
        }),
      );
    }, config.fonts);
    expect(loadedFonts).toEqual(config.fonts.map(() => true));
    await expect(page.locator("h1")).toHaveCSS(
      "font-family",
      /Instrument Serif/,
    );
    await expect(page.locator("body")).toHaveCSS("font-family", /Inter/);

    const button = page.locator('[data-vql="primary-button"]').first();
    if (
      [
        "/dev/kit",
        "/",
        "/login",
        "/logout",
        "/signup",
        "/account",
        "/rosters",
      ].includes(route.path)
    ) {
      await expect(button).toBeVisible();
      await expect(button).toHaveCSS("background-color", "rgb(156, 60, 34)");
      await expect(button).toHaveCSS("color", "rgb(255, 253, 247)");
      await expect(button).toHaveCSS("border-radius", "6px");
      await expect(button).toHaveCSS("min-height", "44px");
    }
    if (route.path === "/dashboard")
      await expect(page.getByText("Season totals")).toBeVisible();
    const imageIssues = await page
      .locator('img, svg[role="img"]')
      .evaluateAll(async (images) => {
        const issues: string[] = [];
        await Promise.all(
          images.map(async (image) => {
            const label =
              image.getAttribute("aria-label") ||
              image.querySelector("title")?.textContent ||
              "";
            if (image instanceof HTMLImageElement) {
              if (image.loading === "lazy") image.loading = "eager";
              try {
                await image.decode();
              } catch {
                issues.push(`Broken image: ${image.currentSrc || image.src}`);
              }
              const decorative =
                (image.getAttribute("alt") === "" &&
                  !image.closest('a, button, [role="img"]')) ||
                Boolean(
                  image.closest(
                    '[aria-hidden="true"], [role="presentation"], [role="none"]',
                  ),
                );
              if (!decorative && !image.alt.trim())
                issues.push(
                  `Missing alt text: ${image.currentSrc || image.src}`,
                );
            } else if (
              !image.closest('[aria-hidden="true"]') &&
              !label.trim()
            ) {
              issues.push("Missing accessible SVG name");
            }
          }),
        );
        return issues;
      });
    expect(imageIssues).toEqual([]);

    const transparentContent = await page
      .locator('h1, h2, h3, p, a, button, input, img, [role="img"]')
      .evaluateAll((elements) =>
        elements.flatMap((element) => {
          if (
            element.closest('[hidden], [aria-hidden="true"], [inert]') ||
            !element.checkVisibility() ||
            (!element.textContent?.trim() &&
              !element.matches('input, button, a, img, [role="img"]'))
          )
            return [];
          return element.checkVisibility({
            opacityProperty: true,
            visibilityProperty: true,
          })
            ? []
            : getComputedStyle(element).visibility === "visible"
              ? [element.outerHTML.slice(0, 120)]
              : [];
        }),
      );
    expect(transparentContent).toEqual([]);
    const overflow = await page.evaluate(
      () =>
        Math.max(
          document.documentElement.scrollWidth,
          document.body.scrollWidth,
        ) - document.documentElement.clientWidth,
    );
    expect(overflow).toBeLessThanOrEqual(0);
    await expect(page.locator(".shell-header")).toHaveCSS("height", "64px");

    if (config.a11y) {
      const { violations } = await new AxeBuilder({ page }).analyze();
      expect(
        violations.filter(
          ({ impact }) => impact === "critical" || impact === "serious",
        ),
      ).toEqual([]);
    }

    await mkdir(shots, { recursive: true });
    const filename = route.path.split("/").filter(Boolean).join("-") || "home";
    await page.screenshot({
      path: resolve(shots, `${testInfo.project.name}-${filename}.png`),
      fullPage: true,
      animations: "disabled",
    });

    await page.keyboard.press("Tab");
    const skip = page.getByRole("link", { name: "Skip to content" });
    await expect(skip).toBeFocused();
    await expect(skip).toHaveCSS("outline-style", "solid");
    await expect(skip).toHaveCSS("outline-width", "2px");

    const trigger = page.getByRole("button", {
      exact: true,
      name:
        testInfo.project.name === "mobile"
          ? "Menu"
          : route.devOnly
            ? "Workspace"
            : "Account",
    });
    await trigger.focus();
    await page.keyboard.press("Enter");
    await expect(trigger).toHaveAttribute("aria-expanded", "true");
    await page.keyboard.press("Tab");
    await expect(trigger).not.toBeFocused();
    await page.keyboard.press("Escape");
    await expect(trigger).toBeFocused();
    await expect(trigger).toHaveAttribute("aria-expanded", "false");

    if (route.path === "/dev/kit") {
      const fixtures = page.getByRole("tab", { name: "Fixtures" });
      const results = page.getByRole("tab", { name: "Results" });
      await fixtures.focus();
      await page.keyboard.press("ArrowRight");
      await expect(results).toBeFocused();
      await page.keyboard.press("Space");
      await expect(
        page.getByRole("tabpanel", { name: "Results" }),
      ).toBeVisible();
      await page.emulateMedia({ reducedMotion: "reduce" });
      const trace = page.getByRole("button", { name: "Trace bracket" });
      await trace.focus();
      await page.keyboard.press("Enter");
      await expect(trace).toHaveAttribute("aria-pressed", "true");
      await expect(page.locator(".bracket-trace")).toHaveCSS("opacity", "1");
    }
    expect(errors).toEqual([]);
  });
}

test("viewer session survives reload, admin is guarded, and logout clears access", async ({
  page,
}) => {
  await login(page);
  await page.reload();
  await expect(page.getByText("Season totals")).toBeVisible();
  await page.goto("/admin");
  await expect(page).toHaveURL(/\/dashboard$/);
  await page.goto("/logout");
  await expect(page).toHaveURL(/\/login$/);
  await page.goto("/dashboard");
  await expect(page).toHaveURL(/\/login$/);
});
test("admin opens the admin workspace directly", async ({ page }) => {
  await login(page, true);
  await page.goto("/dashboard");
  await expect(page).toHaveURL(/\/admin$/);
  await expect(
    page.getByRole("heading", { name: "Admin overview" }),
  ).toBeVisible();
});

test("public and signed-in pages align the brand and account controls", async ({
  page,
}) => {
  async function bounds() {
    await expect(page.locator(".shell-brand")).toBeVisible();
    return Promise.all(
      [".shell-header", ".shell-brand", ".shell-account > button"].map(
        (selector) => page.locator(selector).boundingBox(),
      ),
    );
  }
  await page.goto("/");
  const publicShell = await bounds();
  await login(page);
  expect(await bounds()).toEqual(publicShell);
  await page.goto("/logout");
  await expect(page).toHaveURL(/\/login$/);
  await login(page, true);
  expect(await bounds()).toEqual(publicShell);
});

test("cookie choices persist and can be withdrawn", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Allow optional" }).click();
  await page.reload();
  await page.getByRole("button", { name: "Change cookie preferences" }).click();
  await page.getByRole("button", { name: "Essential only" }).click();
  expect(
    await page.evaluate(() => localStorage.getItem("arena_cookie_consent")),
  ).toBe("essential");
});
