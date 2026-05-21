// All Server Actions return this shape. A single discriminated union lets every form
// render errors uniformly without each one inventing its own error contract.

import { Prisma } from "@prisma/client";
import type { z } from "zod";

export type ActionResult<T = void> =
  | { success: true; data: T }
  | { success: false; formError?: string; fieldErrors?: Record<string, string[]> };

export const ok = <T>(data: T): ActionResult<T> => ({ success: true, data });

export const fail = <T = void>(
  formError?: string,
  fieldErrors?: Record<string, string[]>,
): ActionResult<T> => ({ success: false, formError, fieldErrors });

// Thrown inside an interactive transaction to roll back the tx AND surface a
// user-facing error string. Actions catch and convert to fail(message).
export class ActionError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ActionError";
  }
}

// Flattens Zod's nested .format() output into the {field: messages[]} shape our
// ActionResult contract expects. Lifted from per-route duplication so every action
// uses the same conversion.
export function toFieldErrors(error: z.ZodError): Record<string, string[]> {
  const formatted = error.format() as Record<string, unknown>;
  const out: Record<string, string[]> = {};
  for (const [key, value] of Object.entries(formatted)) {
    if (key === "_errors") continue;
    const errs = (value as { _errors?: string[] })?._errors;
    if (errs && errs.length > 0) out[key] = errs;
  }
  return out;
}

// Translates well-known Prisma errors into ActionResult shapes so actions don't have
// to know about Prisma error codes. Returns null for anything we don't recognize —
// the caller MUST rethrow in that case so genuinely unexpected errors aren't swallowed.
//
// Handles:
//   P2002 — unique constraint violation → fieldErrors keyed by the violated column
//   P2025 — record not found (e.g. update/delete of a row removed concurrently)
export function mapPrismaError(error: unknown): ActionResult | null {
  if (!(error instanceof Prisma.PrismaClientKnownRequestError)) return null;

  if (error.code === "P2002") {
    // meta.target is the column (or columns) that collided. Prisma sometimes returns
    // string[], sometimes a single string, sometimes undefined depending on driver.
    const target = (error.meta as { target?: string | string[] } | undefined)?.target;
    const field = Array.isArray(target) ? target[0] : target;
    const key = field && field.length > 0 ? field : "_form";
    return { success: false, fieldErrors: { [key]: ["Already exists"] } };
  }

  if (error.code === "P2025") {
    return {
      success: false,
      formError: "Record was modified or removed. Refresh and try again.",
    };
  }

  return null;
}

// Next's redirect() works by throwing a sentinel error that the framework catches
// upstream. Action try/catch blocks must rethrow it rather than mapping it to a
// fail() result, or navigation silently breaks.
export function isRedirectError(error: unknown): boolean {
  return (
    error instanceof Error &&
    (error.message === "NEXT_REDIRECT" || error.message.startsWith("NEXT_REDIRECT"))
  );
}
