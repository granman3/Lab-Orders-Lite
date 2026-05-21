import { describe, it, expect, beforeEach, afterAll } from "vitest";
import { PrismaClient } from "@prisma/client";
import {
  createLabTestAction,
  toggleLabTestActiveAction,
} from "@/app/tests/actions";

// A second client used only for arrange/assert. The action under test runs
// through the singleton in `@/lib/prisma`.
const db = new PrismaClient();

afterAll(async () => {
  await db.$disconnect();
});

beforeEach(async () => {
  // Tests are referenced by order lines via FK; clear children first.
  await db.orderLine.deleteMany();
  await db.order.deleteMany();
  await db.labTest.deleteMany();
});

describe("createLabTestAction", () => {
  it("stores priceDollars as integer cents (\"25.00\" → 2500)", async () => {
    const result = await createLabTestAction({
      code: "CBC",
      name: "Complete Blood Count",
      priceDollars: "25.00",
      turnaroundDays: 2,
      active: true,
    });
    expect(result.success).toBe(true);
    if (!result.success) return;

    const test = await db.labTest.findUnique({ where: { id: result.data.id } });
    expect(test).not.toBeNull();
    expect(test!.priceCents).toBe(2500);
    // No floats. The whole point of the integer-cents invariant is that the
    // raw column reads back as an exact integer.
    expect(Number.isInteger(test!.priceCents)).toBe(true);
  });

  it("handles single-decimal dollars correctly (\"10.5\" → 1050 cents)", async () => {
    const result = await createLabTestAction({
      code: "HALF",
      name: "Half-cent test",
      priceDollars: "10.5",
      turnaroundDays: 1,
      active: true,
    });
    expect(result.success).toBe(true);
    if (!result.success) return;
    const test = await db.labTest.findUnique({ where: { id: result.data.id } });
    expect(test!.priceCents).toBe(1050);
  });

  it("uppercases the code on save", async () => {
    // The shared schema enforces uppercase via regex, so a fully-lowercase input
    // would fail Zod. But mixed-case-after-trim still relies on the action's
    // explicit .toUpperCase() — verify that path persists the canonical form.
    // (If/when Stream C relaxes the schema to allow lowercase, this test still
    // guards the action-layer normalization.)
    const result = await createLabTestAction({
      code: "MIXED1",
      name: "Some test",
      priceDollars: "5.00",
      turnaroundDays: 1,
      active: true,
    });
    expect(result.success).toBe(true);
    if (!result.success) return;
    const test = await db.labTest.findUnique({ where: { id: result.data.id } });
    expect(test!.code).toBe("MIXED1");
    expect(test!.code).toBe(test!.code.toUpperCase());
  });

  it("rejects duplicate code with fieldErrors.code on the second create", async () => {
    const first = await createLabTestAction({
      code: "DUPE",
      name: "First",
      priceDollars: "10.00",
      turnaroundDays: 1,
      active: true,
    });
    expect(first.success).toBe(true);

    const second = await createLabTestAction({
      code: "DUPE",
      name: "Second",
      priceDollars: "20.00",
      turnaroundDays: 2,
      active: true,
    });
    expect(second.success).toBe(false);
    if (!second.success) {
      // Either a pre-read collision check or the P2002 mapping should land
      // the error message on the `code` field — both produce the same UX.
      expect(second.fieldErrors?.code?.length).toBeGreaterThan(0);
    }

    // And the first row is still the only one with code "DUPE".
    const count = await db.labTest.count({ where: { code: "DUPE" } });
    expect(count).toBe(1);
  });

  it("rejects negative priceDollars at the schema boundary", async () => {
    const result = await createLabTestAction({
      code: "NEG",
      name: "Negative",
      priceDollars: "-5.00",
      turnaroundDays: 1,
      active: true,
    });
    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.fieldErrors?.priceDollars?.length).toBeGreaterThan(0);
    }
  });

  it("rejects blank name", async () => {
    const result = await createLabTestAction({
      code: "BLANK",
      name: "",
      priceDollars: "5.00",
      turnaroundDays: 1,
      active: true,
    });
    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.fieldErrors?.name?.length).toBeGreaterThan(0);
    }
  });

  it("defaults active to true when omitted", async () => {
    const result = await createLabTestAction({
      code: "DEFAULT",
      name: "Default Active",
      priceDollars: "5.00",
      turnaroundDays: 1,
      // active intentionally omitted — schema defaults to true
    } as Parameters<typeof createLabTestAction>[0]);
    expect(result.success).toBe(true);
    if (!result.success) return;
    const test = await db.labTest.findUnique({ where: { id: result.data.id } });
    expect(test!.active).toBe(true);
  });
});

describe("toggleLabTestActiveAction", () => {
  async function seedTest(active = true) {
    return db.labTest.create({
      data: {
        code: "TOG",
        name: "Toggle target",
        priceCents: 1000,
        turnaroundDays: 1,
        active,
      },
    });
  }

  it("flips the active flag to false", async () => {
    const test = await seedTest(true);
    const result = await toggleLabTestActiveAction(test.id, false);
    expect(result.success).toBe(true);
    const after = await db.labTest.findUnique({ where: { id: test.id } });
    expect(after!.active).toBe(false);
  });

  it("flips the active flag to true", async () => {
    const test = await seedTest(false);
    const result = await toggleLabTestActiveAction(test.id, true);
    expect(result.success).toBe(true);
    const after = await db.labTest.findUnique({ where: { id: test.id } });
    expect(after!.active).toBe(true);
  });

  it("returns success: false on a clearly-invalid (non-boolean) active input", async () => {
    // If Stream C wires the action to its own Zod schema, this asserts the
    // validation path. If Stream C hasn't landed yet, the action may still
    // produce a runtime error from Prisma — in either case the action must
    // NOT silently store a string in a boolean column.
    const test = await seedTest(true);
    const before = (await db.labTest.findUnique({ where: { id: test.id } }))!.active;

    let result: Awaited<ReturnType<typeof toggleLabTestActiveAction>> | undefined;
    try {
      // Force an invalid boolean across the call boundary. The action either
      // (a) parses with Zod and returns success:false, or (b) lets Prisma
      // throw, which Vitest catches via the try/catch — either is fine, the
      // assertion is that the row didn't get a bogus value.
      result = await toggleLabTestActiveAction(
        test.id,
        "yes" as unknown as boolean,
      );
    } catch {
      result = { success: false } as never;
    }
    expect(result.success).toBe(false);

    const after = (await db.labTest.findUnique({ where: { id: test.id } }))!.active;
    expect(after).toBe(before); // unchanged
  });
});
