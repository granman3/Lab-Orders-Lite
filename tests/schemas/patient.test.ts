import { describe, it, expect } from "vitest";
import { patientSchema } from "../../src/schemas/patient";

// Pure schema tests — no DB. Covers the shared validation contract that the
// React Hook Form resolver (client) and the Server Action (server) both lean on.
describe("patientSchema", () => {
  const valid = {
    firstName: "Jane",
    lastName: "Doe",
    dateOfBirth: "1990-04-12",
  };

  it("accepts the minimum valid input (firstName, lastName, dateOfBirth)", () => {
    const result = patientSchema.safeParse(valid);
    expect(result.success).toBe(true);
  });

  it("accepts optional email and phone", () => {
    const result = patientSchema.safeParse({
      ...valid,
      email: "jane@example.com",
      phone: "555-1234",
    });
    expect(result.success).toBe(true);
  });

  it("accepts empty-string email/phone (optional fields left blank in the form)", () => {
    // <input type="email"> submits "" when left blank; the schema's `.or(z.literal(""))`
    // explicitly permits that, so the form doesn't have to special-case missing optionals.
    const result = patientSchema.safeParse({ ...valid, email: "", phone: "" });
    expect(result.success).toBe(true);
  });

  it("trims whitespace from firstName and lastName", () => {
    const result = patientSchema.safeParse({
      ...valid,
      firstName: "  Jane  ",
      lastName: "  Doe  ",
    });
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.firstName).toBe("Jane");
      expect(result.data.lastName).toBe("Doe");
    }
  });

  it("rejects empty firstName", () => {
    const result = patientSchema.safeParse({ ...valid, firstName: "" });
    expect(result.success).toBe(false);
    if (!result.success) {
      const formatted = result.error.format();
      expect(formatted.firstName?._errors).toBeDefined();
    }
  });

  it("rejects whitespace-only firstName (post-trim it's empty)", () => {
    const result = patientSchema.safeParse({ ...valid, firstName: "   " });
    expect(result.success).toBe(false);
  });

  it("rejects empty lastName", () => {
    const result = patientSchema.safeParse({ ...valid, lastName: "" });
    expect(result.success).toBe(false);
    if (!result.success) {
      const formatted = result.error.format();
      expect(formatted.lastName?._errors).toBeDefined();
    }
  });

  it("rejects invalid email format", () => {
    const result = patientSchema.safeParse({ ...valid, email: "not-an-email" });
    expect(result.success).toBe(false);
    if (!result.success) {
      const formatted = result.error.format();
      expect(formatted.email?._errors).toBeDefined();
    }
  });

  it("rejects DOB in the wrong format (e.g. MM/DD/YYYY)", () => {
    const result = patientSchema.safeParse({ ...valid, dateOfBirth: "04/12/1990" });
    expect(result.success).toBe(false);
    if (!result.success) {
      const formatted = result.error.format();
      expect(formatted.dateOfBirth?._errors).toBeDefined();
    }
  });

  it("rejects calendar-invalid DOBs (e.g. Feb 30) even if the format passes the regex", () => {
    // The refine() runs a strict round-trip through Date(y, m-1, d); Feb 30
    // rolls over to March 2, which fails the equality check.
    const result = patientSchema.safeParse({ ...valid, dateOfBirth: "2024-02-30" });
    expect(result.success).toBe(false);
  });

  it("rejects an empty DOB string", () => {
    const result = patientSchema.safeParse({ ...valid, dateOfBirth: "" });
    expect(result.success).toBe(false);
  });
});
