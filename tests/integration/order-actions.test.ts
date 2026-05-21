import { describe, it, expect, beforeEach, afterAll } from "vitest";
import { PrismaClient } from "@prisma/client";
import {
  addLineAction,
  changePatientAction,
  createDraftOrderAction,
  removeLineAction,
  transitionAction,
} from "@/app/orders/actions";

// A second client used only for arrange/assert. The action under test runs
// through the singleton in `@/lib/prisma`, which connects to the same temp file
// (DATABASE_URL is set by tests/integration/setup.ts before any import resolves).
const db = new PrismaClient();

afterAll(async () => {
  await db.$disconnect();
});

beforeEach(async () => {
  await db.orderLine.deleteMany();
  await db.order.deleteMany();
  await db.labTest.deleteMany();
  await db.patient.deleteMany();
});

async function seedPatient(suffix = "") {
  return db.patient.create({
    data: {
      firstName: `Pat${suffix}`,
      lastName: "User",
      dateOfBirth: new Date(1990, 0, 1),
    },
  });
}

async function seedTest(overrides: Partial<{ code: string; priceCents: number; turnaroundDays: number; active: boolean }> = {}) {
  return db.labTest.create({
    data: {
      code: overrides.code ?? `T${Math.random().toString(36).slice(2, 6).toUpperCase()}`,
      name: "Test",
      priceCents: overrides.priceCents ?? 1000,
      turnaroundDays: overrides.turnaroundDays ?? 2,
      active: overrides.active ?? true,
    },
  });
}

async function seedDraftWithoutLines() {
  const patient = await seedPatient();
  const created = await createDraftOrderAction({ patientId: patient.id });
  if (!created.success) throw new Error("createDraftOrderAction failed in arrange");
  return { patientId: patient.id, orderId: created.data.id };
}

