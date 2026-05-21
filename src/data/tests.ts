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

export function getLabTest(id: string) {
  return prisma.labTest.findUnique({ where: { id } });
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
