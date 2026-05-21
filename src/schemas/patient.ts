import { z } from "zod";

// Single source of truth — imported by both the React Hook Form resolver (client)
// and the Server Action (server). Never duplicate validation across the boundary.

export const patientSchema = z.object({
  firstName: z.string().trim().min(1, "First name is required").max(80),
  lastName: z.string().trim().min(1, "Last name is required").max(80),
  // <input type="date"> sends a YYYY-MM-DD string; we tighten with a regex so the
  // local-midnight parser downstream (parseLocalDate) can rely on the format.
  dateOfBirth: z
    .string()
    .min(1, "Date of birth is required")
    .regex(/^\d{4}-\d{2}-\d{2}$/, "Date must be YYYY-MM-DD")
    .refine((s) => {
      const [y, m, d] = s.split("-").map(Number);
      const dt = new Date(y, m - 1, d);
      return dt.getFullYear() === y && dt.getMonth() === m - 1 && dt.getDate() === d;
    }, "Invalid date"),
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
