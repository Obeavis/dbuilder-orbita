import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: { tsconfigPaths: true },
  test: {
    include: ["src/**/*.integration.test.ts"],
    globalSetup: ["./src/db/test-database.ts"],
    env: { TZ: "UTC" },
  },
});
