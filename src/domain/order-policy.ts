import type { OrderStatus } from "./types";

// The single source of truth for "what can happen to an order in state X". Every
// Server Action consults these helpers before mutating. They are never inlined.

export function canEditOrder(status: OrderStatus): boolean {
  return status === "DRAFT";
}

export function canAddLine(status: OrderStatus): boolean {
  return status === "DRAFT";
}

export function canRemoveLine(status: OrderStatus): boolean {
  return status === "DRAFT";
}

export function canChangePatient(status: OrderStatus): boolean {
  return status === "DRAFT";
}

export type TransitionResult = { ok: true } | { ok: false; reason: string };

interface TransitionContext {
  lineCount: number;
}

// Lifecycle:
//   DRAFT ──submit──▶ SUBMITTED ──complete──▶ COMPLETED
//     │                  │
//     └──cancel──┐       └──cancel──┐
//                ▼                  ▼
//             CANCELLED          CANCELLED
//
// COMPLETED and CANCELLED are terminal. Submitting requires ≥1 line — without that
// guard a user could ship an empty order to the lab.
export function canTransition(
  from: OrderStatus,
  to: OrderStatus,
  ctx: TransitionContext,
): TransitionResult {
  if (from === to) {
    return { ok: false, reason: `Order is already ${from}.` };
  }

  if (from === "COMPLETED" || from === "CANCELLED") {
    return { ok: false, reason: `Cannot transition from terminal status ${from}.` };
  }

  if (from === "DRAFT") {
    if (to === "SUBMITTED") {
      if (ctx.lineCount < 1) {
        return { ok: false, reason: "Cannot submit an order with no lines." };
      }
      return { ok: true };
    }
    if (to === "CANCELLED") return { ok: true };
    return { ok: false, reason: `Invalid transition DRAFT → ${to}.` };
  }

  if (from === "SUBMITTED") {
    if (to === "COMPLETED" || to === "CANCELLED") return { ok: true };
    return { ok: false, reason: `Invalid transition SUBMITTED → ${to}.` };
  }

  return { ok: false, reason: `Unhandled status ${from}.` };
}
