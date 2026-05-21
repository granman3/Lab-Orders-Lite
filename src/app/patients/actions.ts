"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { patientSchema, type PatientInput } from "@/schemas/patient";
import { createPatient, updatePatient } from "@/data/patients";
import { type ActionResult, fail, ok } from "@/lib/action-result";

function toFieldErrors(zodFormatted: Record<string, unknown>): Record<string, string[]> {
  const out: Record<string, string[]> = {};
  for (const [key, value] of Object.entries(zodFormatted)) {
    if (key === "_errors") continue;
    const errs = (value as { _errors?: string[] })?._errors;
    if (errs && errs.length > 0) out[key] = errs;
  }
  return out;
}

function normalize(input: PatientInput) {
  return {
    firstName: input.firstName.trim(),
    lastName: input.lastName.trim(),
    dateOfBirth: new Date(input.dateOfBirth),
    email: input.email ? input.email.trim() : null,
    phone: input.phone ? input.phone.trim() : null,
  };
}

export async function createPatientAction(input: PatientInput): Promise<ActionResult<{ id: string }>> {
  const parsed = patientSchema.safeParse(input);
  if (!parsed.success) {
    return fail(undefined, toFieldErrors(parsed.error.format()));
  }

  const patient = await createPatient(normalize(parsed.data));
  revalidatePath("/patients");
  revalidatePath("/");
  return ok({ id: patient.id });
}

export async function updatePatientAction(
  id: string,
  input: PatientInput,
): Promise<ActionResult<{ id: string }>> {
  const parsed = patientSchema.safeParse(input);
  if (!parsed.success) {
    return fail(undefined, toFieldErrors(parsed.error.format()));
  }

  await updatePatient(id, normalize(parsed.data));
  revalidatePath("/patients");
  revalidatePath(`/patients/${id}`);
  return ok({ id });
}

// Thin "I'm done, navigate" helper for forms that don't need to render result-side UI.
export async function createPatientThenRedirect(input: PatientInput): Promise<ActionResult<{ id: string }>> {
  const result = await createPatientAction(input);
  if (result.success) redirect(`/patients/${result.data.id}`);
  return result;
}
