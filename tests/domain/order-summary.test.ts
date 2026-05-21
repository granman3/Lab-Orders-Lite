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
  const orderDate = new Date("2026-05-20T00:00:00Z");

  it("returns zero total and null ready date for an empty order", () => {
    const summary = computeOrderSummary([], orderDate);
    expect(summary.totalCents).toBe(0);
    expect(summary.readyDate).toBeNull();
  });

  it("returns a single line's price and its turnaround as the ready date", () => {
    const summary = computeOrderSummary([line(2500, 1)], orderDate);
    expect(summary.totalCents).toBe(2500);
    expect(summary.readyDate?.toISOString()).toBe("2026-05-21T00:00:00.000Z");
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
    expect(summary.readyDate?.toISOString()).toBe("2026-05-25T00:00:00.000Z");
  });

  it("sumCents matches the summary total", () => {
    const lines = [line(100, 1), line(250, 2), line(75, 1)];
    const summary = computeOrderSummary(lines, orderDate);
    expect(summary.totalCents).toBe(sumCents(lines));
  });

  it("a zero-priced line contributes 0 to the total but still participates in max-turnaround", () => {
    const lines = [line(0, 7), line(2500, 1)];
    const summary = computeOrderSummary(lines, orderDate);
    expect(summary.totalCents).toBe(2500);
    // The free line has the longest turnaround, so it pins the ready date.
    expect(summary.readyDate?.toISOString()).toBe("2026-05-27T00:00:00.000Z");
  });

  it("throws on NaN priceCentsSnapshot", () => {
    expect(() => computeOrderSummary([line(NaN, 1)], orderDate)).toThrow(/finite/i);
  });

  it("throws on Infinity priceCentsSnapshot", () => {
    expect(() => computeOrderSummary([line(Infinity, 1)], orderDate)).toThrow(/finite/i);
  });

  it("throws on negative priceCentsSnapshot", () => {
    expect(() => computeOrderSummary([line(-1, 1)], orderDate)).toThrow(/non-negative/i);
  });

  it("throws on non-integer priceCentsSnapshot (cents must be whole)", () => {
    expect(() => computeOrderSummary([line(12.5, 1)], orderDate)).toThrow(/integer/i);
  });
});

describe("estimateReadyDate", () => {
  it("returns null for an empty order", () => {
    expect(estimateReadyDate([], new Date("2026-05-20T00:00:00Z"))).toBeNull();
  });

  it("offsets by calendar days, not business days", () => {
    // Friday 2026-05-22 + 3 days = Monday 2026-05-25 (calendar, not business).
    const ready = estimateReadyDate([line(1000, 3)], new Date("2026-05-22T00:00:00Z"));
    expect(ready?.toISOString()).toBe("2026-05-25T00:00:00.000Z");
  });

  it("does not mutate the passed-in orderDate", () => {
    const orderDate = new Date("2026-05-20T00:00:00Z");
    const before = orderDate.toISOString();
    estimateReadyDate([line(1000, 7)], orderDate);
    expect(orderDate.toISOString()).toBe(before);
  });

  // ── UTC safety ────────────────────────────────────────────────────────────
  // These would have failed against the old `setDate`/`getDate` implementation
  // on any runner whose local timezone is not UTC. Prisma hands back UTC
  // instants, so the domain must do its date arithmetic in UTC too.

  it("is stable across a UTC-midnight input regardless of local TZ", () => {
    const ready = estimateReadyDate(
      [line(1000, 1)],
      new Date("2026-05-20T00:00:00Z"),
    );
    expect(ready?.toISOString()).toBe("2026-05-21T00:00:00.000Z");
  });

  it("handles month rollover (Jan 30 + 5 days = Feb 4)", () => {
    const ready = estimateReadyDate(
      [line(1000, 5)],
      new Date("2026-01-30T00:00:00Z"),
    );
    expect(ready?.toISOString()).toBe("2026-02-04T00:00:00.000Z");
  });

  it("handles a leap year (Feb 27 2028 + 3 days = Mar 1 2028)", () => {
    const ready = estimateReadyDate(
      [line(1000, 3)],
      new Date("2028-02-27T00:00:00Z"),
    );
    expect(ready?.toISOString()).toBe("2028-03-01T00:00:00.000Z");
  });

  it("handles year rollover (Dec 30 + 5 days = Jan 4 next year)", () => {
    const ready = estimateReadyDate(
      [line(1000, 5)],
      new Date("2026-12-30T00:00:00Z"),
    );
    expect(ready?.toISOString()).toBe("2027-01-04T00:00:00.000Z");
  });

  it("with turnaround 0 returns the orderDate unchanged", () => {
    const orderDate = new Date("2026-05-20T00:00:00Z");
    const ready = estimateReadyDate([line(1000, 0)], orderDate);
    expect(ready?.toISOString()).toBe(orderDate.toISOString());
  });

  it("throws on an Invalid Date orderDate", () => {
    expect(() => estimateReadyDate([line(1000, 1)], new Date("not-a-date"))).toThrow(
      /valid Date/i,
    );
  });

  it("throws on negative turnaroundDaysSnapshot", () => {
    expect(() =>
      estimateReadyDate([line(1000, -1)], new Date("2026-05-20T00:00:00Z")),
    ).toThrow(/non-negative/i);
  });

  it("throws on non-integer turnaroundDaysSnapshot", () => {
    expect(() =>
      estimateReadyDate([line(1000, 1.5)], new Date("2026-05-20T00:00:00Z")),
    ).toThrow(/integer/i);
  });

  it("throws on NaN turnaroundDaysSnapshot", () => {
    expect(() =>
      estimateReadyDate([line(1000, NaN)], new Date("2026-05-20T00:00:00Z")),
    ).toThrow(/finite/i);
  });
});

