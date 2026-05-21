"use server";

import { revalidatePath } from "next/cache";
import {
  addLineSchema,
  changePatientSchema,
  createOrderSchema,
  removeLineSchema,
  transitionSchema,
} from "@/schemas/order";
import { createDraftOrder, setPatient } from "@/data/orders";
import { computeOrderSummary } from "@/domain/order-summary";
import {
  canAddLine,
  canChangePatient,
  canRemoveLine,
  canTransition,
} from "@/domain/order-policy";
import { assertOrderStatus, type OrderStatus } from "@/domain/types";
import { prisma } from "@/lib/prisma";
import {
  ActionError,
  type ActionResult,
  fail,
  isRedirectError,
  mapPrismaError,
  ok,
  toFieldErrors,
} from "@/lib/action-result";

// Wraps an interactive transaction so ActionErrors thrown inside roll the tx back
// AND surface as a friendly fail() result. Prisma-known errors get mapped to
// fieldErrors / formError; anything else (including NEXT_REDIRECT) propagates.
async function runTx<T>(fn: () => Promise<T>): Promise<ActionResult<T>> {
  try {
    const data = await fn();
    return ok(data);
  } catch (e) {
    if (isRedirectError(e)) throw e;
    if (e instanceof ActionError) return fail(e.message);
    const mapped = mapPrismaError(e);
    if (mapped) return mapped as ActionResult<T>;
    throw e;
  }
}

// ──────────────────────────────────────────────────────────────────────────────
// Create draft. The only "create order" path — orders are always born in DRAFT.
// ──────────────────────────────────────────────────────────────────────────────
export async function createDraftOrderAction(input: { patientId: string }): Promise<ActionResult<{ id: string }>> {
  const parsed = createOrderSchema.safeParse(input);
  if (!parsed.success) return fail(undefined, toFieldErrors(parsed.error));

  try {
    const order = await createDraftOrder(parsed.data.patientId);
    revalidatePath("/orders");
    revalidatePath("/");
    return ok({ id: order.id });
  } catch (error) {
    if (isRedirectError(error)) throw error;
    const mapped = mapPrismaError(error);
    if (mapped) return mapped as ActionResult<{ id: string }>;
    throw error;
  }
}

// ──────────────────────────────────────────────────────────────────────────────
// Add line. Snapshots the catalog test's current values onto the line — that's
// what makes catalog price changes invisible to historical orders.
//
// All five steps (load order, policy check, snapshot, recompute, persist) run
// inside one interactive transaction. Totals are recomputed from a FRESH
// findMany on the line table inside the tx, not from the pre-read array, so
// concurrent add/remove calls cannot lose updates.
// ──────────────────────────────────────────────────────────────────────────────
export async function addLineAction(input: { orderId: string; labTestId: string }): Promise<ActionResult> {
  const parsed = addLineSchema.safeParse(input);
  if (!parsed.success) return fail(undefined, toFieldErrors(parsed.error));

  const result = await runTx(async () => {
    await prisma.$transaction(async (tx) => {
      // Pessimistic row lock first — Postgres READ COMMITTED would otherwise let
      // two concurrent addLine txs both observe an empty line set, each compute a
      // total over their own single new line, and have the second commit
      // overwrite the first's total. FOR UPDATE serializes same-order mutations
      // only; unrelated orders proceed in parallel. See order-actions race test.
      await tx.$queryRaw`SELECT id FROM "Order" WHERE id = ${parsed.data.orderId} FOR UPDATE`;

      const order = await tx.order.findUnique({
        where: { id: parsed.data.orderId },
        select: { id: true, status: true, createdAt: true },
      });
      if (!order) throw new ActionError("Order not found.");

      // Validate the DB -> domain seam. The Order.status column is plain text
      // (the Zod enum is the source of truth, see prisma/schema.prisma); this
      // narrows the raw string to OrderStatus before handing it to the policy.
      assertOrderStatus(order.status);
      if (!canAddLine(order.status)) {
        throw new ActionError(`Cannot add lines to a ${order.status} order.`);
      }

      const test = await tx.labTest.findUnique({ where: { id: parsed.data.labTestId } });
      if (!test) throw new ActionError("Lab test not found.");
      if (!test.active) throw new ActionError("That test is disabled.");

      await tx.orderLine.create({
        data: {
          orderId: order.id,
          labTestId: test.id,
          testCodeSnapshot: test.code,
          testNameSnapshot: test.name,
          priceCentsSnapshot: test.priceCents,
          turnaroundDaysSnapshot: test.turnaroundDays,
        },
      });

      const lines = await tx.orderLine.findMany({
        where: { orderId: order.id },
        select: { priceCentsSnapshot: true, turnaroundDaysSnapshot: true },
      });
      const summary = computeOrderSummary(lines, order.createdAt);

      await tx.order.update({ where: { id: order.id }, data: summary });
    });
  });

  if (result.success) {
    revalidatePath(`/orders/${parsed.data.orderId}`);
    revalidatePath("/orders");
  }
  return result;
}

