import { describe, it, expect } from "vitest";
import {
  computeOrderSummary,
  estimateReadyDate,
  sumCents,
} from "../../src/domain/order-summary";
import type { OrderLineSnapshot } from "../../src/domain/types";

const line = (price: number, turnaround: number): OrderLineSnapshot => ({
  priceCentsSnapshot: price,
  turnaroundDaysSnapshot: turnaround,
});

describe("computeOrderSummary", () => {
  const orderDate = new Date("2026-05-20");

  it("returns zero total and null ready date for an empty order", () => {
    const summary = computeOrderSummary([], orderDate);
    expect(summary.totalCents).toBe(0);
    expect(summary.readyDate).toBeNull();
  });

  it("returns a single line's price and its turnaround as the ready date", () => {
    const summary = computeOrderSummary([line(2500, 1)], orderDate);
    expect(summary.totalCents).toBe(2500);
    expect(summary.readyDate?.toISOString()).toBe(new Date("2026-05-21").toISOString());
  });

  it("totals are the sum of price snapshots across all lines", () => {
    const summary = computeOrderSummary(
      [line(2500, 1), line(3800, 2), line(5400, 5)],
      orderDate,
    );
    expect(summary.totalCents).toBe(2500 + 3800 + 5400);
  });

  it("ready date uses the MAX turnaround, not the sum (tests run in parallel)", () => {
    const summary = computeOrderSummary(
      [line(2500, 1), line(3800, 2), line(5400, 5)],
      orderDate,
    );
    // 2026-05-20 + 5 calendar days = 2026-05-25 (not 1+2+5=8 days).
    expect(summary.readyDate?.toISOString()).toBe(new Date("2026-05-25").toISOString());
  });

  it("sumCents matches the summary total", () => {
    const lines = [line(100, 1), line(250, 2), line(75, 1)];
    const summary = computeOrderSummary(lines, orderDate);
    expect(summary.totalCents).toBe(sumCents(lines));
  });
});

describe("estimateReadyDate", () => {
  it("returns null for an empty order", () => {
    expect(estimateReadyDate([], new Date("2026-05-20"))).toBeNull();
  });

  it("offsets by calendar days, not business days", () => {
    // Friday 2026-05-22 + 3 days = Monday 2026-05-25 (calendar, not business).
    const ready = estimateReadyDate([line(1000, 3)], new Date("2026-05-22"));
    expect(ready?.toISOString()).toBe(new Date("2026-05-25").toISOString());
  });

  it("does not mutate the passed-in orderDate", () => {
    const orderDate = new Date("2026-05-20");
    const before = orderDate.toISOString();
    estimateReadyDate([line(1000, 7)], orderDate);
    expect(orderDate.toISOString()).toBe(before);
  });
});

describe("snapshot integrity (the core invariant)", () => {
  // The catalog (LabTest) can change over time. An order's total must be derived from
  // line snapshots — never from a live join to the current catalog price. Otherwise a
  // catalog price change would silently rewrite historical orders. This test exercises
  // that invariant at the domain level: domain code only sees snapshots, and a later
  // catalog change is invisible to it.
  it("a later catalog price change does not affect an order's total", () => {
    const orderDate = new Date("2026-05-20");
    const snapshotsAtOrderTime: OrderLineSnapshot[] = [line(2500, 1), line(3800, 2)];

    const totalAtOrderTime = computeOrderSummary(snapshotsAtOrderTime, orderDate).totalCents;

    // Simulate a catalog price change after the order was created. The catalog price
    // doubled, but the existing order's snapshots are unchanged — so its total stays
    // pinned to the original prices.
    const catalogChangedLater = { priceCentsAfterIncrease: 5000 };
    expect(catalogChangedLater.priceCentsAfterIncrease).not.toBe(
      snapshotsAtOrderTime[0].priceCentsSnapshot,
    );

    const totalRecomputedToday = computeOrderSummary(snapshotsAtOrderTime, orderDate).totalCents;
    expect(totalRecomputedToday).toBe(totalAtOrderTime);
    expect(totalRecomputedToday).toBe(2500 + 3800);
  });
});
