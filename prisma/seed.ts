import { PrismaClient, type LabTest } from "@prisma/client";

const prisma = new PrismaClient();

// Parse YYYY-MM-DD as local midnight so dates render as the intended calendar
// day in every timezone (UTC parsing would shift backwards in negative offsets).
function parseLocalDate(s: string): Date {
  const [y, m, d] = s.split("-").map(Number);
  return new Date(y, m - 1, d);
}

// Deterministic seed — every fresh setup gets the same demo data so the app is
// usable the moment it boots. Heavier than the brief asks for, on purpose:
// the Kanban needs cards in every column to be worth looking at.
async function main() {
  await prisma.orderLine.deleteMany();
  await prisma.order.deleteMany();
  await prisma.labTest.deleteMany();
  await prisma.patient.deleteMany();

  // ── Patients ───────────────────────────────────────────────────────────
  const patients = await Promise.all(
    [
      { firstName: "Alex", lastName: "Morgan", dateOfBirth: "1989-04-12", email: "alex.morgan@example.com", phone: "555-0142" },
      { firstName: "Beatriz", lastName: "Silva", dateOfBirth: "1974-09-30", email: "beatriz.silva@example.com", phone: "555-0188" },
      { firstName: "Chen", lastName: "Park", dateOfBirth: "2001-01-22", email: "chen.park@example.com", phone: null },
      { firstName: "Daniel", lastName: "Rivera", dateOfBirth: "1962-07-15", email: "daniel.rivera@example.com", phone: "555-0211" },
      { firstName: "Esme", lastName: "Tanaka", dateOfBirth: "1995-11-03", email: "esme.tanaka@example.com", phone: "555-0376" },
      { firstName: "Farah", lastName: "Khan", dateOfBirth: "1981-02-28", email: null, phone: "555-0419" },
      { firstName: "Grant", lastName: "Hollis", dateOfBirth: "1957-06-19", email: "grant.hollis@example.com", phone: "555-0573" },
      { firstName: "Hana", lastName: "Okafor", dateOfBirth: "2010-08-04", email: "hana.okafor@example.com", phone: null },
      { firstName: "Isaac", lastName: "Brennan", dateOfBirth: "1973-12-11", email: "isaac.brennan@example.com", phone: "555-0644" },
      { firstName: "Julia", lastName: "Costa", dateOfBirth: "1988-03-26", email: "julia.costa@example.com", phone: "555-0712" },
      { firstName: "Kenji", lastName: "Watanabe", dateOfBirth: "1969-05-09", email: "kenji.watanabe@example.com", phone: "555-0855" },
      { firstName: "Lina", lastName: "Petrov", dateOfBirth: "1992-10-17", email: "lina.petrov@example.com", phone: "555-0931" },
    ].map((p) =>
      prisma.patient.create({
        data: { ...p, dateOfBirth: parseLocalDate(p.dateOfBirth) },
      }),
    ),
  );
  const byName = (first: string) => patients.find((p) => p.firstName === first)!;

  // ── Lab test catalog ──────────────────────────────────────────────────
  const tests = await Promise.all(
    [
      { code: "CBC", name: "Complete Blood Count", priceCents: 2500, turnaroundDays: 1, active: true },
      { code: "LIPID", name: "Lipid Panel", priceCents: 3800, turnaroundDays: 2, active: true },
      { code: "TSH", name: "Thyroid Stimulating Hormone", priceCents: 4200, turnaroundDays: 3, active: true },
      { code: "A1C", name: "Hemoglobin A1c", priceCents: 3300, turnaroundDays: 2, active: true },
      { code: "VITD", name: "Vitamin D, 25-Hydroxy", priceCents: 5400, turnaroundDays: 5, active: true },
      { code: "URIN", name: "Urinalysis", priceCents: 1800, turnaroundDays: 1, active: true },
      { code: "BMP", name: "Basic Metabolic Panel", priceCents: 2900, turnaroundDays: 1, active: true },
      { code: "CMP", name: "Comprehensive Metabolic Panel", priceCents: 3600, turnaroundDays: 2, active: true },
      { code: "PSA", name: "Prostate-Specific Antigen", priceCents: 4800, turnaroundDays: 4, active: true },
      { code: "CRP", name: "C-Reactive Protein", priceCents: 3100, turnaroundDays: 2, active: true },
      { code: "FERR", name: "Ferritin", priceCents: 3900, turnaroundDays: 3, active: true },
      // Soft-disabled — won't appear in the add-line picker but old order lines
      // that reference it are unaffected because they snapshot at add time.
      { code: "HEPC", name: "Hepatitis C Antibody", priceCents: 6200, turnaroundDays: 6, active: false },
    ].map((t) => prisma.labTest.create({ data: t })),
  );
  const byCode = (code: string) => tests.find((t) => t.code === code)!;

  // ── Orders ────────────────────────────────────────────────────────────
  // Spread across all 4 statuses so every Kanban column has cards. Dates
  // anchored relative to "today" (2026-05-20) so readyDates feel current.
  const day = (iso: string) => new Date(iso);

  const orderSpecs: {
    patient: string;
    status: "DRAFT" | "SUBMITTED" | "COMPLETED" | "CANCELLED";
    createdAt: Date;
    lines: LabTest[];
  }[] = [
    // DRAFT — editable, in the clinician's queue
    { patient: "Alex",    status: "DRAFT",     createdAt: day("2026-05-18"), lines: [byCode("CBC"), byCode("LIPID")] },
    { patient: "Esme",    status: "DRAFT",     createdAt: day("2026-05-19"), lines: [byCode("A1C"), byCode("LIPID"), byCode("CRP")] },
    { patient: "Hana",    status: "DRAFT",     createdAt: day("2026-05-20"), lines: [byCode("CBC")] },
    { patient: "Julia",   status: "DRAFT",     createdAt: day("2026-05-17"), lines: [] }, // empty — can't submit yet
    { patient: "Lina",    status: "DRAFT",     createdAt: day("2026-05-16"), lines: [byCode("VITD"), byCode("FERR")] },

    // SUBMITTED — with the lab, locked
    { patient: "Beatriz", status: "SUBMITTED", createdAt: day("2026-05-15"), lines: [byCode("A1C"), byCode("TSH")] },
    { patient: "Farah",   status: "SUBMITTED", createdAt: day("2026-05-14"), lines: [byCode("CBC"), byCode("BMP"), byCode("URIN")] },
    { patient: "Isaac",   status: "SUBMITTED", createdAt: day("2026-05-13"), lines: [byCode("PSA"), byCode("LIPID")] },
    { patient: "Kenji",   status: "SUBMITTED", createdAt: day("2026-05-17"), lines: [byCode("CMP"), byCode("VITD")] },

    // COMPLETED — terminal, read-only
    { patient: "Daniel",  status: "COMPLETED", createdAt: day("2026-05-04"), lines: [byCode("CBC"), byCode("LIPID"), byCode("A1C")] },
    { patient: "Grant",   status: "COMPLETED", createdAt: day("2026-05-02"), lines: [byCode("PSA"), byCode("CMP"), byCode("URIN")] },
    { patient: "Chen",    status: "COMPLETED", createdAt: day("2026-04-28"), lines: [byCode("TSH"), byCode("VITD")] },
    { patient: "Beatriz", status: "COMPLETED", createdAt: day("2026-04-22"), lines: [byCode("CBC")] },

    // CANCELLED — terminal, read-only
    { patient: "Farah",   status: "CANCELLED", createdAt: day("2026-05-10"), lines: [byCode("FERR")] },
    { patient: "Lina",    status: "CANCELLED", createdAt: day("2026-05-08"), lines: [] },
    { patient: "Isaac",   status: "CANCELLED", createdAt: day("2026-04-30"), lines: [byCode("CRP"), byCode("CBC")] },
  ];

  for (const spec of orderSpecs) {
    const patient = byName(spec.patient);
    const totalCents = spec.lines.reduce((a, t) => a + t.priceCents, 0);
    const maxTurnaround = spec.lines.reduce((a, t) => Math.max(a, t.turnaroundDays), 0);
    const readyDate =
      spec.lines.length > 0
        ? new Date(spec.createdAt.getTime() + maxTurnaround * 86_400_000)
        : null;

    await prisma.order.create({
      data: {
        patientId: patient.id,
        status: spec.status,
        createdAt: spec.createdAt,
        totalCents,
        readyDate,
        lines: {
          create: spec.lines.map((t) => ({
            labTestId: t.id,
            testCodeSnapshot: t.code,
            testNameSnapshot: t.name,
            priceCentsSnapshot: t.priceCents,
            turnaroundDaysSnapshot: t.turnaroundDays,
          })),
        },
      },
    });
  }

  console.log(
    `Seeded ${patients.length} patients, ${tests.length} tests (${tests.filter((t) => !t.active).length} disabled), ${orderSpecs.length} orders across all statuses.`,
  );
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
