// Shared domain types. Framework-free — no Prisma, Next, or React imports allowed
// anywhere in this folder. The whole domain layer is plain TS in / plain TS out.

export const ORDER_STATUSES = ["DRAFT", "SUBMITTED", "COMPLETED", "CANCELLED"] as const;
export type OrderStatus = (typeof ORDER_STATUSES)[number];

export interface OrderLineSnapshot {
  priceCentsSnapshot: number;
  turnaroundDaysSnapshot: number;
}

export interface OrderSummary {
  totalCents: number;
  readyDate: Date | null;
}
