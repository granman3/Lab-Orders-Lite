import Link from "next/link";
import { Activity, ClipboardList, FlaskConical, Plus, Users } from "lucide-react";
import { prisma } from "@/lib/prisma";
import { getDashboardCounts } from "@/data/dashboard";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { PageHeader } from "@/components/page-header";
import { EmptyState } from "@/components/empty-state";
import { StatusBadge } from "@/components/status-badge";
import { formatCents, formatDate } from "@/lib/format";
import { assertOrderStatus } from "@/domain/types";

export const dynamic = "force-dynamic";

export default async function DashboardPage() {
  const counts = await getDashboardCounts();

  // TODO: lift into data layer (`listRecentOrders`) once Stream C's data-layer
  // edits land. Inlined here to keep the dashboard self-contained for one read.
  const recentOrders = await prisma.order.findMany({
    orderBy: { updatedAt: "desc" },
    take: 5,
    include: { patient: true },
  });

  return (
    <div>
      <PageHeader
        eyebrow="Dashboard"
        title="Lab Orders Lite"
        description="Patients, the lab test catalog, and the orders pipeline — at a glance."
        actions={
          <Button asChild>
            <Link href="/orders/new"><Plus className="h-4 w-4" />New order</Link>
          </Button>
        }
      />

      <section aria-label="Counts" className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4 mb-8">
        <DashCard
          href="/patients"
          icon={<Users className="h-5 w-5" />}
          title="Patients"
          count={counts.patients}
        />
        <DashCard
          href="/tests"
          icon={<FlaskConical className="h-5 w-5" />}
          title="Active tests"
          count={counts.activeTests}
        />
        <DashCard
          href="/orders"
          icon={<ClipboardList className="h-5 w-5" />}
          title="Draft orders"
          count={counts.draftOrders}
          extra="Awaiting lines or submission"
        />
        <DashCard
          href="/orders"
          icon={<Activity className="h-5 w-5" />}
          title="In flight"
          count={counts.submittedOrders}
          extra={`${counts.totalOrders} total orders`}
        />
      </section>

      <section aria-label="Quick actions" className="mb-10">
        <p className="label-tag text-muted-foreground mb-3">Quick actions</p>
        <div className="flex flex-wrap gap-2">
          <Button asChild variant="outline" size="sm">
            <Link href="/patients/new"><Plus className="h-4 w-4" />New patient</Link>
          </Button>
          <Button asChild variant="outline" size="sm">
            <Link href="/tests/new"><Plus className="h-4 w-4" />New test</Link>
          </Button>
          <Button asChild variant="outline" size="sm">
            <Link href="/orders/new"><Plus className="h-4 w-4" />New order</Link>
          </Button>
        </div>
      </section>

      <section aria-label="Recent activity" className="mb-10">
        <div className="flex items-end justify-between mb-3">
          <div>
            <p className="label-tag text-muted-foreground">Recent activity</p>
            <h2 className="font-display text-2xl font-medium tracking-tight">Latest orders</h2>
          </div>
          <Link
            href="/orders"
            className="text-sm text-muted-foreground hover:text-foreground hover:underline"
          >
            View all
          </Link>
        </div>

        {recentOrders.length === 0 ? (
          <EmptyState
            icon={<ClipboardList className="h-5 w-5" />}
            title="No orders yet"
            description="Once orders are created they'll show up here, sorted by most recent activity."
            action={
              <Button asChild>
                <Link href="/orders/new">Create the first order</Link>
              </Button>
            }
          />
        ) : (
          <ul className="rounded-lg border divide-y divide-border/60 bg-card">
            {recentOrders.map((o) => {
              // Validate at the persistence -> UI seam. Prisma now returns `string`
              // for status (the column is plain text, with the Zod enum as the
              // source of truth); this narrows it to OrderStatus or throws loudly
              // if the DB ever drifts.
              assertOrderStatus(o.status);
              return (
              <li key={o.id}>
                <Link
                  href={`/orders/${o.id}`}
                  className="grid grid-cols-[1fr_auto] items-center gap-3 px-4 py-3 transition-colors hover:bg-accent/40 sm:grid-cols-[1.5fr_auto_auto_auto]"
                >
                  <div className="min-w-0">
                    <p className="font-medium truncate">
                      {o.patient.lastName}, {o.patient.firstName}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      Updated {formatDate(o.updatedAt)}
                    </p>
                  </div>
                  <StatusBadge status={o.status} />
                  <span className="hidden sm:inline tabular-nums text-sm text-muted-foreground">
                    {formatCents(o.totalCents)}
                  </span>
                  <span className="hidden sm:inline text-xs text-muted-foreground">
                    {formatDate(o.createdAt)}
                  </span>
                </Link>
              </li>
              );
            })}
          </ul>
        )}
      </section>

      <details className="group rounded-lg border bg-card/50 px-5 py-4 text-sm">
        <summary className="cursor-pointer font-medium text-foreground/80 list-none flex items-center justify-between">
          About this build
          <span className="text-muted-foreground text-xs transition-transform group-open:rotate-180">▾</span>
        </summary>
        <ul className="mt-3 space-y-2 text-muted-foreground list-disc pl-5">
          <li>
            All mutations route through Server Actions; the pure domain layer
            (pricing, ready-date estimation, status policy) is framework-free and unit-tested.
          </li>
          <li>
            Money is stored as integer cents — never floats. Order lines snapshot the
            catalog test&apos;s price, turnaround, name, and code so catalog edits never
            rewrite historical orders.
          </li>
          <li>
            Editability is strictly status-gated: only <code>DRAFT</code> orders accept
            line and patient changes. Gating lives in <code>src/domain/order-policy.ts</code>.
          </li>
          <li>
            Next.js 15 App Router, TypeScript, Prisma + SQLite, Tailwind + Shadcn,
            React Hook Form + Zod, Vitest.
          </li>
        </ul>
      </details>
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
