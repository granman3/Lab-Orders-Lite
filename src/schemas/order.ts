import { z } from "zod";
import { ORDER_STATUSES } from "@/domain/types";

export const orderStatusSchema = z.enum(ORDER_STATUSES);

export const createOrderSchema = z.object({
  patientId: z.string().min(1, "Patient is required"),
});
export type CreateOrderInput = z.infer<typeof createOrderSchema>;

export const addLineSchema = z.object({
  orderId: z.string().min(1),
  labTestId: z.string().min(1, "Pick a test"),
});
export type AddLineInput = z.infer<typeof addLineSchema>;

export const removeLineSchema = z.object({
  orderId: z.string().min(1),
  lineId: z.string().min(1),
});

export const transitionSchema = z.object({
  orderId: z.string().min(1),
  to: orderStatusSchema,
});

export const changePatientSchema = z.object({
  orderId: z.string().min(1),
  patientId: z.string().min(1, "Patient is required"),
});
