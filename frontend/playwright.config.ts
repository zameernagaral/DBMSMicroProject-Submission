import { fileURLToPath } from "node:url";
import { defineConfig } from "@playwright/test";
import vql from "../docs/design/vql.json" with { type: "json" };

export default defineConfig({
  testDir: "./tests/vql",
  reporter: "list",
  use: { baseURL: vql.DEV_URL, browserName: "chromium" },
  projects: Object.entries(vql.viewports).map(([name, viewport]) => ({
    name,
    use: { viewport, hasTouch: name === "mobile" },
  })),
  webServer: {
    cwd: fileURLToPath(new URL("..", import.meta.url)),
    command: vql.DEV_CMD,
    url: vql.DEV_URL,
    reuseExistingServer: !process.env.CI,
    timeout: 30_000,
  },
});
