"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import {
  addLineSchema,
  changePatientSchema,
  createOrderSchema,
  removeLineSchema,
  transitionSchema,
} from "@/schemas/order";
import {
  addLineAndRecompute,
  createDraftOrder,
  getOrder,
  removeLineAndRecompute,
  setPatient,
  setStatus,
} from "@/data/orders";
import { getLabTest } from "@/data/tests";
import { computeOrderSummary } from "@/domain/order-summary";
import {
  canAddLine,
  canChangePatient,
  canRemoveLine,
  canTransition,
} from "@/domain/order-policy";
import type { OrderStatus } from "@/domain/types";
import { type ActionResult, fail, ok } from "@/lib/action-result";

function toFieldErrors(zodFormatted: Record<string, unknown>): Record<string, string[]> {
  const out: Record<string, string[]> = {};
  for (const [key, value] of Object.entries(zodFormatted)) {
    if (key === "_errors") continue;
    const errs = (value as { _errors?: string[] })?._errors;
    if (errs && errs.length > 0) out[key] = errs;
  }
  return out;
}

// ──────────────────────────────────────────────────────────────────────────────
// Create draft. The only "create order" path — orders are always born in DRAFT.
// ──────────────────────────────────────────────────────────────────────────────
export async function createDraftOrderAction(input: { patientId: string }): Promise<ActionResult<{ id: string }>> {
  const parsed = createOrderSchema.safeParse(input);
  if (!parsed.success) return fail(undefined, toFieldErrors(parsed.error.format()));

  const order = await createDraftOrder(parsed.data.patientId);
  revalidatePath("/orders");
  revalidatePath("/");
  return ok({ id: order.id });
}

export async function createDraftThenRedirect(input: { patientId: string }) {
  const result = await createDraftOrderAction(input);
  if (result.success) redirect(`/orders/${result.data.id}`);
  return result;
}

// ──────────────────────────────────────────────────────────────────────────────
// Add line. Snapshots the catalog test's current values onto the line — that's
// what makes catalog price changes invisible to historical orders.
// ──────────────────────────────────────────────────────────────────────────────
export async function addLineAction(input: { orderId: string; labTestId: string }): Promise<ActionResult> {
  const parsed = addLineSchema.safeParse(input);
  if (!parsed.success) return fail(undefined, toFieldErrors(parsed.error.format()));

  const order = await getOrder(parsed.data.orderId);
  if (!order) return fail("Order not found.");

  if (!canAddLine(order.status as OrderStatus)) {
    return fail(`Cannot add lines to a ${order.status} order.`);
  }

  const test = await getLabTest(parsed.data.labTestId);
  if (!test) return fail("Lab test not found.");
  if (!test.active) return fail("That test is disabled.");

  const newLine = {
    priceCentsSnapshot: test.priceCents,
    turnaroundDaysSnapshot: test.turnaroundDays,
  };
  const summary = computeOrderSummary([...order.lines, newLine], order.createdAt);

  await addLineAndRecompute(
    order.id,
    {
      labTestId: test.id,
      testCodeSnapshot: test.code,
      testNameSnapshot: test.name,
      priceCentsSnapshot: test.priceCents,
      turnaroundDaysSnapshot: test.turnaroundDays,
    },
    summary,
  );

  revalidatePath(`/orders/${order.id}`);
  revalidatePath("/orders");
  return ok(undefined);
}

// ──────────────────────────────────────────────────────────────────────────────
// Remove line.
// ──────────────────────────────────────────────────────────────────────────────
export async function removeLineAction(input: { orderId: string; lineId: string }): Promise<ActionResult> {
  const parsed = removeLineSchema.safeParse(input);
  if (!parsed.success) return fail(undefined, toFieldErrors(parsed.error.format()));

  const order = await getOrder(parsed.data.orderId);
  if (!order) return fail("Order not found.");

  if (!canRemoveLine(order.status as OrderStatus)) {
    return fail(`Cannot remove lines from a ${order.status} order.`);
  }

  const remaining = order.lines.filter((l) => l.id !== parsed.data.lineId);
  if (remaining.length === order.lines.length) return fail("Line not found on this order.");

  const summary = computeOrderSummary(remaining, order.createdAt);
  await removeLineAndRecompute(order.id, parsed.data.lineId, summary);

  revalidatePath(`/orders/${order.id}`);
  revalidatePath("/orders");
  return ok(undefined);
}

// ──────────────────────────────────────────────────────────────────────────────
// Status transitions: submit / complete / cancel. The domain layer owns the rule.
// ──────────────────────────────────────────────────────────────────────────────
export async function transitionAction(input: { orderId: string; to: OrderStatus }): Promise<ActionResult> {
  const parsed = transitionSchema.safeParse(input);
  if (!parsed.success) return fail(undefined, toFieldErrors(parsed.error.format()));

  const order = await getOrder(parsed.data.orderId);
  if (!order) return fail("Order not found.");

  const check = canTransition(order.status as OrderStatus, parsed.data.to, {
    lineCount: order.lines.length,
  });
  if (!check.ok) return fail(check.reason);

  await setStatus(order.id, parsed.data.to);
  revalidatePath(`/orders/${order.id}`);
  revalidatePath("/orders");
  return ok(undefined);
}

// ──────────────────────────────────────────────────────────────────────────────
// Change patient (DRAFT-only). Useful for fixing a wrong selection at draft time.
// ──────────────────────────────────────────────────────────────────────────────
export async function changePatientAction(input: { orderId: string; patientId: string }): Promise<ActionResult> {
  const parsed = changePatientSchema.safeParse(input);
  if (!parsed.success) return fail(undefined, toFieldErrors(parsed.error.format()));

  const order = await getOrder(parsed.data.orderId);
  if (!order) return fail("Order not found.");

  if (!canChangePatient(order.status as OrderStatus)) {
    return fail(`Cannot change patient on a ${order.status} order.`);
  }

  await setPatient(order.id, parsed.data.patientId);
  revalidatePath(`/orders/${order.id}`);
  return ok(undefined);
}
