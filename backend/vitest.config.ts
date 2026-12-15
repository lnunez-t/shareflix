import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    globalSetup: ["./tests/globalSetup.ts"],
    fileParallelism: false,
    testTimeout: 20000,
    env: {
      NODE_ENV: "test",
      DATABASE_URL: "postgresql://shareflix:shareflix@localhost:5432/shareflix_test?schema=public",
      FRONTEND_URL: "http://localhost:3001",
      JWT_ACCESS_SECRET: "test-secret-test-secret-test-secret-1234",
      TMDB_API_KEY: "test-tmdb-key",
    },
  },
});
