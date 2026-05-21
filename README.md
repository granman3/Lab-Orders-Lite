# Lab Orders Lite

A small but production-quality clinical management MVP for managing **Patients**, a **Lab Test Catalog**, and **Orders**. Built as a take-home with a focus on architectural clarity over feature breadth.

## Stack

| Concern            | Choice                                                |
| ------------------ | ----------------------------------------------------- |
| Framework          | Next.js 15 (App Router only)                          |
| Language           | TypeScript (strict)                                   |
| Database           | SQLite (file-based, zero config)                      |
| ORM                | Prisma                                                |
| UI                 | Tailwind CSS + Shadcn-style components + Lucide icons |
| Forms / validation | React Hook Form + Zod                                 |
| Testing            | Vitest (focused on the pure domain layer)             |

## Setup

Requires Node 20+ and npm.

```bash
git clone <repo>
cd "Lab Orders Lite"
npm install
npx prisma migrate dev           # create dev.db + apply migrations
npm run db:seed                  # seed 3 patients, 6 tests, 2 orders
npm run dev                      # http://localhost:3000
```

That's it. No Docker, no external database, no third-party services.

### Other useful scripts

| Script                | What it does                                         |
| --------------------- | ---------------------------------------------------- |
| `npm test`            | Run Vitest (the domain-layer test suite).            |
| `npm run build`       | Production build.                                    |
| `npm run db:reset`    | Drop and re-create the SQLite db, then re-seed.      |
| `npm run db:studio`   | Open Prisma Studio against the local SQLite file.    |

## Architecture

Four layers, all guarded by directionality:

```
  UI / pages  ─────▶  Server Actions  ─────▶  Data (Prisma)
                          │
                          └──▶  Domain  (pure TS — no Next, no Prisma, no React)
```

### Domain layer — `src/domain/`

The most heavily tested part of the codebase. Plain TypeScript in / plain TypeScript out, no framework imports anywhere in the folder. Owns:

- **Pricing & scheduling** — `computeOrderSummary(lines, orderDate)` returns `{ totalCents, readyDate }`. The single function that recomputes order totals and the estimated ready date.
- **Status & editability policy** — `canEditOrder`, `canAddLine`, `canRemoveLine`, `canChangePatient`, `canTransition(from, to, ctx)`. The lifecycle and editability matrix live here, *not* in Server Actions.

Because the domain is framework-free, it's trivially unit-testable, and the tests run in 5 ms.

### Data layer — `src/data/`

Thin shims over Prisma. Server Components and Server Actions never sprinkle raw Prisma calls — they go through `listPatients`, `getOrder`, `addLineAndRecompute`, etc. This keeps the Postgres-migration story honest and makes data access mockable in higher-level tests.

