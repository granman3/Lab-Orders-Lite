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
  let total = 0;
  for (let i = 0; i < lines.length; i++) {
    const price = lines[i].priceCentsSnapshot;
    if (!Number.isFinite(price)) {
      throw new Error(
        `sumCents: line[${i}].priceCentsSnapshot must be a finite number; got ${price}.`,
      );
    }
    if (!Number.isInteger(price)) {
      throw new Error(
        `sumCents: line[${i}].priceCentsSnapshot must be an integer (cents, not dollars); got ${price}.`,
      );
    }
    if (price < 0) {
      throw new Error(
        `sumCents: line[${i}].priceCentsSnapshot must be non-negative; got ${price}.`,
      );
    }
    total += price;
  }
  return total;
}

// Ready date = orderDate + max(turnaround). Tests run in parallel at the lab, so the
// order is ready when the slowest line finishes. Returns null when no lines exist.
// Signature is kept narrow so a future business-day/holiday calculator can drop in
// here without touching callers.
//
// Date math is done in UTC. Prisma DateTime values arrive as UTC instants; using
// getDate()/setDate() (which operate in the runner's LOCAL time) drifts results by
// ±1 day across timezones — a silent bug that only shows up in CI or production.
export function estimateReadyDate(
  lines: OrderLineSnapshot[],
  orderDate: Date,
): Date | null {
  if (lines.length === 0) return null;

  if (!(orderDate instanceof Date) || Number.isNaN(orderDate.getTime())) {
    throw new Error("estimateReadyDate: orderDate must be a valid Date.");
  }

  let maxTurnaround = 0;
  for (let i = 0; i < lines.length; i++) {
    const t = lines[i].turnaroundDaysSnapshot;
    if (!Number.isFinite(t)) {
      throw new Error(
        `estimateReadyDate: line[${i}].turnaroundDaysSnapshot must be a finite number; got ${t}.`,
      );
    }
    if (!Number.isInteger(t)) {
      throw new Error(
        `estimateReadyDate: line[${i}].turnaroundDaysSnapshot must be an integer; got ${t}.`,
      );
    }
    if (t < 0) {
      throw new Error(
        `estimateReadyDate: line[${i}].turnaroundDaysSnapshot must be non-negative; got ${t}.`,
      );
    }
    if (t > maxTurnaround) maxTurnaround = t;
  }

  return new Date(
    Date.UTC(
      orderDate.getUTCFullYear(),
      orderDate.getUTCMonth(),
      orderDate.getUTCDate() + maxTurnaround,
      orderDate.getUTCHours(),
      orderDate.getUTCMinutes(),
      orderDate.getUTCSeconds(),
      orderDate.getUTCMilliseconds(),
    ),
  );
}
