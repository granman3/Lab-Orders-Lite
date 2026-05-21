import { z } from "zod";

// Single source of truth — imported by both the React Hook Form resolver (client)
// and the Server Action (server). Never duplicate validation across the boundary.

export const patientSchema = z.object({
  firstName: z.string().trim().min(1, "First name is required").max(80),
  lastName: z.string().trim().min(1, "Last name is required").max(80),
  // <input type="date"> sends a YYYY-MM-DD string; we coerce + sanity-check.
  dateOfBirth: z
    .string()
    .min(1, "Date of birth is required")
    .refine((s) => !Number.isNaN(new Date(s).getTime()), "Invalid date"),
  email: z
    .string()
    .trim()
    .email("Invalid email")
    .max(120)
    .optional()
    .or(z.literal("")),
  phone: z.string().trim().max(40).optional().or(z.literal("")),
});

export type PatientInput = z.infer<typeof patientSchema>;
