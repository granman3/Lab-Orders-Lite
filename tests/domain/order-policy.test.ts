import { describe, it, expect } from "vitest";
import {
  canAddLine,
  canChangePatient,
  canEditOrder,
  canRemoveLine,
  canTransition,
} from "../../src/domain/order-policy";
import { ORDER_STATUSES, type OrderStatus } from "../../src/domain/types";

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

  it("DRAFT → CANCELLED is allowed regardless of line count", () => {
    expect(canTransition("DRAFT", "CANCELLED", withLines)).toEqual({ ok: true });
    expect(canTransition("DRAFT", "CANCELLED", noLines)).toEqual({ ok: true });
  });

  it("SUBMITTED → COMPLETED and SUBMITTED → CANCELLED are allowed", () => {
    expect(canTransition("SUBMITTED", "COMPLETED", withLines)).toEqual({ ok: true });
    expect(canTransition("SUBMITTED", "CANCELLED", withLines)).toEqual({ ok: true });
  });

  it("rejects every transition out of terminal states", () => {
    const terminals: OrderStatus[] = ["COMPLETED", "CANCELLED"];
    for (const from of terminals) {
      for (const to of ORDER_STATUSES) {
        if (from === to) continue;
        const result = canTransition(from, to, withLines);
        expect(result.ok).toBe(false);
      }
    }
  });

  it("rejects invalid forward jumps (e.g. DRAFT → COMPLETED, SUBMITTED → DRAFT)", () => {
    expect(canTransition("DRAFT", "COMPLETED", withLines).ok).toBe(false);
    expect(canTransition("SUBMITTED", "DRAFT", withLines).ok).toBe(false);
  });

  it("rejects a no-op transition to the same status", () => {
    for (const s of ORDER_STATUSES) {
      const r = canTransition(s, s, withLines);
      expect(r.ok).toBe(false);
    }
  });
});
