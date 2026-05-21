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

// Runtime guard for values crossing trust boundaries (DB rows, JSON input). The
// Zod enum at the schema boundary is the primary defense; this is the domain-side
// belt-and-suspenders so any code path that hands us a `string` from outside can
// narrow it to OrderStatus with a clear failure mode.
export function assertOrderStatus(s: unknown): asserts s is OrderStatus {
  if (typeof s !== "string" || !(ORDER_STATUSES as readonly string[]).includes(s)) {
    throw new Error(
      `assertOrderStatus: expected one of ${ORDER_STATUSES.join(", ")}; got ${JSON.stringify(s)}.`,
    );
  }
}
