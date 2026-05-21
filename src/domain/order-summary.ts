import type { OrderLineSnapshot, OrderSummary } from "./types";

// All monetary math runs on integer cents — never floats. Callers persist what we
// return, so Server Actions never reinvent the calculation.

export function computeOrderSummary(
  lines: OrderLineSnapshot[],
  orderDate: Date,
): OrderSummary {
  return {
    totalCents: sumCents(lines),
    readyDate: estimateReadyDate(lines, orderDate),
  };
}

export function sumCents(lines: OrderLineSnapshot[]): number {
  return lines.reduce((acc, l) => acc + l.priceCentsSnapshot, 0);
}

// Ready date = orderDate + max(turnaround). Tests run in parallel at the lab, so the
// order is ready when the slowest line finishes. Returns null when no lines exist.
// Signature is kept narrow so a future business-day/holiday calculator can drop in
// here without touching callers.
export function estimateReadyDate(
  lines: OrderLineSnapshot[],
  orderDate: Date,
): Date | null {
  if (lines.length === 0) return null;
  const maxTurnaround = lines.reduce(
    (acc, l) => Math.max(acc, l.turnaroundDaysSnapshot),
    0,
  );
  const ready = new Date(orderDate);
  ready.setDate(ready.getDate() + maxTurnaround);
  return ready;
}
