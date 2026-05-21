# Lab Orders Lite — Build Specification

> This document is the single source of truth for building **Lab Orders Lite**. It is written to kick off a Claude Code session. Treat the **Architectural Directives** and **Locked Decisions** sections as non-negotiable constraints. When a detail is unspecified, prefer the simplest choice that respects these directives, and note any assumption in the project README.

---

## 1. Project Goal

A small but production-quality clinical management MVP for managing **Patients**, a **Lab Test Catalog**, and **Orders**. The point of this build is to demonstrate senior-level architectural thinking: strict data integrity, clean separation of concerns, isolated and well-tested business logic, and a zero-friction local setup.

**Quality bar:** A polished, reliable core beats unfinished breadth. Every line of code should be something we'd defend in a code review.

---

## 2. Tech Stack (Locked)

| Concern        | Choice                                              |
| -------------- | --------------------------------------------------- |
| Framework      | **Next.js 15** — App Router **only** (no Pages router) |
| Language       | **TypeScript** (strict mode on)                     |
| Database       | **SQLite** (file-based, zero config)                |
| ORM            | **Prisma**                                          |
| UI / Styling   | **Tailwind CSS + Shadcn UI + Lucide Icons**         |
| Forms / Validation | **React Hook Form + Zod**                       |
| Testing        | **Vitest** (focused on the pure domain layer)       |

---

## 3. Core Architectural Directives (Non-Negotiable)

1. **Zero-Friction Local Environment.** Use SQLite via a local `.db` file. **Do NOT** configure PostgreSQL, Docker, or any external DB provider. `git clone` → `npm install` → migrate/seed → `npm run dev` must Just Work.
2. **Server-First Mutations.** All creates/updates/deletes go through **Next.js Server Actions**. **Do NOT** build REST API routes (`/api/...`) for form submissions or mutations.
3. **Client-Side Restraint.** Server Components by default. Reach for `"use client"` only where interactivity genuinely requires it (Shadcn interactive components, React Hook Form). Keep the client bundle small.
4. **Business Logic Isolation.** All pure domain calculations and rules (order totals, ready-date estimation, editability gating, status-transition validity) live in **framework-free TypeScript modules** with no imports from Next.js, Prisma, or React. They take plain data in and return plain data out, so they are trivially unit-testable.

---

## 4. Locked Domain Decisions

These are deliberate design choices. They are the heart of the "trade-offs" and "data integrity" story and should be defended in the README.

### 4.1 Money is integer cents
All monetary values (`LabTest.price`, order totals, line snapshots) are stored and computed as **integer cents**. No floats touch money. Format to currency only at the display boundary.

### 4.2 Line-level price & turnaround snapshots
**Invariant:** *Every order line snapshots the catalog test's price, turnaround, name, and code at the moment the line is added to the order.*

The catalog (`LabTest`) can change over time. Orders must not silently rewrite their own history when a catalog price changes. Therefore:
- An order's total is the **sum of its lines' price snapshots** — never a live join to the current catalog price.
- A line added today snapshots today's catalog values. Existing lines are untouched.
- This keeps historical orders financially correct and makes the model audit-*friendly* by design.

### 4.3 Totals & ready date are persisted, recomputed on every line change
`Order.totalCents` and `Order.readyDate` are **stored** on the order and **recomputed** whenever the line set changes (line added or removed). The recomputation always flows through the single pure function `computeOrderSummary(lines)`. Reads are cheap and the DB stays self-consistent. The *calculation* never lives in a Server Action — actions call the domain function.

### 4.4 Editability is gated by status (the central business rule)
Orders are **editable**, but editability is a function of status, not a global capability. Editing means **structured line-level mutations**, never a blanket "overwrite the whole order" form.

**Status lifecycle:**

```
        ┌─────────┐   submit    ┌───────────┐  complete   ┌───────────┐
        │  DRAFT  │ ──────────▶ │ SUBMITTED │ ──────────▶ │ COMPLETED │
        └────┬────┘             └─────┬─────┘             └───────────┘
             │ cancel                 │ cancel
             ▼                        ▼
        ┌───────────┐           ┌───────────┐
        │ CANCELLED │ ◀─────────┘ CANCELLED │  (terminal)
        └───────────┘             └───────────┘
```

