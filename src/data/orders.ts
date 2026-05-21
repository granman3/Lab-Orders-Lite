import { prisma } from "@/lib/prisma";
import type { Prisma } from "@prisma/client";
import type { OrderStatus } from "@/domain/types";

// Read-side helpers used by Server Components. Mutations that need atomicity (line
// adds/removes, status transitions, patient changes) run inside interactive
// transactions in the Server Actions and call tx.* directly.

interface OrderListFilter {
  patientId?: string;
  status?: OrderStatus;
}

export function listOrders(filter: OrderListFilter = {}) {
  return prisma.order.findMany({
    where: {
      ...(filter.patientId ? { patientId: filter.patientId } : {}),
      ...(filter.status ? { status: filter.status } : {}),
    },
    include: {
      patient: { select: { firstName: true, lastName: true } },
      _count: { select: { lines: true } },
    },
    orderBy: { createdAt: "desc" },
  });
}

export function getOrder(id: string) {
  return prisma.order.findUnique({
    where: { id },
    include: {
      patient: true,
      lines: { orderBy: { createdAt: "asc" } },
    },
  });
}

export function createDraftOrder(patientId: string) {
  return prisma.order.create({
    data: { patientId, status: "DRAFT" },
  });
}

// Optionally joins the caller's transaction; falls back to the singleton client
// for standalone use. The action layer always passes a tx for status-gated writes.
export function setPatient(
  orderId: string,
  patientId: string,
  client: Prisma.TransactionClient | typeof prisma = prisma,
) {
  return client.order.update({ where: { id: orderId }, data: { patientId } });
}
