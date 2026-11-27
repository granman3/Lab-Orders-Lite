# Lab Orders Lite

> **Archived (Nov 2026).** No longer maintained; the live demo is offline. Dependencies are out of date — don't deploy as-is.

> The original build spec is in [`CLAUDE_KICKSTART.md`](./CLAUDE_KICKSTART.md). This README documents the delivered state and the few intentional divergences.

A small but production-quality clinical management MVP for managing **Patients**, a **Lab Test Catalog**, and **Orders**. Built as a take-home with a focus on architectural clarity, data integrity, and testing discipline over feature breadth.

## Quick start

```bash
docker compose up -d && cp .env.example .env && npm install
npx prisma migrate deploy && npm run db:seed
npm run dev
```

Open [http://localhost:3000](http://localhost:3000). No manual config — `.env.example` already points at the docker-compose Postgres.

### Verifying

```bash
npm run test:domain          # ~5 ms — pure rules, runs without Postgres
npm run test:schemas         # ~5 ms — Zod contract tests, runs without Postgres
npm run db:test:create       # one-time, creates the `lab_orders_test` database
TEST_DATABASE_URL=postgresql://postgres:postgres@localhost:5432/lab_orders_test \
  npm test                   # all three Vitest projects (domain + schemas + integration)
```

## Stack

| Concern            | Choice                                                |
| ------------------ | ----------------------------------------------------- |
| Framework          | Next.js 15 (App Router only)                          |
| Language           | TypeScript (strict)                                   |
| Database           | PostgreSQL 16                                         |
| ORM                | Prisma                                                |
| UI                 | Tailwind CSS + Shadcn-style components + Lucide icons |
| Forms / validation | React Hook Form + Zod                                 |
| Testing            | Vitest workspace — domain unit + Zod schema + Postgres integration |

## Setup (detailed)

Requires Node 22.x (pinned via `engines.node` in `package.json` to match Vercel's runtime), npm, and Docker (for the local DB path) **or** a hosted Postgres URL.

### Path A — Local Postgres via docker-compose (recommended)

The repo ships with a `docker-compose.yml` that brings up Postgres 16 with the exact credentials `.env.example` expects. From a fresh clone:

```bash
docker compose up -d            # start Postgres 16 on :5432 (named volume for persistence)
cp .env.example .env            # already wired to the compose service
npm install                     # also runs `prisma generate` via postinstall
npx prisma migrate deploy       # apply migrations
npm run db:seed                 # ~12 patients, ~12 tests, ~16 orders
npm run dev                     # http://localhost:3000
```

Or the all-in-one helper:

```bash
npm run setup                   # install + compose up + migrate + seed
npm run dev
```

`docker compose down` stops the container and keeps the data volume; `docker compose down -v` wipes it.

### Path B — Hosted Postgres (Neon / Vercel Postgres)

Create a project at [neon.tech](https://neon.tech) (or use Vercel Postgres) and copy the two URLs it gives you into `.env`:

```
DATABASE_URL="postgresql://...pooler...:6543/db?pgbouncer=true&connection_limit=1&sslmode=require"
DIRECT_URL="postgresql://...:5432/db?sslmode=require"
```

`DATABASE_URL` is the pooled URL (used at runtime). `DIRECT_URL` is the direct URL (used by `prisma migrate deploy` — poolers don't speak the migration protocol). Then the same `npm install && npx prisma migrate deploy && npm run db:seed && npm run dev` finishes the setup. No Docker required.

### Useful scripts

| Script                     | What it does                                                |
| -------------------------- | ----------------------------------------------------------- |
| `npm run setup`            | One-shot: install + start Postgres + migrate + seed.        |
| `npm run db:up` / `db:down`| Start / stop the docker-compose Postgres.                   |
| `npm run db:test:create`   | Create the `lab_orders_test` database for integration tests.|
| `npm run db:seed`          | Re-seed (idempotent — starts with a `deleteMany`).          |
| `npm run db:reset`         | Drop and re-create the dev DB, then re-seed.                |
| `npm run db:studio`        | Open Prisma Studio against the configured DB.               |
| `npm test`                 | All three Vitest projects (domain + schemas + integration). |
| `npm run test:domain`      | Just the pure-domain unit suite (~5 ms).                    |
| `npm run test:schemas`     | Just the Zod schema contract suite (~5 ms, no DB).          |
| `npm run test:integration` | Just the Server Action integration suite (requires `TEST_DATABASE_URL`).|
| `npm run test:watch`       | All projects in Vitest watch mode.                          |
| `npm run build`            | Production build (`prisma generate && prisma migrate deploy && next build`). |

## Architecture

Four layers, all guarded by directionality:

```
  UI / pages  ─────▶  Server Actions  ─────▶  Data (Prisma)
                          │
                          └──▶  Domain  (pure TS — no Next, no Prisma, no React)
```

### Domain layer — `src/domain/`

Plain TypeScript in, plain TypeScript out, no framework imports anywhere in the folder. The most heavily tested part of the codebase. Owns:

- **Pricing & scheduling** — `computeOrderSummary(lines, orderDate)` returns `{ totalCents, readyDate }`. The single function that recomputes order totals and the estimated ready date.
- **Status & editability policy** — `canEditOrder`, `canAddLine`, `canRemoveLine`, `canChangePatient`, `canTransition(from, to, ctx)`. The lifecycle and editability matrix live here, *not* in Server Actions.

Because the domain is framework-free, it's trivially unit-testable and the tests run in ~5 ms.

### Data layer — `src/data/`

Thin shims over Prisma. Server Components and Server Actions never sprinkle raw Prisma calls — they go through `listPatients`, `getOrder`, `addLineAndRecompute`, etc. This keeps the DB-engine concern at a single seam (the only file that names the engine is `prisma/schema.prisma`) and makes data access mockable in higher-level tests.

`src/lib/prisma.ts` is the singleton client (pinned to `globalThis` in dev so hot-reload doesn't fork connections).

### Server Action contract — `src/app/**/actions.ts`

Every mutation goes through a Server Action. **There are no `/api/*` mutation routes.** Each action follows the same shape:

1. Parse with the shared Zod schema → return `fieldErrors` on failure.
2. Load current state via the data layer.
3. **Consult the domain policy** (`canAddLine`, `canTransition`, …) → return `formError` on violation.
4. For line additions: snapshot the catalog test's current values onto the line.
5. Recompute the summary via `computeOrderSummary` and persist `totalCents` + `readyDate` in the same transaction.
6. `revalidatePath` the affected routes and return `{ success: true, data }`.

All actions return the same discriminated union (`ActionResult<T>`), so every form renders errors uniformly.

### Validation — `src/schemas/`

One Zod schema per entity, imported by both the React Hook Form resolver (client) and the Server Action (server). Validation logic is never duplicated.

### UI

Server Components by default. `"use client"` only appears where it has to (forms, transition buttons, the toggle-active button). The client bundle stays small as a result.

## Locked design decisions

### 1. Money is integer cents

`LabTest.priceCents`, `Order.totalCents`, and `OrderLine.priceCentsSnapshot` are all `Int`. The user types dollars ("25.00"); the Zod schema converts to cents at the boundary; floats never touch money again. Formatting back to currency only happens at the display boundary (`formatCents`).

### 2. Line-level price & turnaround snapshots

Every `OrderLine` carries `priceCentsSnapshot`, `turnaroundDaysSnapshot`, `testCodeSnapshot`, and `testNameSnapshot` captured at the moment the line is added. The order's total is the sum of those snapshots — **never** a live join to the current catalog price.

This is the central data-integrity decision in the app. Catalogs evolve; orders must not silently rewrite their own history when a price changes. The model is also audit-friendly by design. A dedicated domain test (`order-summary.test.ts → "a later catalog price change does not affect an order's total"`) and an integration test pin the invariant in place at both the domain and action layers.

### 3. Persisted totals, recomputed on every line change

`Order.totalCents` and `Order.readyDate` are *stored* on the order and *recomputed* whenever the line set changes. Reads stay cheap and the DB stays self-consistent. Recomputation always flows through `computeOrderSummary` — Server Actions never inline the math.

The cost is the invariant that persisted totals must match `sum(line snapshots)`. Each line-mutating action runs all its steps — re-fetch order, policy check, write the line, recompute totals from a fresh `findMany` on the line table, persist — inside a single `prisma.$transaction(async (tx) => …)`. Recomputing from a fresh in-tx read (rather than an array snapshotted before the transaction started) is what keeps concurrent `addLine` calls from losing each other's updates; an integration test exercises that case directly.

### 4. Editability is strictly status-gated

Editability is a function of status, not a global capability. There is no blanket "edit order" form — editing means structured line-level mutations.

| Status      | Add/Remove lines | Change patient | Submit | Cancel |
| ----------- | :--------------: | :------------: | :----: | :----: |
| `DRAFT`     | ✅               | ✅             | ✅     | ✅     |
| `SUBMITTED` | ❌               | ❌             | ❌     | ✅     |
| `COMPLETED` | ❌               | ❌             | ❌     | ❌     |
| `CANCELLED` | ❌               | ❌             | ❌     | ❌     |

`DRAFT → SUBMITTED` requires at least one line — without that guard a user could ship an empty order to the lab. All gating lives in `src/domain/order-policy.ts`, is called by Server Actions before any mutation, and is unit-tested directly. The detail page also consults the policy to decide which transition buttons to render, so the UI and the server enforce the same rule.

`status` is stored as `String` and guarded by a Zod enum (`ORDER_STATUSES`) at every boundary. We kept the Zod-enum-as-source-of-truth pattern when moving to Postgres rather than adding a DB-level enum that would just duplicate it.

### 5. Ready date = orderDate + max(turnaround), in calendar days

Tests run in parallel at the lab, so the order is ready when the slowest line finishes — `max`, not `sum`. Calendar days, not business days; the function signature is narrow enough that a future business-day/holiday calculator can drop in without touching callers. An order with zero lines has `readyDate = null`.

## A note on SQLite vs Postgres

The build spec is unambiguous about the local DB choice:

> "Use SQLite via a local `.db` file. **Do NOT** configure PostgreSQL, Docker, or any external DB provider."
> — `CLAUDE_KICKSTART.md` §3.1

We chose Postgres anyway. The reason: **the app must deploy unmodified to Vercel, and SQLite isn't viable on serverless** — Vercel's filesystem is ephemeral and read-only outside `/tmp`, and even if it weren't, each serverless invocation gets its own isolated container, so there's no shared `.db` for the app to write to. SQLite would force either a separate "production DB layer" abstraction (more code, more risk) or a non-Vercel deploy target (defeats the purpose of a polished take-home).

The trade-off is paid back in full by `docker-compose.yml`: `docker compose up -d` is the only extra step versus a pure-SQLite path. `.env.example` is pre-wired to the compose service. The application layers (`src/domain`, `src/data`, `src/app`) never reference the DB engine directly — only `prisma/schema.prisma` does. Swapping engines in either direction is a one-line datasource change.

This is a deliberate, defensible divergence from the kickstart, not a missed requirement.

## Testing strategy

Three suites, split by a Vitest workspace (`vitest.workspace.ts`) so the cheap ones stay cheap and the expensive one is opt-in. CI runs all three; locally you can run any subset.

| Project       | Files                                                                                   | What it covers                                                                                  | Cost     |
| ------------- | --------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------- | -------- |
| `domain`      | `tests/domain/order-policy.test.ts`, `tests/domain/order-summary.test.ts`               | Pure functions in `src/domain/` — pricing, ready-date, status transitions, editability matrix. | ~5 ms    |
| `schemas`     | `tests/schemas/order.test.ts`, `tests/schemas/patient.test.ts`, `tests/schemas/test.test.ts` | Pure Zod schemas in `src/schemas/` — every action's first line is `safeParse`, so the contract has to be airtight. No DB. | ~5 ms    |
| `integration` | `tests/integration/order-actions.test.ts`, `tests/integration/patient-actions.test.ts`, `tests/integration/test-actions.test.ts` | Server Actions driven end-to-end against a real Postgres (via `TEST_DATABASE_URL`).            | ~hundreds of ms |

Run everything with `npm test`, or pick one project:

```bash
npm run test:domain                     # or: npm test -- --project=domain
npm run test:schemas                    # or: npm test -- --project=schemas
npm run test:integration                # or: npm test -- --project=integration
```

The `domain` and `schemas` projects are framework-free and run without Docker or any DB — useful for a fast feedback loop while editing rules or contracts.

### Running the integration suite

The integration suite needs a real Postgres. The cleanest local setup, using the included `docker-compose.yml`:

```bash
docker compose up -d                                  # if not already running
npm run db:test:create                                # creates lab_orders_test once
TEST_DATABASE_URL=postgresql://postgres:postgres@localhost:5432/lab_orders_test \
  npm run test:integration
```

`tests/integration/setup.ts` runs one `prisma db push` per process (~600 ms), then each suite truncates the tables in `beforeEach`. The database itself is reused across runs.

If `TEST_DATABASE_URL` is unset, the integration suite is **skipped with a loud warning** (the domain and schemas projects still run). CI sets the var unconditionally — the workflow's `services.postgres` provides the DB — so any green CI run has all three projects passing.

### What's actually covered

**`domain` — pure rules**

- `computeOrderSummary` — empty order, single line, multi-line totals, max-turnaround ready date.
- `estimateReadyDate` — calendar-day offset, no mutation of the input date, null when no lines.
- `canTransition` — every valid edge, every invalid edge, no-op rejection, "cannot SUBMIT with 0 lines".
- `canEditOrder` / `canAddLine` / `canRemoveLine` / `canChangePatient` — true only in `DRAFT`.
- **Snapshot integrity (domain level)** — given only line snapshots, the domain returns a total unaffected by later catalog mutation.

**`schemas` — Zod contracts**

- `patientSchema` — required fields, trimmed names, optional email/phone, DOB regex + calendar validity (Feb 30 rejected).
- `labTestSchema` + `dollarsToCents` — uppercase code regex, length cap, non-negative price with ≤2 decimals, integer turnaround within bounds, dollar→cents round-trips.
- `orderStatusSchema`, `createOrderSchema`, `addLineSchema`, `removeLineSchema`, `transitionSchema`, `changePatientSchema` — every mutation's input contract, including enum case-sensitivity.

**`integration` — Server Actions against Postgres**

- **Snapshot integrity at the action layer** — `addLineAction` writes a line; the catalog price is then doubled; the persisted order total still equals the original snapshot.
- **Policy enforcement at the action boundary** — `addLineAction` on a `SUBMITTED` order is rejected; `transitionAction(DRAFT→SUBMITTED)` is rejected when `lineCount=0`; inactive tests can't be added; `changePatientAction` on a non-`DRAFT` order is rejected.
- **Atomic recompute** — `removeLineAction` recomputes `totalCents` and `readyDate` in lockstep with the persisted line set.
- **Lost-update prevention under concurrent writes** — two `addLineAction` calls fired in parallel against the same order both succeed and the persisted total equals the sum of both line prices.
- **Patient and lab-test actions** — name trimming, DOB stored at local midnight, dollar→cents persistence, soft-toggling `active`.

What's deliberately *not* here: no Playwright / browser tests, no component-level React tests. The domain and schema projects pin the rules; the integration project pins the action contract. The UI is thin enough that the seams above catch the regressions that actually matter — see "Out of scope" below.

## Deploying to Vercel

1. **Provision Postgres.** Use Vercel Postgres or Neon — both have a 1-click integration from the Vercel dashboard. Either way you get two URLs: pooled (port 6543) and direct (port 5432).
2. **Env vars.** Set `DATABASE_URL` (pooled) and `DIRECT_URL` (direct) in Vercel → Project → Settings → Environment Variables for both **Production** and **Preview**. The 1-click DB integrations populate these for you; double-check both scopes.
3. **Build script.** `npm run build` runs `prisma generate && prisma migrate deploy && next build`. **Migrations apply automatically on every deploy** and are idempotent — already-applied migrations are skipped.
4. **First-time seeding.** `npm run db:seed` is *not* part of the build, because the seed starts with `deleteMany` and would wipe production on every redeploy. To seed prod once, export the production `DIRECT_URL` locally and run `npm run db:seed` from your machine.
5. **Caveat: no auth.** Every Server Action is unauthenticated — anyone with the URL can mutate. For a quick gate use Vercel deployment protection (Pro plan). The proper fix is wrapping each action with `getCurrentUser(...)` and a permission check (see "Out of scope" — the actions are the natural seam).

## Trade-offs

- **SQLite → Postgres.** Discussed above. One-line Prisma datasource change; zero application code touched; local dev kept frictionless via docker-compose.
- **Persisted totals vs. derived-on-read.** Persisted. Reads stay cheap and lists/dashboards don't need to JOIN through line items. The cost is the invariant that persisted totals must match `sum(line snapshots)`; we enforce it by writing the line change and the recomputed summary in the same transaction.
- **Native `<select>` vs Radix Select.** Native, to avoid the bundle and complexity for a form that doesn't need a custom popover.
- **No optimistic UI.** Forms wait for the action then `router.refresh()` / `router.push()`. Simpler mental model; nothing to roll back on failure.

## Out of scope (deliberate cuts)

Named explicitly so they're not mistaken for gaps:

- **Audit trail / change history.** The line-snapshot model is already audit-friendly. The extension point is a dedicated `OrderEvent` table (status changes, who/when, before/after totals) — additive, no schema disruption.
- **Optimistic concurrency / multi-user editing.** `Order.updatedAt` is in place; an `Int @default(0) version` column plus a `where: { id, version: X }` check in updates would add optimistic locking without restructuring.
- **Auth / users / multi-tenancy.** Out of scope. The Server Action contract is the natural seam — wrap each action with `getCurrentUser(...)` and a permission check.
- **End-to-end browser tests (Playwright).** Deliberately deferred. The domain suite covers the rules; the integration suite covers the action contract against a real Postgres. A Playwright suite driving the orders kanban (drag-and-drop, transition buttons, form errors) is the natural next layer — out of scope for this MVP.

## Project layout

```
src/
  app/
    layout.tsx, page.tsx             # shell + dashboard
    patients/{page,new,[id]}/...     # list, create, detail/edit
    tests/{page,new}/...             # catalog + create
    orders/{page,new,[id]}/...       # list (filtered), create draft, detail
    */actions.ts                     # colocated Server Actions
  domain/                            # PURE — no framework imports.
    types.ts, order-summary.ts, order-policy.ts
  data/                              # Prisma-backed query/persistence
    patients.ts, tests.ts, orders.ts
  schemas/                           # shared Zod (client + server)
    patient.ts, test.ts, order.ts
  lib/
    prisma.ts                        # singleton client
    action-result.ts                 # { success, data | formError | fieldErrors }
    format.ts                        # formatCents, formatDate, toDateInputValue
    utils.ts                         # cn() class-merge helper
  components/
    ui/                              # button, input, label, card, table, badge, select, alert-dialog
    page-header.tsx, status-badge.tsx, empty-state.tsx
prisma/
  schema.prisma, seed.ts, migrations/...
tests/
  domain/order-summary.test.ts, order-policy.test.ts
  schemas/order.test.ts, patient.test.ts, test.test.ts
  integration/order-actions.test.ts, patient-actions.test.ts, test-actions.test.ts, setup.ts
.github/workflows/ci.yml             # lint+typecheck+domain, then integration on Postgres
docker-compose.yml                   # local Postgres 16
```

## AI tools & process

This project was built with assistance from **Claude Code** (Anthropic's CLI coding agent), and the brief explicitly invites that — so a transparent note on where the line sits.

The architecture and the load-bearing decisions were specified up front by me, the human, in [`CLAUDE_KICKSTART.md`](./CLAUDE_KICKSTART.md): the four-layer separation (UI → Server Actions → Data → pure Domain), money as integer cents, **line-level price/turnaround snapshots so a catalog edit never silently rewrites history**, persisted-and-recomputed totals inside a single Prisma transaction, status-gated editability, and the Vitest workspace split. Claude then implemented against that spec and wrote the tests that pin each invariant — particularly the snapshot-integrity and lost-update concurrency tests, which exist precisely because I named them as required.

What I actively reviewed and redirected: the choice to deviate from the kickstart's SQLite mandate in favor of Postgres (mine, for Vercel-deployability — see "A note on SQLite vs Postgres"); the decision to keep `status` as Zod-enum-backed `String` instead of a DB enum; the tradeoffs section; and this README. What I accepted with light editing: implementation of the domain rules, the Server Action skeletons, the Tailwind/Shadcn-style UI components, and the integration test scaffolding (single-fork Vitest pool, per-test truncation).

The intent is that every architectural decision in this repo is one I can defend in the follow-up conversation — which is the bar the brief is actually testing for.

## What I'd do next, given more time

- An `OrderEvent` audit trail and a "history" tab on the order detail page.
- Optimistic concurrency on `Order` (a `version` column + 409 handling in the UI).
- A Playwright suite covering the orders kanban (drag-and-drop, transition buttons, validation errors).
- A patient-search input on the orders list (currently a `<select>`).
- Soft-delete on patients (currently you can't disable a patient the way you can a test).
- Auth via NextAuth or Clerk, wrapping the Server Action contract.
