import { expect, test } from "vitest";
import { securityHeaders } from "../../src/lib/security-headers.mjs";
import type qa from "../../../docs/design/vql.json";

declare const __VQL_CONFIG__: typeof qa;

test("the configured VQL routes exclude the unfinished homepage", () => {
  const ready = __VQL_CONFIG__.routes.filter((route) => route.ready);
  expect(ready).toEqual([{ path: "/dev/kit", devOnly: true, ready: true }]);
});

test("development reports CSP and production enforces it with HSTS", () => {
  const development = securityHeaders({
    development: true,
    apiUrl: "http://localhost:3000/api",
  });
  expect(development["Content-Security-Policy-Report-Only"]).toContain(
    "http://localhost:3000",
  );
  expect(development["Strict-Transport-Security"]).toBeUndefined();
  const production = securityHeaders();
  expect(production["Content-Security-Policy"]).toContain(
    "frame-ancestors 'none'",
  );
  expect(production["Content-Security-Policy"]).toContain("script-src 'self';");
  expect(production["Strict-Transport-Security"]).toBe("max-age=31536000");
  expect(production["X-Content-Type-Options"]).toBe("nosniff");
});
