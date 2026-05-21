import { z } from "zod";

// Money is captured from users as a dollar string (e.g. "25.00") because that's what
// they think in. We convert to integer cents at this boundary; no float ever survives
// past this schema.
export const labTestSchema = z.object({
  code: z
    .string()
    .trim()
    .min(1, "Code is required")
    .max(16)
    .regex(/^[A-Z0-9_-]+$/, "Code must be uppercase letters, digits, _ or -"),
  name: z.string().trim().min(1, "Name is required").max(120),
  priceDollars: z
    .string()
    .min(1, "Price is required")
    .refine((s) => /^\d+(\.\d{1,2})?$/.test(s), "Price must be a positive number with up to 2 decimals")
    .refine((s) => Number(s) >= 0, "Price must be ≥ 0"),
  turnaroundDays: z.coerce
    .number()
    .int("Turnaround must be a whole number of days")
    .min(0, "Turnaround must be ≥ 0")
    .max(365),
  active: z.coerce.boolean().optional().default(true),
});

export type LabTestInput = z.infer<typeof labTestSchema>;

// Mutation contract for the active-toggle action. Trivial today, but parsing here
// keeps every action's input under the same "parse → fieldErrors" pattern instead
// of trusting positional arguments.
export const toggleLabTestActiveSchema = z.object({
  id: z.string().min(1),
  active: z.boolean(),
});
export type ToggleLabTestActiveInput = z.infer<typeof toggleLabTestActiveSchema>;

// Helper used by the action — keeps cents math centralized.
export function dollarsToCents(dollars: string): number {
  const [whole, frac = ""] = dollars.split(".");
  const cents = Number(whole) * 100 + Number((frac + "00").slice(0, 2));
  return cents;
}