`src/lib/prisma.ts` is the singleton client (pinned to `globalThis` in dev so hot-reload doesn't fork connections).

### Server Action contract — `src/app/**/actions.ts`

Every mutation goes through a Server Action. **There are no `/api/*` mutation routes.** Each action follows the same five-step shape:

1. Parse with the shared Zod schema → return `fieldErrors` on failure.
2. Load current state via the data layer.
3. **Consult the domain policy** (`canAddLine`, `canTransition`, …) → return `formError` on violation.
4. For line additions: snapshot the catalog test's current values onto the line.
5. Recompute the summary via `computeOrderSummary` and persist `totalCents` + `readyDate` in the same transaction.
6. `revalidatePath` the affected routes and return `ok(data)`.

All actions return the same discriminated union (`ActionResult<T>`), so every form renders errors uniformly.

### Validation — `src/schemas/`

One Zod schema per entity, imported by both the React Hook Form resolver (client) and the Server Action (server). Validation is never duplicated.

### UI

Server Components by default. `"use client"` only appears where it has to (forms, transition buttons, the toggle-active button). The client bundle stays small as a result.

## Locked design decisions (with rationale)

### 1. Money is integer cents

`LabTest.priceCents`, `Order.totalCents`, and `OrderLine.priceCentsSnapshot` are all `Int`. The user types dollars ("25.00") in the form, the Zod schema converts to cents at the boundary, and floats never touch money again. Formatting back to currency only happens at the display boundary (`formatCents`).

### 2. Line-level price & turnaround snapshots

Every `OrderLine` carries `priceCentsSnapshot`, `turnaroundDaysSnapshot`, `testCodeSnapshot`, and `testNameSnapshot` captured at the moment the line is added. The order's total is the sum of those snapshots — **never** a live join to the current catalog price.

This is the central data-integrity decision in the app. The catalog evolves over time; orders must not silently rewrite their own history when a price changes. The model also makes historical orders audit-friendly by design.

The domain test `tests/domain/order-summary.test.ts → "a later catalog price change does not affect an order's total"` exercises this invariant.

### 3. Totals & ready date are persisted, recomputed on every line change

`Order.totalCents` and `Order.readyDate` are *stored* on the order and *recomputed* whenever the line set changes. Reads stay cheap and the DB stays self-consistent. Recomputation always flows through `computeOrderSummary` — Server Actions never inline the math.

The downside is that the order summary must stay in lockstep with its line set; that's enforced by writing the line change and the recomputed summary in the same `prisma.$transaction`.

### 4. Editability is strictly status-gated

Orders are editable, but editability is a function of status, not a global capability. There is no blanket "edit order" form — editing means structured line-level mutations.

| Status      | Add/Remove lines | Change patient | Submit | Cancel |
| ----------- | :--------------: | :------------: | :----: | :----: |
| `DRAFT`     | ✅               | ✅             | ✅     | ✅     |
| `SUBMITTED` | ❌               | ❌             | ❌     | ✅     |
| `COMPLETED` | ❌               | ❌             | ❌     | ❌     |
| `CANCELLED` | ❌               | ❌             | ❌     | ❌     |

`DRAFT → SUBMITTED` requires at least one line — without that guard a user could ship an empty order to the lab. All gating logic lives in `src/domain/order-policy.ts`, is called by Server Actions before any mutation, and is unit-tested directly. The detail-page UI also consults the policy to decide which transition buttons to render, so the UI and the server enforce the same rule.

`status` is stored as `String` (Prisma/SQLite enum support is unreliable) and guarded by a Zod enum at every boundary.

### 5. Ready date = orderDate + max(turnaround), in calendar days

Tests run in parallel at the lab, so the order is ready when the slowest line finishes — `max`, not `sum`. Calendar days, not business days; the function signature is narrow enough that a future business-day/holiday calculator can drop in without touching callers. An order with zero lines has `readyDate = null`.

## Testing strategy

The pure domain layer is the heaviest-leveraged testing target. `npm test` runs:

- `computeOrderSummary` — empty order, single line, multi-line totals, max-turnaround ready date.
- `estimateReadyDate` — calendar-day offset, no mutation of the input date.
- `canTransition` — every valid edge, every invalid edge, no-op rejection, "cannot SUBMIT with 0 lines".
- `canEditOrder` / `canAddLine` / `canRemoveLine` / `canChangePatient` — true only in `DRAFT`.
- **Snapshot integrity** — verifies that a later catalog price change does not change an existing order's total.

16 tests, all green.

**Server Action and end-to-end tests are out of scope** — a conscious cut to focus effort on the domain core. The Server Action layer is intentionally thin (parse → policy → snapshot → recompute → persist), so most of its risk is covered by the domain tests it delegates to.

## Trade-offs

- **SQLite vs Postgres.** SQLite for zero-friction local setup. The Prisma datasource is a one-line swap, and because the data layer is the only thing that talks to Prisma, no application code needs to change. Note that two specific things would need attention in Postgres: SQLite's lack of native enums is moot (we already store `status` as String guarded by Zod), and the `$transaction([...])` writes assume a relational DB and would carry over verbatim.
- **Persisted totals vs. derived-on-read.** Persisted. Reads stay cheap and lists/dashboards don't need to JOIN through line items. The cost is the invariant that the persisted totals must match `sum(line snapshots)`; we enforce it by writing the line change and the recomputed summary in the same transaction.
- **Native `<select>` vs Radix Select.** Native, to avoid the bundle and complexity for a form that doesn't need a custom popover.
- **No optimistic UI.** Forms wait for the action and then `router.refresh()` or `router.push()`. Simpler mental model; nothing to roll back on failure.

## Out of scope (deliberate cuts)

Named explicitly so they're not mistaken for gaps:

- **Audit trail / change history.** The line-snapshot model is already audit-friendly. The extension point is a dedicated `OrderEvent` table (status changes, who/when, before/after totals) — additive, no schema disruption.
- **Optimistic concurrency / multi-user editing.** `Order.updatedAt` is in place; an `Int @default(0) version` column plus a `where: { id, version: X }` check in updates would add optimistic locking without restructuring.
- **Auth / users / multi-tenancy.** Out of scope. The Server Action contract is the natural seam — wrap each action with `getCurrentUser(...)` and a permission check.
- **Server Action integration tests.** Domain tests cover the rules; an integration suite (e.g. `vitest` driving a test Prisma client) would be the natural next step.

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
    ui/                              # button, input, label, card, table, badge, select
    page-header.tsx, status-badge.tsx, empty-state.tsx
prisma/
  schema.prisma, seed.ts, migrations/...
tests/
  domain/order-summary.test.ts, order-policy.test.ts
```

## What I'd do next, given more time

- An `OrderEvent` audit trail and a "history" tab on the order detail page.
- Optimistic concurrency on `Order` (a `version` column + 409 handling in the UI).
- Server Action integration tests (Vitest + a transactional Prisma test client) to cover the action contract end-to-end.
- A patient-search input on the orders list (currently a `<select>`).
- A confirmation dialog on destructive transitions (`Cancel`, `Submit`).
- Soft-delete on patients (currently you can't disable a patient the way you can a test).
