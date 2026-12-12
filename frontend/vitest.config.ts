import { defineConfig } from "vitest/config";
import vql from "../docs/design/vql.json";

export default defineConfig({
  define: { __VQL_CONFIG__: JSON.stringify(vql) },
  test: {
    environment: "node",
    include: ["tests/{unit,integration}/**/*.test.ts"],
  },
});
