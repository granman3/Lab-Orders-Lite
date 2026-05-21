"use server";

import { revalidatePath } from "next/cache";
import {
  dollarsToCents,
  labTestSchema,
  toggleLabTestActiveSchema,
  type LabTestInput,
} from "@/schemas/test";
import { createLabTest, setLabTestActive } from "@/data/tests";
import {
  type ActionResult,
  fail,
  isRedirectError,
  mapPrismaError,
  ok,
  toFieldErrors,
} from "@/lib/action-result";

export async function createLabTestAction(input: LabTestInput): Promise<ActionResult<{ id: string }>> {
  const parsed = labTestSchema.safeParse(input);
  if (!parsed.success) {
    return fail(undefined, toFieldErrors(parsed.error));
  }

  const data = parsed.data;
  const code = data.code.toUpperCase();

  // Collision detection is handed off to the DB unique constraint on LabTest.code —
  // a pre-read findUnique is a TOCTOU race against concurrent creates. P2002 in the
  // mapPrismaError pass below converts the constraint hit into a fieldErrors result.
  try {
    const created = await createLabTest({
      code,
      name: data.name.trim(),
      priceCents: dollarsToCents(data.priceDollars),
      turnaroundDays: data.turnaroundDays,
      active: data.active,
    });

    revalidatePath("/tests");
    revalidatePath("/");
    return ok({ id: created.id });
  } catch (error) {
    if (isRedirectError(error)) throw error;
    const mapped = mapPrismaError(error);
    if (mapped) return mapped as ActionResult<{ id: string }>;
    throw error;
  }
}

export async function toggleLabTestActiveAction(
  id: string,
  active: boolean,
): Promise<ActionResult> {
  const parsed = toggleLabTestActiveSchema.safeParse({ id, active });
  if (!parsed.success) {
    return fail(undefined, toFieldErrors(parsed.error));
  }

  try {
    await setLabTestActive(parsed.data.id, parsed.data.active);
    revalidatePath("/tests");
    // Dashboard shows the active-test count; the picker on order pages filters by
    // active. Layout-level revalidate refreshes any /orders/* route that renders it.
    revalidatePath("/");
    revalidatePath("/orders", "layout");
    return ok(undefined);
  } catch (error) {
    if (isRedirectError(error)) throw error;
    const mapped = mapPrismaError(error);
    if (mapped) return mapped;
    throw error;
  }
}