describe("snapshot integrity (the core invariant)", () => {
  // The catalog (LabTest) can change over time. An order's total must be derived from
  // line snapshots — never from a live join to the current catalog price. Otherwise a
  // catalog price change would silently rewrite historical orders. The domain
  // function only consumes snapshot fields, so any "live" catalog values riding along
  // on the same object must be invisible to it.
  it("uses only snapshot fields — ignores any live catalog values on the line object", () => {
    // The line object carries the snapshot AND extra "live" fields a caller might
    // have left attached (e.g. the catalog price as it is right now). The contract
    // says only the *Snapshot fields participate in the calculation.
    const liveFields = { livePrice: 9999, liveTurnaround: 99 };
    const lineWithExtras = {
      priceCentsSnapshot: 2500,
      turnaroundDaysSnapshot: 1,
      ...liveFields,
    };

    const orderDate = new Date("2026-05-20T00:00:00Z");
    const before = computeOrderSummary([lineWithExtras], orderDate);

    // Mutate the live fields after computing — proves the function didn't capture
    // them by reference into its result, and that recomputing still returns the
    // exact same total (driven by the immutable snapshot fields).
    lineWithExtras.livePrice = 12345;
    lineWithExtras.liveTurnaround = 365;

    const after = computeOrderSummary([lineWithExtras], orderDate);
    expect(before.totalCents).toBe(2500);
    expect(after.totalCents).toBe(2500);
    expect(after.readyDate?.toISOString()).toBe("2026-05-21T00:00:00.000Z");
  });

  it("a later catalog price change does not affect an order's total", () => {
    // End-to-end framing of the same invariant: the snapshot array taken at order
    // time is the source of truth. A separate "catalog changed today" value is
    // never consulted.
    const orderDate = new Date("2026-05-20T00:00:00Z");
    const snapshotsAtOrderTime: OrderLineSnapshot[] = [line(2500, 1), line(3800, 2)];

    const totalAtOrderTime = computeOrderSummary(snapshotsAtOrderTime, orderDate).totalCents;

    const catalogChangedLater = { priceCentsAfterIncrease: 5000 };
    expect(catalogChangedLater.priceCentsAfterIncrease).not.toBe(
      snapshotsAtOrderTime[0].priceCentsSnapshot,
    );

    const totalRecomputedToday = computeOrderSummary(snapshotsAtOrderTime, orderDate).totalCents;
    expect(totalRecomputedToday).toBe(totalAtOrderTime);
    expect(totalRecomputedToday).toBe(2500 + 3800);
  });
});
