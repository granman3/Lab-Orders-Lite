import Link from "next/link";
import { notFound } from "next/navigation";
import { getOrder } from "@/data/orders";
import { listActiveLabTests } from "@/data/tests";
import { listPatientsForSelect } from "@/data/patients";
import { PageHeader } from "@/components/page-header";
import { StatusBadge } from "@/components/status-badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { formatCents, formatDate } from "@/lib/format";
import {
  canAddLine,
  canChangePatient,
  canRemoveLine,
  canTransition,
} from "@/domain/order-policy";
import { assertOrderStatus, type OrderStatus } from "@/domain/types";
import { AddLineForm } from "./add-line-form";
import { RemoveLineButton } from "./line-actions";
import { TransitionButtons } from "./transition-buttons";
import { ChangePatientForm } from "./change-patient-form";

export const dynamic = "force-dynamic";

export default async function OrderDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const order = await getOrder(id);
  if (!order) notFound();

  // Validate the persistence -> UI seam. Prisma returns `string` for status
  // (the column is plain text, with the Zod enum as the source of truth), so
  // we narrow once via assertOrderStatus and reuse the typed value below.
  assertOrderStatus(order.status);
  const status: OrderStatus = order.status;
  // Each affordance is gated on its own policy check rather than a single
  // editable flag — this keeps the UI honest if the policy ever fans out (e.g.
  // a future status where patient is mutable but lines are locked).
  const canAdd = canAddLine(status);
  const canRemove = canRemoveLine(status);
  const canPatient = canChangePatient(status);
  const lineCount = order.lines.length;

  // Compute which transitions are available right now, using the same domain rule
  // the action will use server-side. The UI only offers what the policy permits.
  const candidateActions: { to: OrderStatus; label: string; variant: "default" | "destructive" | "secondary" }[] = [];
  const candidates = [
    { to: "SUBMITTED", label: "Submit to lab", variant: "default" },
    { to: "COMPLETED", label: "Mark completed", variant: "default" },
    { to: "CANCELLED", label: "Cancel order", variant: "destructive" },
  ] as const satisfies ReadonlyArray<{ to: OrderStatus; label: string; variant: "default" | "destructive" | "secondary" }>;
  for (const candidate of candidates) {
    if (canTransition(status, candidate.to, { lineCount }).ok) {
      candidateActions.push(candidate);
    }
  }

  const [activeTests, patients] = await Promise.all([
    canAdd ? listActiveLabTests() : Promise.resolve([]),
    canPatient ? listPatientsForSelect() : Promise.resolve([]),
  ]);

  // Don't offer a test in the picker that's already on the order.
  const usedTestIds = new Set(order.lines.map((l) => l.labTestId));
  const availableTests = activeTests.filter((t) => !usedTestIds.has(t.id));

  return (
    <div>
      <PageHeader
        title={
          <>
            Order <span className="font-mono text-base text-muted-foreground">{order.id.slice(0, 8)}</span>
          </>
        }
        description={
          <span>
            For{" "}
            <Link href={`/patients/${order.patient.id}`} className="text-foreground hover:underline">
              {order.patient.firstName} {order.patient.lastName}
            </Link>{" "}
            · Created {formatDate(order.createdAt)}
          </span>
        }
        actions={<StatusBadge status={status} />}
      />

      {/* Stat strip — the four numbers the user looks for first, lifted up out
          of the side card so they read at a glance on mobile and desktop. The
          aside still carries the canonical Summary card because the redundancy
          is worth it on a deep page like this. */}
      <div className="mb-6 grid grid-cols-2 sm:grid-cols-4 gap-px overflow-hidden rounded-xl border border-border/60 bg-border/60">
        <Stat label="Total" value={formatCents(order.totalCents)} />
        <Stat label="Lines" value={`${lineCount}`} />
        <Stat label="Ready by" value={formatDate(order.readyDate)} />
        <Stat label="Last updated" value={formatDate(order.updatedAt)} />
      </div>

      <div className="grid gap-6 lg:grid-cols-[1fr_320px] lg:items-start">
        <section>
          <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0">
              <div>
                <CardTitle>Lines</CardTitle>
                <CardDescription>
                  {canAdd
                    ? "Each line snapshots the catalog test's price and turnaround at the moment it's added."
                    : "Locked — this order is no longer editable."}
                </CardDescription>
              </div>
            </CardHeader>
            <CardContent className="space-y-4">
              {order.lines.length === 0 ? (
                <p className="text-sm text-muted-foreground">
                  No lines yet.{" "}
                  {canAdd
                    ? "Add a test below to start building this order."
                    : "This order was finalized without any lines."}
                </p>
              ) : (
                <div className="rounded-md border">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead className="w-20">Code</TableHead>
                        <TableHead>Name</TableHead>
                        <TableHead className="text-right">Price</TableHead>
                        <TableHead className="text-right">Turnaround</TableHead>
                        {canRemove ? <TableHead className="w-10" /> : null}
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {order.lines.map((l) => (
                        <TableRow key={l.id}>
                          <TableCell className="font-mono text-xs">{l.testCodeSnapshot}</TableCell>
                          <TableCell>{l.testNameSnapshot}</TableCell>
                          <TableCell className="text-right tabular-nums">
                            {formatCents(l.priceCentsSnapshot)}
                          </TableCell>
                          <TableCell className="text-right tabular-nums">
                            {l.turnaroundDaysSnapshot} day{l.turnaroundDaysSnapshot === 1 ? "" : "s"}
                          </TableCell>
                          {canRemove ? (
                            <TableCell className="text-right">
                              <RemoveLineButton orderId={order.id} lineId={l.id} />
                            </TableCell>
                          ) : null}
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
              )}

              {canAdd ? (
                <div className="pt-2">
                  {availableTests.length === 0 ? (
                    <p className="text-xs text-muted-foreground">
                      No more active tests available to add.{" "}
                      <Link href="/tests" className="text-foreground hover:underline">
                        Manage catalog
                      </Link>
                      .
                    </p>
                  ) : (
                    <AddLineForm orderId={order.id} tests={availableTests} />
                  )}
                </div>
              ) : null}
            </CardContent>
          </Card>

          {canPatient && patients.length > 1 ? (
            <Card className="mt-4">
              <CardHeader>
                <CardTitle className="text-base">Patient</CardTitle>
              </CardHeader>
              <CardContent>
                <ChangePatientForm
                  orderId={order.id}
                  currentPatientId={order.patient.id}
                  patients={patients}
                />
              </CardContent>
            </Card>
          ) : null}
        </section>

        {/* Sticky on desktop so the action buttons stay reachable while
            scrolling a long line table. self-start keeps the aside from
            stretching to match the section's height. */}
        <aside className="space-y-4 lg:sticky lg:top-6 lg:self-start">
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Summary</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3 text-sm">
              <Row label="Lines" value={`${lineCount}`} />
              <Row label="Total" value={formatCents(order.totalCents)} />
              <Row label="Ready by" value={formatDate(order.readyDate)} />
              <Row
                label="Last updated"
                value={formatDate(order.updatedAt)}
                muted
              />
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-base">Actions</CardTitle>
              <CardDescription>
                Only transitions allowed by the order policy are offered.
              </CardDescription>
            </CardHeader>
            <CardContent>
              {candidateActions.length === 0 ? (
                <p className="text-sm text-muted-foreground">
                  No actions available — this order is in a terminal state.
                </p>
              ) : (
                <TransitionButtons orderId={order.id} actions={candidateActions} />
              )}
            </CardContent>
          </Card>
        </aside>
      </div>
    </div>
  );
}

function Stat({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="bg-card px-4 py-3">
      <p className="text-xs text-muted-foreground uppercase tracking-wide">{label}</p>
      <p className="mt-1 text-lg font-medium tabular-nums">{value}</p>
    </div>
  );
}

function Row({ label, value, muted }: { label: string; value: React.ReactNode; muted?: boolean }) {
  return (
    <div className="flex justify-between">
      <span className="text-muted-foreground">{label}</span>
      <span className={muted ? "text-muted-foreground tabular-nums" : "font-medium tabular-nums"}>{value}</span>
    </div>
  );
}
