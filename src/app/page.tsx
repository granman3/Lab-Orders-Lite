import Link from "next/link";
import { ClipboardList, FlaskConical, Users } from "lucide-react";
import { prisma } from "@/lib/prisma";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { PageHeader } from "@/components/page-header";

export default async function DashboardPage() {
  const [patientCount, testCount, orderCount, draftCount, submittedCount] = await Promise.all([
    prisma.patient.count(),
    prisma.labTest.count({ where: { active: true } }),
    prisma.order.count(),
    prisma.order.count({ where: { status: "DRAFT" } }),
    prisma.order.count({ where: { status: "SUBMITTED" } }),
  ]);

  return (
    <div>
      <PageHeader
        eyebrow="Dashboard"
        title="Lab Orders Lite"
        description="Manage patients, the lab test catalog, and orders. Built as a take-home MVP — small, but production-quality."
      />

      <div className="grid gap-4 md:grid-cols-3 mb-8">
        <DashCard href="/patients" icon={<Users className="h-5 w-5" />} title="Patients" count={patientCount} />
        <DashCard
          href="/tests"
          icon={<FlaskConical className="h-5 w-5" />}
          title="Active Tests"
          count={testCount}
        />
        <DashCard
          href="/orders"
          icon={<ClipboardList className="h-5 w-5" />}
          title="Orders"
          count={orderCount}
          extra={`${draftCount} draft · ${submittedCount} submitted`}
        />
      </div>

      <Card>
        <CardHeader>
          <CardTitle>About this build</CardTitle>
          <CardDescription>
            A small but production-quality clinical management MVP, built with Next.js 15 App Router,
            TypeScript, Prisma + SQLite, Tailwind + Shadcn, React Hook Form + Zod, and Vitest.
          </CardDescription>
        </CardHeader>
        <CardContent className="text-sm space-y-2">
          <p>
            <strong>Architecture.</strong> All mutations go through Server Actions; the pure domain
            layer (pricing, ready-date estimation, status policy) is framework-free and unit-tested.
            Order totals and ready dates are <em>persisted</em> on the order and <em>recomputed</em> by
            the single domain function <code>computeOrderSummary</code> every time a line is added or removed.
          </p>
          <p>
            <strong>Data integrity.</strong> Money is stored as integer cents — never floats. Every order
            line snapshots the catalog test's price, turnaround, name, and code at the moment it&apos;s added.
            Catalog price changes therefore never silently rewrite historical orders.
          </p>
          <p>
            <strong>Editability.</strong> Strictly status-gated: only <code>DRAFT</code> orders accept
            line and patient changes. All gating logic lives in <code>src/domain/order-policy.ts</code>
            and is consulted by every Server Action before mutating.
          </p>
        </CardContent>
      </Card>
    </div>
  );
}

function DashCard({
  href,
  icon,
  title,
  count,
  extra,
}: {
  href: string;
  icon: React.ReactNode;
  title: string;
  count: number;
  extra?: string;
}) {
  return (
    <Link href={href}>
      <Card className="group hover:border-primary/40 hover:shadow-md transition-all h-full">
        <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
          <p className="label-tag text-muted-foreground">{title}</p>
          <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-accent text-primary group-hover:bg-primary group-hover:text-accent transition-colors">
            {icon}
          </span>
        </CardHeader>
        <CardContent>
          <div className="text-3xl font-semibold tabular-nums text-foreground">{count}</div>
          {extra ? <p className="text-xs text-muted-foreground mt-1">{extra}</p> : null}
        </CardContent>
      </Card>
    </Link>
  );
}
