"use server";

import { revalidatePath } from "next/cache";
import { patientSchema, type PatientInput } from "@/schemas/patient";
import { createPatient, updatePatient } from "@/data/patients";
import {
  type ActionResult,
  fail,
  isRedirectError,
  mapPrismaError,
  ok,
  toFieldErrors,
} from "@/lib/action-result";
import { parseLocalDate } from "@/lib/format";

function normalize(input: PatientInput) {
  return {
    firstName: input.firstName.trim(),
    lastName: input.lastName.trim(),
    // Local midnight, not UTC — see parseLocalDate's doc comment for why.
    dateOfBirth: parseLocalDate(input.dateOfBirth),
    email: input.email ? input.email.trim() : null,
    phone: input.phone ? input.phone.trim() : null,
  };
}

export async function createPatientAction(input: PatientInput): Promise<ActionResult<{ id: string }>> {
  const parsed = patientSchema.safeParse(input);
  if (!parsed.success) {
    return fail(undefined, toFieldErrors(parsed.error));
  }

  try {
    const patient = await createPatient(normalize(parsed.data));
    revalidatePath("/patients");
    revalidatePath("/");
    return ok({ id: patient.id });
  } catch (error) {
    if (isRedirectError(error)) throw error;
    const mapped = mapPrismaError(error);
    if (mapped) return mapped as ActionResult<{ id: string }>;
    throw error;
  }
}

export async function updatePatientAction(
  id: string,
  input: PatientInput,
): Promise<ActionResult<{ id: string }>> {
  const parsed = patientSchema.safeParse(input);
  if (!parsed.success) {
    return fail(undefined, toFieldErrors(parsed.error));
  }

  try {
    await updatePatient(id, normalize(parsed.data));
    revalidatePath("/patients");
    revalidatePath(`/patients/${id}`);
    return ok({ id });
  } catch (error) {
    if (isRedirectError(error)) throw error;
    const mapped = mapPrismaError(error);
    if (mapped) return mapped as ActionResult<{ id: string }>;
    throw error;
  }
}
