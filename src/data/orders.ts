import { prisma } from "@/lib/prisma";
import type { OrderStatus } from "@/domain/types";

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

interface LineSnapshot {
  labTestId: string;
  testCodeSnapshot: string;
  testNameSnapshot: string;
  priceCentsSnapshot: number;
  turnaroundDaysSnapshot: number;
}

// Single transactional shape used by every line mutation. The order's persisted
// totals must stay in lockstep with its line set, so we always recompute and write
// them in the same transaction.
interface UpdatedTotals {
  totalCents: number;
  readyDate: Date | null;
}

export function addLineAndRecompute(
  orderId: string,
  snapshot: LineSnapshot,
  totals: UpdatedTotals,
) {
  return prisma.$transaction([
    prisma.orderLine.create({ data: { orderId, ...snapshot } }),
    prisma.order.update({ where: { id: orderId }, data: totals }),
  ]);
}

export function removeLineAndRecompute(
  orderId: string,
  lineId: string,
  totals: UpdatedTotals,
) {
  return prisma.$transaction([
    prisma.orderLine.delete({ where: { id: lineId } }),
    prisma.order.update({ where: { id: orderId }, data: totals }),
  ]);
}

export function setStatus(orderId: string, status: OrderStatus) {
  return prisma.order.update({ where: { id: orderId }, data: { status } });
}

export function setPatient(orderId: string, patientId: string) {
  return prisma.order.update({ where: { id: orderId }, data: { patientId } });
}
