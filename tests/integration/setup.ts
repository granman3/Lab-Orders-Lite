import { execSync } from "node:child_process";
import { afterAll, beforeEach, vi } from "vitest";

// Integration suite setup (Postgres edition).
//
// The Prisma datasource is now `postgresql`, so we can no longer materialize a
// per-process SQLite file. Instead we honor a `TEST_DATABASE_URL` env var that
// the developer / CI provides (e.g. a disposable docker-compose Postgres). We
// copy it into `DATABASE_URL` BEFORE any `@/lib/prisma` import resolves so the
// singleton PrismaClient picks it up, then apply the schema with `prisma db
// push` (no migration history required). On teardown we truncate the tables we
// own; the database itself is owned by whoever provisioned it.
//
// If `TEST_DATABASE_URL` is unset we print a notice and skip every test via a
// `beforeEach(ctx => ctx.skip())` hook — vitest intercepts `process.exit`, so
// the per-test skip pattern is cleaner than aborting the process.

const url = process.env.TEST_DATABASE_URL;
if (!url) {
  // ANSI yellow + bold so the notice is impossible to miss in a sea of green
  // ticks. CI runners that strip ANSI still see the plain text. We deliberately
  // do NOT throw — Stream A's CI wires TEST_DATABASE_URL into the integration
  // job specifically, and forcing a hard failure here would break the cheap
  // unit-only `npm run test:domain` path developers rely on.
  const YELLOW = "\x1b[33;1m";
  const RESET = "\x1b[0m";
  const banner = [
    "",
    `${YELLOW}╔══════════════════════════════════════════════════════════════════════╗${RESET}`,
    `${YELLOW}║  ⚠  TEST_DATABASE_URL not set — integration suite will be SKIPPED.   ║${RESET}`,
    `${YELLOW}║                                                                      ║${RESET}`,
    `${YELLOW}║  To enable:                                                          ║${RESET}`,
    `${YELLOW}║    docker compose up -d                                              ║${RESET}`,
    `${YELLOW}║    export TEST_DATABASE_URL=postgresql://postgres:postgres@\\         ║${RESET}`,
    `${YELLOW}║                              localhost:5432/lab_orders_test          ║${RESET}`,
    `${YELLOW}╚══════════════════════════════════════════════════════════════════════╝${RESET}`,
    "",
  ].join("\n");
  // Write directly to stderr so the message survives vitest's stdout buffering
  // and lands next to any other diagnostic output the runner emits.
  process.stderr.write(banner);
  beforeEach((ctx) => {
    ctx.skip();
  });
  // Stop here — don't try to push the schema or import Prisma against a
  // phantom DATABASE_URL. The test file still loads, but every test skips
  // before any query runs, so the lazy PrismaClient never opens a connection.
} else {
  // The schema declares both `url` and `directUrl`, so Prisma's config loader
  // requires both env vars to exist even if they point at the same place.
  // Tests don't go through a pooler, so we mirror TEST_DATABASE_URL into both.
  process.env.DATABASE_URL = url;
  process.env.DIRECT_URL = url;

  // `db push` works on Postgres too; no migration history needed for a test db.
  // stdio: "inherit" so prisma errors (validation, connection refused, etc.)
  // surface in the test output instead of disappearing into a generic exec fail.
  execSync("npx prisma db push --skip-generate --accept-data-loss", {
    env: { ...process.env, DATABASE_URL: url, DIRECT_URL: url },
    stdio: "inherit",
  });

  // Server Actions call revalidatePath/redirect, which require a Next request
  // context. In a Vitest process there is none — stub them to no-ops.
  vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
  vi.mock("next/navigation", () => ({
    redirect: vi.fn((u: string) => {
      throw new Error(`NEXT_REDIRECT:${u}`);
    }),
    notFound: vi.fn(() => {
      throw new Error("NEXT_NOT_FOUND");
    }),
  }));

  afterAll(async () => {
    const { prisma } = await import("@/lib/prisma");
    // Courtesy cleanup so the next run starts on an empty db. Order matters:
    // child rows before parents to satisfy FK constraints.
    try {
      await prisma.orderLine.deleteMany();
      await prisma.order.deleteMany();
      await prisma.labTest.deleteMany();
      await prisma.patient.deleteMany();
    } finally {
      await prisma.$disconnect();
    }
  });
}
