import { describe, it, expect } from "vitest";
import {
  canAddLine,
  canChangePatient,
  canEditOrder,
  canRemoveLine,
  canTransition,
} from "../../src/domain/order-policy";
import {
  ORDER_STATUSES,
  assertOrderStatus,
  type OrderStatus,
} from "../../src/domain/types";

describe("editability gates", () => {
  it("only DRAFT is editable", () => {
    for (const status of ORDER_STATUSES) {
      const expected = status === "DRAFT";
      expect(canEditOrder(status)).toBe(expected);
      expect(canAddLine(status)).toBe(expected);
      expect(canRemoveLine(status)).toBe(expected);
      expect(canChangePatient(status)).toBe(expected);
    }
  });
});

describe("canTransition", () => {
  const withLines = { lineCount: 2 };
  const noLines = { lineCount: 0 };

  it("DRAFT → SUBMITTED requires at least one line", () => {
    expect(canTransition("DRAFT", "SUBMITTED", withLines)).toEqual({ ok: true });
    const empty = canTransition("DRAFT", "SUBMITTED", noLines);
    expect(empty.ok).toBe(false);
    if (!empty.ok) expect(empty.reason).toMatch(/no lines/i);
  });

  it("DRAFT → SUBMITTED with exactly 1 line is allowed (boundary)", () => {
    expect(canTransition("DRAFT", "SUBMITTED", { lineCount: 1 })).toEqual({ ok: true });
  });

  it("DRAFT → CANCELLED is allowed regardless of line count", () => {
    expect(canTransition("DRAFT", "CANCELLED", withLines)).toEqual({ ok: true });
    expect(canTransition("DRAFT", "CANCELLED", noLines)).toEqual({ ok: true });
  });

  it("SUBMITTED → COMPLETED and SUBMITTED → CANCELLED are allowed", () => {
    expect(canTransition("SUBMITTED", "COMPLETED", withLines)).toEqual({ ok: true });
    expect(canTransition("SUBMITTED", "CANCELLED", withLines)).toEqual({ ok: true });
  });

  it("a no-op transition to the same status mentions 'already <status>'", () => {
    for (const s of ORDER_STATUSES) {
      const r = canTransition(s, s, withLines);
      expect(r.ok).toBe(false);
      if (!r.ok) expect(r.reason).toMatch(new RegExp(`already ${s}`, "i"));
    }
  });

  it("rejects every transition out of terminal states", () => {
    const terminals: OrderStatus[] = ["COMPLETED", "CANCELLED"];
    for (const from of terminals) {
      for (const to of ORDER_STATUSES) {
        if (from === to) continue;
        const result = canTransition(from, to, withLines);
        expect(result.ok).toBe(false);
        if (!result.ok) expect(result.reason).toMatch(/terminal/i);
      }
    }
  });

  // ── Exhaustive 4×4 matrix ──────────────────────────────────────────────────
  // The expected truth table is the lifecycle in §4.4 of the spec. Anything not
  // explicitly listed as `expectedOk: true` must be a rejection, with no holes.
  // Each row carries a non-zero lineCount so the SUBMITTED-with-0-lines guard is
  // tested separately below — these cases probe the *shape* of the matrix.
  const matrix: ReadonlyArray<{
    from: OrderStatus;
    to: OrderStatus;
    expectedOk: boolean;
  }> = [
    // DRAFT
    { from: "DRAFT",     to: "DRAFT",     expectedOk: false },
    { from: "DRAFT",     to: "SUBMITTED", expectedOk: true  },
    { from: "DRAFT",     to: "COMPLETED", expectedOk: false },
    { from: "DRAFT",     to: "CANCELLED", expectedOk: true  },
    // SUBMITTED
    { from: "SUBMITTED", to: "DRAFT",     expectedOk: false },
    { from: "SUBMITTED", to: "SUBMITTED", expectedOk: false },
    { from: "SUBMITTED", to: "COMPLETED", expectedOk: true  },
    { from: "SUBMITTED", to: "CANCELLED", expectedOk: true  },
    // COMPLETED (terminal)
    { from: "COMPLETED", to: "DRAFT",     expectedOk: false },
    { from: "COMPLETED", to: "SUBMITTED", expectedOk: false },
    { from: "COMPLETED", to: "COMPLETED", expectedOk: false },
    { from: "COMPLETED", to: "CANCELLED", expectedOk: false },
    // CANCELLED (terminal)
    { from: "CANCELLED", to: "DRAFT",     expectedOk: false },
    { from: "CANCELLED", to: "SUBMITTED", expectedOk: false },
    { from: "CANCELLED", to: "COMPLETED", expectedOk: false },
    { from: "CANCELLED", to: "CANCELLED", expectedOk: false },
  ];

  it.each(matrix)(
    "exhaustive matrix: $from → $to is expectedOk=$expectedOk (with lines present)",
    ({ from, to, expectedOk }) => {
      const result = canTransition(from, to, withLines);
      expect(result.ok).toBe(expectedOk);
      if (!result.ok) {
        // Every rejection must carry a non-empty, human-readable reason.
        expect(typeof result.reason).toBe("string");
        expect(result.reason.length).toBeGreaterThan(0);
      }
    },
  );

  it("DRAFT → SUBMITTED guard fires specifically on 0-line orders (1 of 2)", () => {
    const result = canTransition("DRAFT", "SUBMITTED", { lineCount: 0 });
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.reason).toMatch(/no lines/i);
  });

  it("DRAFT → SUBMITTED with one line passes the line-count guard (2 of 2)", () => {
    expect(canTransition("DRAFT", "SUBMITTED", { lineCount: 1 })).toEqual({ ok: true });
  });

  it("rejects invalid forward jumps (e.g. DRAFT → COMPLETED, SUBMITTED → DRAFT)", () => {
    expect(canTransition("DRAFT", "COMPLETED", withLines).ok).toBe(false);
    expect(canTransition("SUBMITTED", "DRAFT", withLines).ok).toBe(false);
  });

  // The matrix above already proves there are 16 explicit entries, but pair this
  // with the count check so a future contributor who adds a status to the enum
  // is forced to think about the new combinations.
  it("matrix covers every (from, to) pair in ORDER_STATUSES", () => {
    expect(matrix.length).toBe(ORDER_STATUSES.length * ORDER_STATUSES.length);
    const seen = new Set(matrix.map((r) => `${r.from}->${r.to}`));
    for (const from of ORDER_STATUSES) {
      for (const to of ORDER_STATUSES) {
        expect(seen.has(`${from}->${to}`)).toBe(true);
      }
    }
  });
});

