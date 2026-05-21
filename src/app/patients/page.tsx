import Link from "next/link";
import { Plus, Users } from "lucide-react";
import { listPatients } from "@/data/patients";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { PageHeader } from "@/components/page-header";
import { EmptyState } from "@/components/empty-state";
import { formatDate } from "@/lib/format";

export const dynamic = "force-dynamic";

export default async function PatientsPage() {
  const patients = await listPatients();

  return (
    <div>
      <PageHeader
        title="Patients"
        description="Roster of patients in the system."
        actions={
          <Button asChild>
            <Link href="/patients/new"><Plus className="h-4 w-4" />New patient</Link>
          </Button>
        }
      />

      {patients.length === 0 ? (
        <EmptyState
          icon={<Users className="h-5 w-5" />}
          title="No patients yet"
          description="Add your first patient to start creating orders."
          action={
            <Button asChild>
              <Link href="/patients/new">Add patient</Link>
            </Button>
          }
        />
      ) : (
        <div className="rounded-lg border overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Name</TableHead>
                <TableHead>Date of birth</TableHead>
                <TableHead>Contact</TableHead>
                <TableHead className="text-right">Orders</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {patients.map((p) => (
                <TableRow key={p.id}>
                  <TableCell>
                    <Link href={`/patients/${p.id}`} className="font-medium hover:underline">
                      {p.lastName}, {p.firstName}
                    </Link>
                  </TableCell>
                  <TableCell>{formatDate(p.dateOfBirth)}</TableCell>
                  <TableCell className="text-muted-foreground">
                    {p.email ?? p.phone ?? "—"}
                  </TableCell>
                  <TableCell className="text-right tabular-nums">{p._count.orders}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}
    </div>
  );
}
