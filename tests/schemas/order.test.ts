import { describe, it, expect } from "vitest";
import {
  addLineSchema,
  changePatientSchema,
  createOrderSchema,
  orderStatusSchema,
  removeLineSchema,
  transitionSchema,
} from "../../src/schemas/order";

// Pure schema tests for the order mutation contracts. Every action's first line
// is a `safeParse` against one of these; the contract has to be airtight.
describe("orderStatusSchema", () => {
  it("accepts each declared status", () => {
    for (const s of ["DRAFT", "SUBMITTED", "COMPLETED", "CANCELLED"] as const) {
      expect(orderStatusSchema.safeParse(s).success).toBe(true);
    }
  });

  it("rejects an unknown status", () => {
    expect(orderStatusSchema.safeParse("PENDING").success).toBe(false);
  });

  it("rejects an empty string", () => {
    expect(orderStatusSchema.safeParse("").success).toBe(false);
  });

  it("rejects non-string input", () => {
    expect(orderStatusSchema.safeParse(42).success).toBe(false);
    expect(orderStatusSchema.safeParse(null).success).toBe(false);
  });
});

describe("createOrderSchema", () => {
  it("accepts a non-empty patientId", () => {
    const result = createOrderSchema.safeParse({ patientId: "clxyz1234" });
    expect(result.success).toBe(true);
  });

  it("rejects an empty patientId", () => {
    const result = createOrderSchema.safeParse({ patientId: "" });
    expect(result.success).toBe(false);
    if (!result.success) {
      const formatted = result.error.format();
      expect(formatted.patientId?._errors).toBeDefined();
    }
  });

  it("rejects a missing patientId", () => {
    const result = createOrderSchema.safeParse({});
    expect(result.success).toBe(false);
  });
});

describe("addLineSchema", () => {
  it("accepts valid orderId and labTestId", () => {
    const result = addLineSchema.safeParse({
      orderId: "clorder1234",
      labTestId: "cltest1234",
    });
    expect(result.success).toBe(true);
  });

  it("rejects missing orderId", () => {
    const result = addLineSchema.safeParse({ labTestId: "cltest1234" });
    expect(result.success).toBe(false);
  });

  it("rejects empty labTestId", () => {
    const result = addLineSchema.safeParse({
      orderId: "clorder1234",
      labTestId: "",
    });
    expect(result.success).toBe(false);
    if (!result.success) {
      const formatted = result.error.format();
      expect(formatted.labTestId?._errors).toBeDefined();
    }
  });

  it("rejects empty orderId", () => {
    const result = addLineSchema.safeParse({
      orderId: "",
      labTestId: "cltest1234",
    });
    expect(result.success).toBe(false);
  });
});

describe("removeLineSchema", () => {
  it("accepts valid orderId and lineId", () => {
    const result = removeLineSchema.safeParse({
      orderId: "clorder1234",
      lineId: "clline1234",
    });
    expect(result.success).toBe(true);
  });

  it("rejects missing lineId", () => {
    const result = removeLineSchema.safeParse({ orderId: "clorder1234" });
    expect(result.success).toBe(false);
  });

  it("rejects empty orderId", () => {
    const result = removeLineSchema.safeParse({
      orderId: "",
      lineId: "clline1234",
    });
    expect(result.success).toBe(false);
  });
});

describe("transitionSchema", () => {
  it("accepts a valid {orderId, to} for each status", () => {
    for (const to of ["DRAFT", "SUBMITTED", "COMPLETED", "CANCELLED"] as const) {
      const result = transitionSchema.safeParse({ orderId: "clorder1234", to });
      expect(result.success).toBe(true);
    }
  });

  it("rejects a status outside the enum", () => {
    const result = transitionSchema.safeParse({
      orderId: "clorder1234",
      to: "ARCHIVED",
    });
    expect(result.success).toBe(false);
    if (!result.success) {
      const formatted = result.error.format();
      // The enum field error lands on `to`.
      expect(formatted.to?._errors).toBeDefined();
    }
  });

  it("rejects missing orderId", () => {
    const result = transitionSchema.safeParse({ to: "SUBMITTED" });
    expect(result.success).toBe(false);
  });

  it("rejects lowercase status (enum is case-sensitive)", () => {
    const result = transitionSchema.safeParse({
      orderId: "clorder1234",
      to: "draft",
    });
    expect(result.success).toBe(false);
  });
});

describe("changePatientSchema", () => {
  it("accepts a valid {orderId, patientId}", () => {
    const result = changePatientSchema.safeParse({
      orderId: "clorder1234",
      patientId: "clpat1234",
    });
    expect(result.success).toBe(true);
  });

  it("rejects empty patientId", () => {
    const result = changePatientSchema.safeParse({
      orderId: "clorder1234",
      patientId: "",
    });
    expect(result.success).toBe(false);
    if (!result.success) {
      const formatted = result.error.format();
      expect(formatted.patientId?._errors).toBeDefined();
    }
  });

  it("rejects empty orderId", () => {
    const result = changePatientSchema.safeParse({
      orderId: "",
      patientId: "clpat1234",
    });
    expect(result.success).toBe(false);
  });
});
