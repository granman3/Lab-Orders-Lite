import { PrismaClient } from "@prisma/client";

// Next.js dev mode hot-reloads server modules, which would otherwise spawn a new
// PrismaClient per reload and exhaust SQLite connections. Pinning to globalThis keeps
// a single instance across reloads.
const globalForPrisma = globalThis as unknown as { prisma?: PrismaClient };

export const prisma = globalForPrisma.prisma ?? new PrismaClient();

if (process.env.NODE_ENV !== "production") {
  globalForPrisma.prisma = prisma;
}