**Editability matrix:**

| Status      | Add/Remove lines | Change patient | Submit | Cancel | Notes                              |
| ----------- | :--------------: | :------------: | :----: | :----: | ---------------------------------- |
| `DRAFT`     | ✅               | ✅             | ✅     | ✅     | Fully editable working state       |
| `SUBMITTED` | ❌               | ❌             | ❌     | ✅     | Tests are "with the lab" — locked  |
| `COMPLETED` | ❌               | ❌             | ❌     | ❌     | Terminal, read-only                |
| `CANCELLED` | ❌               | ❌             | ❌     | ❌     | Terminal, read-only                |

- An order may only be **submitted** if it has **at least one line**.
- All gating logic lives in the domain layer (`canEditOrder`, `canAddLine`, `canTransition`, etc.), is called by Server Actions before any mutation, and is unit-tested directly.
- `status` is stored as a `String` in SQLite (Prisma/SQLite enum support is unreliable) and guarded by a **Zod enum** at every boundary.

### 4.5 Ready-date rule
`readyDate = orderDate + max(turnaroundDaysSnapshot across all lines)`, in **calendar days**. Tests run in parallel, so the order is ready when the slowest test finishes. An order with zero lines has `readyDate = null`. The function signature is kept clean so a future business-day/holiday calculator can be swapped in without touching callers.

### 4.6 Explicitly Out of Scope (deliberate cuts)
These are named so reviewers see them as conscious decisions, not gaps:
- **Audit trail / change history.** Out of scope. The line-snapshot model is already audit-friendly; a dedicated `OrderEvent` table would be the extension point.
- **Optimistic concurrency / multi-user editing.** Out of scope. `Order.updatedAt` (and optionally a `version` column) is the seam for adding optimistic locking later.
- **Auth / users / multi-tenancy.** Out of scope for this MVP.

---

## 5. Data Model (Prisma Schema)

```prisma
datasource db {
  provider = "sqlite"
  url      = env("DATABASE_URL")
}

generator client {
  provider = "prisma-client-js"
}

model Patient {
  id          String   @id @default(cuid())
  firstName   String
  lastName    String
  dateOfBirth DateTime
  email       String?
  phone       String?
  createdAt   DateTime @default(now())
  updatedAt   DateTime @updatedAt
  orders      Order[]
}

model LabTest {
  id             String      @id @default(cuid())
  code           String      @unique          // e.g. "CBC"
  name           String                        // e.g. "Complete Blood Count"
  priceCents     Int                           // integer cents, never float
  turnaroundDays Int                           // calendar days
  active         Boolean     @default(true)    // soft-disable instead of delete
  createdAt      DateTime    @default(now())
  updatedAt      DateTime    @updatedAt
  orderLines     OrderLine[]
}

model Order {
  id         String      @id @default(cuid())
  patientId  String
  patient    Patient     @relation(fields: [patientId], references: [id])
  status     String      @default("DRAFT")     // guarded by Zod enum: DRAFT|SUBMITTED|COMPLETED|CANCELLED
  totalCents Int         @default(0)            // recomputed on every line change
  readyDate  DateTime?                          // null until at least one line exists
  createdAt  DateTime    @default(now())
  updatedAt  DateTime    @updatedAt
  lines      OrderLine[]

  @@index([patientId])
  @@index([status])
}

model OrderLine {
  id                     String   @id @default(cuid())
  orderId                String
  order                  Order    @relation(fields: [orderId], references: [id], onDelete: Cascade)
  labTestId              String
  labTest                LabTest  @relation(fields: [labTestId], references: [id])

  // --- snapshots captured at the moment the line is added ---
  testCodeSnapshot       String
  testNameSnapshot       String
  priceCentsSnapshot     Int
  turnaroundDaysSnapshot Int
  // ----------------------------------------------------------

  createdAt              DateTime @default(now())

  @@index([orderId])
}
```