// ─────────────────────────────────────────────────────────────────────────────
// Snapshot integrity (the central invariant) — at the action layer, where the
// snapshot is actually written. Domain tests cover the math; this asserts the
// action persists snapshots that survive later catalog mutation.
// ─────────────────────────────────────────────────────────────────────────────
describe("snapshot integrity at the action layer", () => {
  it("addLineAction writes snapshots that survive a later catalog price change", async () => {
    const { orderId } = await seedDraftWithoutLines();
    const test = await seedTest({ code: "ORIG", priceCents: 2500, turnaroundDays: 3 });

    const add = await addLineAction({ orderId, labTestId: test.id });
    expect(add.success).toBe(true);

    // Catalog mutates AFTER the line is added.
    await db.labTest.update({ where: { id: test.id }, data: { priceCents: 9999 } });

    const order = await db.order.findUnique({
      where: { id: orderId },
      include: { lines: true },
    });
    expect(order!.totalCents).toBe(2500);
    expect(order!.lines[0].priceCentsSnapshot).toBe(2500);
    expect(order!.lines[0].testCodeSnapshot).toBe("ORIG");
    expect(order!.lines[0].turnaroundDaysSnapshot).toBe(3);
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// Policy enforcement at the action boundary — the action layer must reject
// status-violating mutations even when the UI would never offer them.
// ─────────────────────────────────────────────────────────────────────────────
describe("policy enforcement", () => {
  it("addLineAction rejects when the order is SUBMITTED", async () => {
    const { orderId } = await seedDraftWithoutLines();
    const t1 = await seedTest({ code: "AAA" });
    const t2 = await seedTest({ code: "BBB" });

    await addLineAction({ orderId, labTestId: t1.id });
    const submit = await transitionAction({ orderId, to: "SUBMITTED" });
    expect(submit.success).toBe(true);

    const result = await addLineAction({ orderId, labTestId: t2.id });
    expect(result.success).toBe(false);
    if (!result.success) expect(result.formError).toMatch(/SUBMITTED/);

    // And nothing was persisted.
    const after = await db.order.findUnique({
      where: { id: orderId },
      include: { lines: true },
    });
    expect(after!.lines.length).toBe(1);
  });

  it("transitionAction rejects DRAFT → SUBMITTED with zero lines", async () => {
    const { orderId } = await seedDraftWithoutLines();

    const result = await transitionAction({ orderId, to: "SUBMITTED" });
    expect(result.success).toBe(false);
    if (!result.success) expect(result.formError).toMatch(/no lines/i);

    const order = await db.order.findUnique({ where: { id: orderId } });
    expect(order!.status).toBe("DRAFT");
  });

  it("addLineAction rejects disabled (inactive) lab tests", async () => {
    const { orderId } = await seedDraftWithoutLines();
    const t = await seedTest({ code: "OFF", active: false });

    const result = await addLineAction({ orderId, labTestId: t.id });
    expect(result.success).toBe(false);
    if (!result.success) expect(result.formError).toMatch(/disabled/i);
  });

  it("changePatientAction rejects on a SUBMITTED order", async () => {
    const { orderId, patientId } = await seedDraftWithoutLines();
    const otherPatient = await seedPatient("Other");
    const t = await seedTest();
    await addLineAction({ orderId, labTestId: t.id });
    await transitionAction({ orderId, to: "SUBMITTED" });

    const result = await changePatientAction({ orderId, patientId: otherPatient.id });
    expect(result.success).toBe(false);

    const order = await db.order.findUnique({ where: { id: orderId } });
    expect(order!.patientId).toBe(patientId);
  });

  // CANCELLED is terminal: nothing else should move the order. Submit → cancel
  // is the most realistic path to a CANCELLED order with lines, so we use it as
  // the setup instead of going straight to cancel from DRAFT.
  it("submit then cancel — addLine, removeLine, and transition→COMPLETED all reject afterward", async () => {
    const { orderId } = await seedDraftWithoutLines();
    const t1 = await seedTest({ code: "CAN1" });
    const t2 = await seedTest({ code: "CAN2" });
    const addFirst = await addLineAction({ orderId, labTestId: t1.id });
    expect(addFirst.success).toBe(true);

    const submit = await transitionAction({ orderId, to: "SUBMITTED" });
    expect(submit.success).toBe(true);
    const cancel = await transitionAction({ orderId, to: "CANCELLED" });
    expect(cancel.success).toBe(true);

    // Snapshot the line id while it still exists, so the removeLine test below
    // exercises the policy gate (not just a "line doesn't exist" path).
    const lines = await db.orderLine.findMany({ where: { orderId } });
    const surviving = lines[0];
    expect(surviving).toBeDefined();

    const addAfter = await addLineAction({ orderId, labTestId: t2.id });
    expect(addAfter.success).toBe(false);
    if (!addAfter.success) expect(addAfter.formError).toMatch(/CANCELLED/);

    const removeAfter = await removeLineAction({ orderId, lineId: surviving.id });
    expect(removeAfter.success).toBe(false);
    if (!removeAfter.success) expect(removeAfter.formError).toMatch(/CANCELLED/);

    const completeAfter = await transitionAction({ orderId, to: "COMPLETED" });
    expect(completeAfter.success).toBe(false);

    // And the order is still exactly as it was right after the cancel: status
    // CANCELLED, one line, totals computed from that line.
    const after = await db.order.findUnique({
      where: { id: orderId },
      include: { lines: true },
    });
    expect(after!.status).toBe("CANCELLED");
    expect(after!.lines.length).toBe(1);
  });

  it("removeLineAction rejects when the lineId belongs to a different order", async () => {
    // Two draft orders, each with its own line. We then try to remove order A's
    // line through order B's id — the compound WHERE (id + orderId) must catch
    // this and reject, otherwise the action would silently no-op without an error.
    const a = await seedDraftWithoutLines();
    const b = await seedDraftWithoutLines();
    const tA = await seedTest({ code: "AONE" });
    const tB = await seedTest({ code: "BONE" });
    await addLineAction({ orderId: a.orderId, labTestId: tA.id });
    await addLineAction({ orderId: b.orderId, labTestId: tB.id });

    const aLine = (await db.orderLine.findFirst({ where: { orderId: a.orderId } }))!;
    const result = await removeLineAction({ orderId: b.orderId, lineId: aLine.id });
    expect(result.success).toBe(false);
    if (!result.success) expect(result.formError).toMatch(/not found/i);

    // Neither order had its line set disturbed.
    const aLines = await db.orderLine.count({ where: { orderId: a.orderId } });
    const bLines = await db.orderLine.count({ where: { orderId: b.orderId } });
    expect(aLines).toBe(1);
    expect(bLines).toBe(1);
  });

  it("removeLineAction rejects on a SUBMITTED order", async () => {
    const { orderId } = await seedDraftWithoutLines();
    const t = await seedTest({ code: "RMSUB" });
    await addLineAction({ orderId, labTestId: t.id });
    const submit = await transitionAction({ orderId, to: "SUBMITTED" });
    expect(submit.success).toBe(true);

    const line = (await db.orderLine.findFirst({ where: { orderId } }))!;
    const result = await removeLineAction({ orderId, lineId: line.id });
    expect(result.success).toBe(false);
    if (!result.success) expect(result.formError).toMatch(/SUBMITTED/);

    // Line still there.
    const still = await db.orderLine.count({ where: { orderId } });
    expect(still).toBe(1);
  });

  it("transitionAction({to: same status}) fails and leaves updatedAt untouched", async () => {
    // Same-state transitions aren't part of the lifecycle — canTransition
    // returns ok:false for them. The action must surface that as a fail AND
    // must not have written anything that would bump updatedAt.
    const { orderId } = await seedDraftWithoutLines();
    const before = await db.order.findUnique({ where: { id: orderId } });
    const beforeUpdatedAt = before!.updatedAt.getTime();

    const result = await transitionAction({ orderId, to: "DRAFT" });
    expect(result.success).toBe(false);

    const after = await db.order.findUnique({ where: { id: orderId } });
    expect(after!.status).toBe("DRAFT");
    expect(after!.updatedAt.getTime()).toBe(beforeUpdatedAt);
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// Atomic recompute — totals and ready date must stay in lockstep with the line
// set; the action recomputes from a fresh in-tx read after every mutation.
// ─────────────────────────────────────────────────────────────────────────────
describe("totals and ready date stay in lockstep with the line set", () => {
  it("removeLineAction recomputes total and ready date", async () => {
    const { orderId } = await seedDraftWithoutLines();
    const t1 = await seedTest({ code: "FAST", priceCents: 1000, turnaroundDays: 1 });
    const t2 = await seedTest({ code: "SLOW", priceCents: 2000, turnaroundDays: 5 });

    await addLineAction({ orderId, labTestId: t1.id });
    await addLineAction({ orderId, labTestId: t2.id });

    const before = await db.order.findUnique({
      where: { id: orderId },
      include: { lines: true },
    });
    expect(before!.totalCents).toBe(3000);
    const slowLineId = before!.lines.find((l) => l.priceCentsSnapshot === 2000)!.id;
    const orderDate = before!.createdAt;
    const expectedReadyBefore = new Date(orderDate);
    expectedReadyBefore.setDate(expectedReadyBefore.getDate() + 5);
    expect(before!.readyDate?.toISOString()).toBe(expectedReadyBefore.toISOString());

    await removeLineAction({ orderId, lineId: slowLineId });

    const after = await db.order.findUnique({
      where: { id: orderId },
      include: { lines: true },
    });
    expect(after!.lines.length).toBe(1);
    expect(after!.totalCents).toBe(1000);
    const expectedReadyAfter = new Date(orderDate);
    expectedReadyAfter.setDate(expectedReadyAfter.getDate() + 1);
    expect(after!.readyDate?.toISOString()).toBe(expectedReadyAfter.toISOString());
  });

  // The lost-update test: two addLine calls racing on the same order. Pre-fix,
  // both transactions read an empty line set, computed totals based on their
  // single new line only, and the second commit silently lost the first's
  // contribution. Post-fix, the recompute happens inside the tx against a fresh
  // findMany — both lines must end up represented in the persisted total.
  //
  // A single iteration of this race can pass by luck (the OS scheduler is the
  // arbiter, not us). We loop ten times against a freshly-seeded order each
  // pass — if the bug regresses, at least one iteration will reliably trip.
  it("concurrent addLineAction calls don't lose updates (looped to catch races)", async () => {
    for (let i = 0; i < 10; i++) {
      // Per-iteration patient + tests so each pass starts on a clean order with
      // its own catalog rows. We avoid sharing tests across iterations so a
      // stale unique-code constraint can't mask a race failure.
      const patient = await db.patient.create({
        data: {
          firstName: `Loop${i}`,
          lastName: "User",
          dateOfBirth: new Date(1990, 0, 1),
        },
      });
      const created = await createDraftOrderAction({ patientId: patient.id });
      if (!created.success) throw new Error("seed draft failed");
      const orderId = created.data.id;

      const t1 = await seedTest({
        code: `LOOP${i}A`,
        priceCents: 1000 + i,
        turnaroundDays: 1,
      });
      const t2 = await seedTest({
        code: `LOOP${i}B`,
        priceCents: 2000 + i,
        turnaroundDays: 3,
      });

      const [r1, r2] = await Promise.all([
        addLineAction({ orderId, labTestId: t1.id }),
        addLineAction({ orderId, labTestId: t2.id }),
      ]);
      expect(r1.success, `iteration ${i} r1`).toBe(true);
      expect(r2.success, `iteration ${i} r2`).toBe(true);

      const order = await db.order.findUnique({
        where: { id: orderId },
        include: { lines: true },
      });
      expect(order!.lines.length, `iteration ${i} line count`).toBe(2);
      const expectedTotal =
        order!.lines.reduce((sum, l) => sum + l.priceCentsSnapshot, 0);
      expect(order!.totalCents, `iteration ${i} total`).toBe(expectedTotal);
      // And the absolute total should match the sum of the two tests we created.
      expect(order!.totalCents, `iteration ${i} absolute`).toBe(
        t1.priceCents + t2.priceCents,
      );
    }
  });
});
