import { prisma } from "@/lib/prisma";

// Single round-trip aggregate for the dashboard. Bundles five counts into one
// $transaction so the dashboard renders in one DB hop instead of five sequential
// Promise.all'd calls, and so the numbers are read from a consistent snapshot.
export async function getDashboardCounts(): Promise<{
  patients: number;
  activeTests: number;
  draftOrders: number;
  submittedOrders: number;
  totalOrders: number;
}> {
  const [patients, activeTests, draftOrders, submittedOrders, totalOrders] =
    await prisma.$transaction([
      prisma.patient.count(),
      prisma.labTest.count({ where: { active: true } }),
      prisma.order.count({ where: { status: "DRAFT" } }),
      prisma.order.count({ where: { status: "SUBMITTED" } }),
      prisma.order.count(),
    ]);

  return { patients, activeTests, draftOrders, submittedOrders, totalOrders };
}