**Schema notes for the implementer:**
- `priceCents` / `*CentsSnapshot` are integers. Add a tiny `formatCents(cents)` display helper.
- `LabTest.active = false` soft-disables a test (hide from the "add test" picker) without breaking historical orders that reference it.
- `OrderLine` keeps `labTestId` for traceability **and** the snapshots for correctness. The snapshots are the source of truth for money/dates; the FK is for reference only.

---

## 6. Domain Layer (Pure, Framework-Free)

Location: `src/domain/`. **No imports from Next.js, Prisma, or React.** Inputs and outputs are plain TS types. This is the most heavily tested part of the app.

### 6.1 Types (`src/domain/types.ts`)
```ts
export const ORDER_STATUSES = ["DRAFT", "SUBMITTED", "COMPLETED", "CANCELLED"] as const;
export type OrderStatus = (typeof ORDER_STATUSES)[number];

export interface OrderLineSnapshot {
  priceCentsSnapshot: number;
  turnaroundDaysSnapshot: number;
}

export interface OrderSummary {
  totalCents: number;
  readyDate: Date | null;
}
```

### 6.2 Pricing & scheduling (`src/domain/order-summary.ts`)
```ts
/** Sum of line price snapshots + ready date = orderDate + max(turnaround). */
export function computeOrderSummary(
  lines: OrderLineSnapshot[],
  orderDate: Date
): OrderSummary;

/** orderDate + max(turnaroundDays) calendar days; null if no lines. */
export function estimateReadyDate(
  lines: OrderLineSnapshot[],
  orderDate: Date
): Date | null;
```

### 6.3 Status & editability rules (`src/domain/order-policy.ts`)
```ts
export function canEditOrder(status: OrderStatus): boolean;       // true only for DRAFT
export function canAddLine(status: OrderStatus): boolean;
export function canRemoveLine(status: OrderStatus): boolean;
export function canChangePatient(status: OrderStatus): boolean;

/** Validates a status transition against the lifecycle + invariants. */
export function canTransition(
  from: OrderStatus,
  to: OrderStatus,
  ctx: { lineCount: number }   // e.g. cannot SUBMIT with 0 lines
): { ok: true } | { ok: false; reason: string };
```

These functions are the spec's central business logic. Server Actions **must** consult them before mutating; never inline these rules into an action.

---

## 7. Data Access Boundary

Location: `src/data/`. A thin layer wrapping Prisma so Server Components and Server Actions never sprinkle raw Prisma calls everywhere. Keeps the Postgres-migration story honest and makes data access mockable.

- `src/lib/prisma.ts` — singleton Prisma client (guard against hot-reload duplicate clients in dev).
- `src/data/patients.ts`, `src/data/tests.ts`, `src/data/orders.ts` — query/persistence functions returning domain-friendly shapes.

---

## 8. Validation & Server Action Contract

### 8.1 Shared Zod schemas (`src/schemas/`)
One schema per entity, **imported by both** the React Hook Form resolver (client) and the Server Action (server). Single source of truth — never duplicate validation.

### 8.2 Standard action result shape
Every Server Action returns the same discriminated union so forms can render errors uniformly:
```ts
export type ActionResult<T = void> =
  | { success: true; data: T }
  | { success: false; formError?: string; fieldErrors?: Record<string, string[]> };
```

### 8.3 Action pattern (every mutation follows this)
1. Parse input with the shared Zod schema → on failure return `fieldErrors`.
2. Load current state via the data layer.
3. **Consult the domain policy** (`canAddLine`, `canTransition`, …) → on violation return `formError`.
4. For line additions: **snapshot** the catalog test's current values onto the line.
5. Recompute the order via `computeOrderSummary` and persist total + ready date.
6. `revalidatePath(...)` the affected routes so lists/details refresh.
7. Return `{ success: true, data }`.

Actions live in `src/app/**/actions.ts` (colocated with the route) or `src/actions/` — pick one and be consistent.

---

## 9. Suggested Folder Structure

