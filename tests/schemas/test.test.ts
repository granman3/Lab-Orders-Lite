import { describe, it, expect } from "vitest";
import {
  dollarsToCents,
  labTestSchema,
  toggleLabTestActiveSchema,
} from "../../src/schemas/test";

// Pure schema tests for the LabTest catalog input contract. No DB.
describe("labTestSchema", () => {
  const valid = {
    code: "CBC",
    name: "Complete Blood Count",
    priceDollars: "25.00",
    turnaroundDays: 2,
  };

  it("accepts a valid input", () => {
    const result = labTestSchema.safeParse(valid);
    expect(result.success).toBe(true);
  });

  it("preserves code case (schema requires uppercase; action layer enforces .toUpperCase())", () => {
    // The schema's regex `/^[A-Z0-9_-]+$/` already requires uppercase, so the
    // schema itself does not transform case — it just validates it. The action
    // layer additionally calls .toUpperCase() before storing.
    const result = labTestSchema.safeParse({ ...valid, code: "CBC" });
    expect(result.success).toBe(true);
    if (result.success) expect(result.data.code).toBe("CBC");
  });

  it("rejects lowercase code (schema regex requires [A-Z0-9_-])", () => {
    const result = labTestSchema.safeParse({ ...valid, code: "cbc" });
    expect(result.success).toBe(false);
    if (!result.success) {
      const formatted = result.error.format();
      expect(formatted.code?._errors).toBeDefined();
    }
  });

  it("rejects blank code", () => {
    const result = labTestSchema.safeParse({ ...valid, code: "" });
    expect(result.success).toBe(false);
    if (!result.success) {
      const formatted = result.error.format();
      expect(formatted.code?._errors).toBeDefined();
    }
  });

  it("rejects whitespace-only code (post-trim it's empty)", () => {
    const result = labTestSchema.safeParse({ ...valid, code: "   " });
    expect(result.success).toBe(false);
  });

  it("rejects code longer than 16 chars", () => {
    const result = labTestSchema.safeParse({ ...valid, code: "A".repeat(17) });
    expect(result.success).toBe(false);
  });

  it("accepts priceDollars at zero", () => {
    const result = labTestSchema.safeParse({ ...valid, priceDollars: "0" });
    expect(result.success).toBe(true);
  });

  it("rejects negative priceDollars (regex bans the `-` sign)", () => {
    const result = labTestSchema.safeParse({ ...valid, priceDollars: "-1.00" });
    expect(result.success).toBe(false);
    if (!result.success) {
      const formatted = result.error.format();
      expect(formatted.priceDollars?._errors).toBeDefined();
    }
  });

  it("rejects non-numeric priceDollars", () => {
    const result = labTestSchema.safeParse({ ...valid, priceDollars: "abc" });
    expect(result.success).toBe(false);
  });

  it("rejects priceDollars with > 2 decimals", () => {
    // The form contract is dollar-and-cents; anything finer should be a UX hint
    // to fix the input before submission, not a silent rounding by the server.
    const result = labTestSchema.safeParse({ ...valid, priceDollars: "10.123" });
    expect(result.success).toBe(false);
  });

  it("rejects empty priceDollars", () => {
    const result = labTestSchema.safeParse({ ...valid, priceDollars: "" });
    expect(result.success).toBe(false);
  });

  it("rejects negative turnaroundDays", () => {
    const result = labTestSchema.safeParse({ ...valid, turnaroundDays: -1 });
    expect(result.success).toBe(false);
    if (!result.success) {
      const formatted = result.error.format();
      expect(formatted.turnaroundDays?._errors).toBeDefined();
    }
  });

  it("rejects non-integer turnaroundDays", () => {
    const result = labTestSchema.safeParse({ ...valid, turnaroundDays: 1.5 });
    expect(result.success).toBe(false);
  });

  it("rejects turnaroundDays > 365", () => {
    const result = labTestSchema.safeParse({ ...valid, turnaroundDays: 366 });
    expect(result.success).toBe(false);
  });

  it("coerces turnaroundDays from a numeric string (FormData carries strings)", () => {
    const result = labTestSchema.safeParse({ ...valid, turnaroundDays: "3" });
    expect(result.success).toBe(true);
    if (result.success) expect(result.data.turnaroundDays).toBe(3);
  });

  it("defaults active to true when omitted", () => {
    const result = labTestSchema.safeParse(valid);
    expect(result.success).toBe(true);
    if (result.success) expect(result.data.active).toBe(true);
  });
});

// The cents helper is the only place dollar strings → integer cents. Worth a
// direct round-trip check so the boundary doesn't quietly drift.
describe("dollarsToCents", () => {
  it("converts whole dollars", () => {
    expect(dollarsToCents("25")).toBe(2500);
  });

  it("converts dollars with two decimal places", () => {
    expect(dollarsToCents("25.00")).toBe(2500);
    expect(dollarsToCents("25.99")).toBe(2599);
  });

  it("converts dollars with one decimal place by left-padding", () => {
    // "10.5" means $10.50 (50 cents), not 5 cents. The (frac + "00").slice(0,2)
    // dance handles this without floating-point pain.
    expect(dollarsToCents("10.5")).toBe(1050);
  });

  it("handles zero", () => {
    expect(dollarsToCents("0")).toBe(0);
    expect(dollarsToCents("0.00")).toBe(0);
  });
});

describe("toggleLabTestActiveSchema", () => {
  it("accepts a valid {id, active} input", () => {
    const result = toggleLabTestActiveSchema.safeParse({
      id: "clxyz1234",
      active: true,
    });
    expect(result.success).toBe(true);
  });

  it("rejects missing id", () => {
    const result = toggleLabTestActiveSchema.safeParse({ id: "", active: false });
    expect(result.success).toBe(false);
  });

  it("rejects non-boolean active", () => {
    // The schema does NOT coerce — active must already be a real boolean by the
    // time it reaches the action. Anything else is a programming error upstream.
    const result = toggleLabTestActiveSchema.safeParse({
      id: "clxyz1234",
      active: "yes",
    });
    expect(result.success).toBe(false);
  });
});