// ──────────────────────────────────────────────────────────────────────────────
// Remove line. Same transactional shape as addLine.
// ──────────────────────────────────────────────────────────────────────────────
export async function removeLineAction(input: { orderId: string; lineId: string }): Promise<ActionResult> {
  const parsed = removeLineSchema.safeParse(input);
  if (!parsed.success) return fail(undefined, toFieldErrors(parsed.error));

  const result = await runTx(async () => {
    await prisma.$transaction(async (tx) => {
      // See addLineAction for why this row lock is required.
      await tx.$queryRaw`SELECT id FROM "Order" WHERE id = ${parsed.data.orderId} FOR UPDATE`;

      const order = await tx.order.findUnique({
        where: { id: parsed.data.orderId },
        select: { id: true, status: true, createdAt: true },
      });
      if (!order) throw new ActionError("Order not found.");

      // Validate the DB -> domain seam (see addLineAction for rationale).
      assertOrderStatus(order.status);
      if (!canRemoveLine(order.status)) {
        throw new ActionError(`Cannot remove lines from a ${order.status} order.`);
      }

      // deleteMany with a compound where ensures the line both exists AND belongs
      // to this order. Count === 0 means one or the other was false.
      const deleted = await tx.orderLine.deleteMany({
        where: { id: parsed.data.lineId, orderId: order.id },
      });
      if (deleted.count === 0) throw new ActionError("Line not found on this order.");

      const lines = await tx.orderLine.findMany({
        where: { orderId: order.id },
        select: { priceCentsSnapshot: true, turnaroundDaysSnapshot: true },
      });
      const summary = computeOrderSummary(lines, order.createdAt);

      await tx.order.update({ where: { id: order.id }, data: summary });
    });
  });

  if (result.success) {
    revalidatePath(`/orders/${parsed.data.orderId}`);
    revalidatePath("/orders");
  }
  return result;
}

// ──────────────────────────────────────────────────────────────────────────────
// Status transitions: submit / complete / cancel. The domain layer owns the rule.
//
// Wrapped in a transaction so the line-count check used by canTransition (e.g.
// "cannot SUBMIT with 0 lines") sees the same line set the status update will
// commit against — preventing a race where the last line is removed between the
// policy check and the status write.
// ──────────────────────────────────────────────────────────────────────────────
export async function transitionAction(input: { orderId: string; to: OrderStatus }): Promise<ActionResult> {
  const parsed = transitionSchema.safeParse(input);
  if (!parsed.success) return fail(undefined, toFieldErrors(parsed.error));

  const result = await runTx(async () => {
    await prisma.$transaction(async (tx) => {
      // See addLineAction for why this row lock is required.
      await tx.$queryRaw`SELECT id FROM "Order" WHERE id = ${parsed.data.orderId} FOR UPDATE`;

      const order = await tx.order.findUnique({
        where: { id: parsed.data.orderId },
        select: { id: true, status: true, _count: { select: { lines: true } } },
      });
      if (!order) throw new ActionError("Order not found.");

      // Validate the DB -> domain seam (see addLineAction for rationale).
      assertOrderStatus(order.status);
      const check = canTransition(order.status, parsed.data.to, {
        lineCount: order._count.lines,
      });
      if (!check.ok) throw new ActionError(check.reason);

      await tx.order.update({ where: { id: order.id }, data: { status: parsed.data.to } });
    });
  });

  if (result.success) {
    revalidatePath(`/orders/${parsed.data.orderId}`);
    revalidatePath("/orders");
    // Dashboard's draft/submitted counts depend on order status.
    revalidatePath("/");
  }
  return result;
}

// ──────────────────────────────────────────────────────────────────────────────
// Change patient (DRAFT-only). Useful for fixing a wrong selection at draft time.
// ──────────────────────────────────────────────────────────────────────────────
export async function changePatientAction(input: { orderId: string; patientId: string }): Promise<ActionResult> {
  const parsed = changePatientSchema.safeParse(input);
  if (!parsed.success) return fail(undefined, toFieldErrors(parsed.error));

  const result = await runTx(async () => {
    await prisma.$transaction(async (tx) => {
      // See addLineAction for why this row lock is required.
      await tx.$queryRaw`SELECT id FROM "Order" WHERE id = ${parsed.data.orderId} FOR UPDATE`;

      const order = await tx.order.findUnique({
        where: { id: parsed.data.orderId },
        select: { status: true },
      });
      if (!order) throw new ActionError("Order not found.");

      // Validate the DB -> domain seam (see addLineAction for rationale).
      assertOrderStatus(order.status);
      if (!canChangePatient(order.status)) {
        throw new ActionError(`Cannot change patient on a ${order.status} order.`);
      }

      await setPatient(parsed.data.orderId, parsed.data.patientId, tx);
    });
  });

  if (result.success) {
    revalidatePath(`/orders/${parsed.data.orderId}`);
    // Both the old and new patient's detail pages render their order list.
    revalidatePath("/patients", "layout");
  }
  return result;
}
