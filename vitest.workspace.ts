import { defineWorkspace } from "vitest/config";
import path from "node:path";

// Three projects:
//   • "domain"      — pure unit tests, no DB, <10ms total.
//   • "schemas"     — pure Zod schema tests, no DB, also fast.
//   • "integration" — Server Action tests against a real (temp) Postgres db.
//
// Splitting keeps the unit suites fast: domain/schemas tests don't pay the cost
// of pushing the Prisma schema to a fresh db on every run. `npm test` runs all
// three; `npm run test:domain` and `npm run test:integration` target one each.
export default defineWorkspace([
  {
    test: {
      name: "domain",
      include: ["tests/domain/**/*.test.ts"],
      environment: "node",
    },
    resolve: { alias: { "@": path.resolve(__dirname, "./src") } },
  },
  {
    test: {
      name: "schemas",
      include: ["tests/schemas/**/*.test.ts"],
      environment: "node",
    },
    resolve: { alias: { "@": path.resolve(__dirname, "./src") } },
  },
  {
    test: {
      name: "integration",
      include: ["tests/integration/**/*.test.ts"],
      environment: "node",
      setupFiles: ["tests/integration/setup.ts"],
      hookTimeout: 30_000,
      testTimeout: 30_000,
      // The Server Actions import the singleton Prisma client at module-load
      // time. To keep the temp DATABASE_URL deterministic across the integration
      // suite, run the file in a single fork.
      pool: "forks",
      poolOptions: { forks: { singleFork: true } },
    },
    resolve: { alias: { "@": path.resolve(__dirname, "./src") } },
  },
]);
