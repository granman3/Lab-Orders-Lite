import { listPatientsForSelect } from "@/data/patients";
import { PageHeader } from "@/components/page-header";
import { EmptyState } from "@/components/empty-state";
import { Button } from "@/components/ui/button";
import Link from "next/link";
import { NewOrderForm } from "./new-order-form";

export const dynamic = "force-dynamic";

export default async function NewOrderPage() {
  const patients = await listPatientsForSelect();

  return (
    <div>
      <PageHeader title="New order" description="Start a draft order for a patient." />
      {patients.length === 0 ? (
        <EmptyState
          title="You need a patient first"
          description="Orders must belong to a patient. Add one to continue."
          action={<Button asChild><Link href="/patients/new">Add patient</Link></Button>}
        />
      ) : (
        <NewOrderForm patients={patients} />
      )}
    </div>
  );
}