```
src/
  app/
    layout.tsx
    page.tsx                      # dashboard / landing
    patients/
      page.tsx                    # list
      new/page.tsx                # create form
      [id]/page.tsx               # detail / edit
      actions.ts
    tests/
      page.tsx
      new/page.tsx
      actions.ts
    orders/
      page.tsx                    # list + filter by patient/status
      new/page.tsx                # create draft + pick patient
      [id]/page.tsx               # detail: add/remove lines, submit, cancel
      actions.ts
  domain/                         # PURE — no framework imports. Heavily tested.
    types.ts
    order-summary.ts
    order-policy.ts
  data/                           # Prisma-backed query/persistence layer
    patients.ts
    tests.ts
    orders.ts
  schemas/                        # shared Zod schemas (client + server)
    patient.ts
    test.ts
    order.ts
  lib/
    prisma.ts                     # singleton client
    format.ts                     # formatCents, formatDate helpers
    action-result.ts              # ActionResult type
  components/
    ui/                           # shadcn primitives
    ...                           # composed feature components
prisma/
  schema.prisma
  seed.ts                         # deterministic seed data
tests/
  domain/
    order-summary.test.ts
    order-policy.test.ts
```

---

## 10. Testing Strategy (Vitest)

**Primary focus: the pure domain layer.** This is the highest-leverage testing and directly demonstrates testing discipline.

Required coverage:
- `computeOrderSummary` — empty order, single line, multiple lines, total = sum of snapshots.
- `estimateReadyDate` — ready date = `max` turnaround (not sum), null when no lines, correct calendar-day offset.
- `canTransition` — every valid edge, every invalid edge, and the "cannot SUBMIT with 0 lines" guard.
- `canEditOrder` / `canAddLine` / `canRemoveLine` — true only in permitted statuses.
- **Snapshot integrity** — a test asserting that changing the catalog price after a line is added does NOT change the existing order's total (verifies the snapshot invariant at the domain level).

Out of scope (state explicitly in README): Server Action integration tests and end-to-end browser tests — a conscious cut to focus effort on the domain core.

---

## 11. Seed Data

`prisma/seed.ts` must create deterministic data so the app is demoable immediately after setup:
- ~3 patients with realistic DOBs/contact info.
- ~6 lab tests (e.g. CBC, Lipid Panel, TSH, etc.) with varied prices and turnaround days.
- 1–2 sample orders in different statuses (one `DRAFT` with lines, one `SUBMITTED`).

---

## 12. Build Sequence (recommended order for the session)

1. Scaffold Next.js 15 + TS (strict) + Tailwind + Shadcn. Configure SQLite `DATABASE_URL` in `.env`.
2. Write `prisma/schema.prisma`, run first migration, write `seed.ts`, seed.
3. **Build and unit-test the entire `src/domain/` layer first** — before any UI. Get Vitest green.
4. Build the `src/data/` layer and `lib/prisma.ts`.
5. Patients: list → create → edit (shared Zod schema + action result pattern).
6. Test catalog: list → create.
7. Orders: create draft (pick patient) → detail page with add/remove line, submit, cancel — each routed through the domain policy + recompute.
8. Orders list with filter/search by patient and status.
9. Polish: empty states, formatted currency/dates, loading/disabled states on actions.
10. Write the project `README.md` (setup steps, architecture overview, trade-offs, known limitations).

---

## 13. Deliverable README (must include)

The final project `README.md` must cover:
- **Setup:** exact commands to clone, install, migrate, seed, and run.
- **Architecture overview:** the layered design (domain / data / actions / UI) and why.
- **Trade-offs:** SQLite-vs-Postgres (one-line Prisma datasource swap), the price-snapshot integrity decision, persisted-vs-derived totals, ready-date calendar-day assumption.
- **Known limitations & next steps:** audit trail, optimistic concurrency, auth — named as deliberate cuts with their extension seams.

---

## 14. Definition of Done

- `git clone && npm install && npx prisma migrate dev && npm run db:seed && npm run dev` works on a clean machine with no Docker.
- `npm test` (Vitest) is green, covering the full domain layer including the snapshot-integrity case.
- All mutations go through Server Actions; no `/api/*` mutation routes exist.
- Order editability strictly obeys the §4.4 status matrix, enforced from the domain layer.
- README explains setup, architecture, trade-offs, and limitations.
