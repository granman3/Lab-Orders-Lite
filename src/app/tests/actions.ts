"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { dollarsToCents, labTestSchema, type LabTestInput } from "@/schemas/test";
import { createLabTest, setLabTestActive } from "@/data/tests";
import { type ActionResult, fail, ok } from "@/lib/action-result";
import { prisma } from "@/lib/prisma";

function toFieldErrors(zodFormatted: Record<string, unknown>): Record<string, string[]> {
  const out: Record<string, string[]> = {};
  for (const [key, value] of Object.entries(zodFormatted)) {
    if (key === "_errors") continue;
    const errs = (value as { _errors?: string[] })?._errors;
    if (errs && errs.length > 0) out[key] = errs;
  }
  return out;
}

export async function createLabTestAction(input: LabTestInput): Promise<ActionResult<{ id: string }>> {
  const parsed = labTestSchema.safeParse(input);
  if (!parsed.success) {
    return fail(undefined, toFieldErrors(parsed.error.format()));
  }

  const data = parsed.data;
  const code = data.code.toUpperCase();

  // Codes are user-visible identifiers; collisions would silently confuse the picker.
  const existing = await prisma.labTest.findUnique({ where: { code } });
  if (existing) {
    return fail(undefined, { code: [`A test with code "${code}" already exists.`] });
  }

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
}

export async function toggleLabTestActiveAction(id: string, active: boolean): Promise<ActionResult> {
  await setLabTestActive(id, active);
  revalidatePath("/tests");
  return ok(undefined);
}

export async function createLabTestThenRedirect(input: LabTestInput): Promise<ActionResult<{ id: string }>> {
  const result = await createLabTestAction(input);
  if (result.success) redirect("/tests");
  return result;
}
