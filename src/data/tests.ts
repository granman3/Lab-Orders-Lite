import { prisma } from "@/lib/prisma";

export function listLabTests() {
  return prisma.labTest.findMany({ orderBy: [{ active: "desc" }, { code: "asc" }] });
}

export function listActiveLabTests() {
  return prisma.labTest.findMany({
    where: { active: true },
    orderBy: { code: "asc" },
  });
}

// Lookup by user-visible code. Useful for read paths that want to find a test
// without knowing its cuid (the action layer relies on the DB unique constraint
// for collision detection, not on a pre-read of this function).
export function getLabTestByCode(code: string) {
  return prisma.labTest.findUnique({ where: { code } });
}

interface LabTestInput {
  code: string;
  name: string;
  priceCents: number;
  turnaroundDays: number;
  active: boolean;
}

export function createLabTest(input: LabTestInput) {
  return prisma.labTest.create({ data: input });
}

export function setLabTestActive(id: string, active: boolean) {
  return prisma.labTest.update({ where: { id }, data: { active } });
}
