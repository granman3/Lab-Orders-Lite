import Link from "next/link";
import { notFound } from "next/navigation";
import { getPatient } from "@/data/patients";
import { PageHeader } from "@/components/page-header";
import { PatientForm } from "../patient-form";
import { updatePatientAction } from "../actions";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { StatusBadge } from "@/components/status-badge";
import { formatCents, formatDate, toDateInputValue } from "@/lib/format";
import { assertOrderStatus } from "@/domain/types";

export const dynamic = "force-dynamic";

export default async function PatientDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const patient = await getPatient(id);
  if (!patient) notFound();

  const updateBound = updatePatientAction.bind(null, patient.id);

  return (
    <div>
      <PageHeader
        title={`${patient.firstName} ${patient.lastName}`}
        description={`Born ${formatDate(patient.dateOfBirth)}`}
      />

      <div className="grid gap-8 lg:grid-cols-[1fr_1fr]">
        <section>
          <h2 className="text-sm font-medium text-muted-foreground mb-3">Edit details</h2>
          <PatientForm
            defaultValues={{
              firstName: patient.firstName,
              lastName: patient.lastName,
              dateOfBirth: toDateInputValue(patient.dateOfBirth),
              email: patient.email ?? "",
              phone: patient.phone ?? "",
            }}
            submitLabel="Save changes"
            action={updateBound}
          />
        </section>

        <section>
          <h2 className="text-sm font-medium text-muted-foreground mb-3">Orders</h2>
          {patient.orders.length === 0 ? (
            <Card>
              <CardContent className="py-6 text-sm text-muted-foreground text-center">
                No orders yet.{" "}
                <Link
                  className="text-foreground hover:underline"
                  href={`/orders/new?patientId=${patient.id}`}
                >
                  Create one
                </Link>
                .
              </CardContent>
            </Card>
          ) : (
            <ul className="space-y-2">
              {patient.orders.map((o) => {
                // Validate the persistence -> UI seam. Prisma returns `string`
                // for status; assertOrderStatus narrows it to OrderStatus.
                assertOrderStatus(o.status);
                return (
                <li key={o.id}>
                  <Link href={`/orders/${o.id}`} className="block">
                    <Card className="hover:bg-accent/40 transition-colors">
                      <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                        <CardTitle className="text-sm">
                          Order from {formatDate(o.createdAt)}
                        </CardTitle>
                        <StatusBadge status={o.status} />
                      </CardHeader>
                      <CardContent className="text-sm text-muted-foreground flex justify-between">
                        <span>{o._count.lines} line{o._count.lines === 1 ? "" : "s"}</span>
                        <span className="tabular-nums">{formatCents(o.totalCents)}</span>
                      </CardContent>
                    </Card>
                  </Link>
                </li>
                );
              })}
            </ul>
          )}
          <div className="mt-4">
            <Button asChild variant="outline" size="sm">
              <Link href={`/orders/new?patientId=${patient.id}`}>New order for this patient</Link>
            </Button>
          </div>
        </section>
      </div>
    </div>
  );
}
