import { prisma } from "@/lib/prisma";

// Data layer = thin shims over Prisma so Server Components/Actions don't sprinkle raw
// Prisma calls. Keeps the Postgres-migration story honest and queries mockable.

export function listPatients() {
  return prisma.patient.findMany({
    orderBy: [{ lastName: "asc" }, { firstName: "asc" }],
    include: { _count: { select: { orders: true } } },
  });
}

export function getPatient(id: string) {
  return prisma.patient.findUnique({
    where: { id },
    include: {
      orders: {
        orderBy: { createdAt: "desc" },
        include: { _count: { select: { lines: true } } },
      },
    },
  });
}

interface PatientInput {
  firstName: string;
  lastName: string;
  dateOfBirth: Date;
  email: string | null;
  phone: string | null;
}

export function createPatient(input: PatientInput) {
  return prisma.patient.create({ data: input });
}

export function updatePatient(id: string, input: PatientInput) {
  return prisma.patient.update({ where: { id }, data: input });
}

export function listPatientsForSelect() {
  return prisma.patient.findMany({
    select: { id: true, firstName: true, lastName: true },
    orderBy: [{ lastName: "asc" }, { firstName: "asc" }],
  });
}