describe("assertOrderStatus", () => {
  it("accepts every value in ORDER_STATUSES without throwing", () => {
    for (const s of ORDER_STATUSES) {
      expect(() => assertOrderStatus(s)).not.toThrow();
    }
  });

  it("narrows an unknown string to OrderStatus at the type level", () => {
    const fromDb: unknown = "DRAFT";
    assertOrderStatus(fromDb);
    // After the assertion, fromDb is OrderStatus; this assignment compiles.
    const narrowed: OrderStatus = fromDb;
    expect(narrowed).toBe("DRAFT");
  });

  it("throws on an unknown string", () => {
    expect(() => assertOrderStatus("PENDING")).toThrow(/assertOrderStatus/);
    expect(() => assertOrderStatus("draft")).toThrow(/assertOrderStatus/);
  });

  it("throws on an empty string", () => {
    expect(() => assertOrderStatus("")).toThrow(/assertOrderStatus/);
  });

  it("throws on non-string inputs", () => {
    expect(() => assertOrderStatus(undefined)).toThrow(/assertOrderStatus/);
    expect(() => assertOrderStatus(null)).toThrow(/assertOrderStatus/);
    expect(() => assertOrderStatus(0)).toThrow(/assertOrderStatus/);
    expect(() => assertOrderStatus({})).toThrow(/assertOrderStatus/);
  });
});
