import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    environment: "node",
    include: ["src/**/*.test.ts"],
    coverage: {
      provider: "v8",
      reporter: ["text", "json-summary", "html"],
      include: ["src/**/*.ts"],
      exclude: [
        "src/**/*.test.ts",
        "src/scripts/**",
        "src/index.ts",
        "src/mcp-server.ts",
        "src/jobs/migrate-v2.ts",
      ],
    },
  },
});
