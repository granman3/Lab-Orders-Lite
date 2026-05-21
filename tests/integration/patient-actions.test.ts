import { describe, it, expect, beforeEach, afterAll } from "vitest";
import { PrismaClient } from "@prisma/client";
import {
  createPatientAction,
  updatePatientAction,
} from "@/app/patients/actions";

// A second client used only for arrange/assert. The action under test runs
// through the singleton in `@/lib/prisma`, which connects to the same temp db
// (DATABASE_URL is set by tests/integration/setup.ts before any import resolves).
const db = new PrismaClient();

afterAll(async () => {
  await db.$disconnect();
});

beforeEach(async () => {
  // Patients are referenced by orders/lines via FK; clear children first.
  await db.orderLine.deleteMany();
  await db.order.deleteMany();
  await db.patient.deleteMany();
});

describe("createPatientAction", () => {
  it("creates a patient with trimmed name and DOB stored at LOCAL midnight", async () => {
    // Whitespace padding on names is a real-world reality from copy-paste flows.
    // The action's normalize() must strip it before persistence so search and
    // sort comparisons stay sane.
    const result = await createPatientAction({
      firstName: "  Alice  ",
      lastName: "  Wong  ",
      dateOfBirth: "1985-07-04",
    });

    expect(result.success).toBe(true);
    if (!result.success) return;

    const patient = await db.patient.findUnique({ where: { id: result.data.id } });
    expect(patient).not.toBeNull();
    expect(patient!.firstName).toBe("Alice");
    expect(patient!.lastName).toBe("Wong");
    // parseLocalDate yields local-midnight; the round-trip through Postgres
    // preserves the absolute instant. The Y/M/D readback in the runtime's local
    // tz must still be the calendar day the user entered.
    expect(patient!.dateOfBirth.getFullYear()).toBe(1985);
    expect(patient!.dateOfBirth.getMonth()).toBe(6); // July (0-indexed)
    expect(patient!.dateOfBirth.getDate()).toBe(4);
  });

  it("persists optional email and phone when provided", async () => {
    const result = await createPatientAction({
      firstName: "Bob",
      lastName: "Lee",
      dateOfBirth: "1970-01-15",
      email: "bob@example.com",
      phone: "555-0100",
    });
    expect(result.success).toBe(true);
    if (!result.success) return;
    const patient = await db.patient.findUnique({ where: { id: result.data.id } });
    expect(patient!.email).toBe("bob@example.com");
    expect(patient!.phone).toBe("555-0100");
  });

  it("normalizes blank optional email/phone to null in the DB", async () => {
    // The schema permits "" via `.or(z.literal(""))`; the action then maps
    // falsy → null so we never have "" pretending to be a real address.
    const result = await createPatientAction({
      firstName: "Cat",
      lastName: "Diaz",
      dateOfBirth: "1992-03-30",
      email: "",
      phone: "",
    });
    expect(result.success).toBe(true);
    if (!result.success) return;
    const patient = await db.patient.findUnique({ where: { id: result.data.id } });
    expect(patient!.email).toBeNull();
    expect(patient!.phone).toBeNull();
  });

  it("rejects empty firstName with fieldErrors and does not write a row", async () => {
    const before = await db.patient.count();
    const result = await createPatientAction({
      firstName: "",
      lastName: "Doe",
      dateOfBirth: "1990-01-01",
    });
    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.fieldErrors?.firstName?.length).toBeGreaterThan(0);
    }
    const after = await db.patient.count();
    expect(after).toBe(before);
  });

  it("rejects invalid email with fieldErrors.email", async () => {
    const result = await createPatientAction({
      firstName: "Eve",
      lastName: "Smith",
      dateOfBirth: "1990-01-01",
      email: "not-an-email",
    });
    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.fieldErrors?.email?.length).toBeGreaterThan(0);
    }
  });

  it("rejects malformed DOB with fieldErrors.dateOfBirth", async () => {
    const result = await createPatientAction({
      firstName: "Fae",
      lastName: "Khan",
      dateOfBirth: "04/12/1990", // wrong format
    });
    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.fieldErrors?.dateOfBirth?.length).toBeGreaterThan(0);
    }
  });
});

describe("updatePatientAction", () => {
  async function seedPatient() {
    return db.patient.create({
      data: {
        firstName: "Old",
        lastName: "Name",
        dateOfBirth: new Date(1990, 0, 1),
        email: "old@example.com",
      },
    });
  }

  it("updates name and DOB", async () => {
    const existing = await seedPatient();
    const result = await updatePatientAction(existing.id, {
      firstName: "New",
      lastName: "Surname",
      dateOfBirth: "2000-06-15",
    });
    expect(result.success).toBe(true);

    const after = await db.patient.findUnique({ where: { id: existing.id } });
    expect(after!.firstName).toBe("New");
    expect(after!.lastName).toBe("Surname");
    expect(after!.dateOfBirth.getFullYear()).toBe(2000);
    expect(after!.dateOfBirth.getMonth()).toBe(5); // June
    expect(after!.dateOfBirth.getDate()).toBe(15);
  });

  it("trims whitespace from name on update", async () => {
    const existing = await seedPatient();
    const result = await updatePatientAction(existing.id, {
      firstName: "  Trimmed  ",
      lastName: "  Surname  ",
      dateOfBirth: "1990-01-01",
    });
    expect(result.success).toBe(true);
    const after = await db.patient.findUnique({ where: { id: existing.id } });
    expect(after!.firstName).toBe("Trimmed");
    expect(after!.lastName).toBe("Surname");
  });

  it("returns fieldErrors on invalid email and leaves the row unchanged", async () => {
    const existing = await seedPatient();
    const result = await updatePatientAction(existing.id, {
      firstName: "Old",
      lastName: "Name",
      dateOfBirth: "1990-01-01",
      email: "still-not-an-email",
    });
    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.fieldErrors?.email?.length).toBeGreaterThan(0);
    }
    const after = await db.patient.findUnique({ where: { id: existing.id } });
    expect(after!.email).toBe("old@example.com"); // unchanged
  });

  it("returns fieldErrors on empty firstName and leaves the row unchanged", async () => {
    const existing = await seedPatient();
    const result = await updatePatientAction(existing.id, {
      firstName: "",
      lastName: "Name",
      dateOfBirth: "1990-01-01",
    });
    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.fieldErrors?.firstName?.length).toBeGreaterThan(0);
    }
    const after = await db.patient.findUnique({ where: { id: existing.id } });
    expect(after!.firstName).toBe("Old");
  });
});
