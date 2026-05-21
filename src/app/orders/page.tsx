import Link from "next/link";
import { Plus } from "lucide-react";
import { listOrders } from "@/data/orders";
import { Button } from "@/components/ui/button";
import { PageHeader } from "@/components/page-header";
import { EmptyState } from "@/components/empty-state";
import { assertOrderStatus } from "@/domain/types";
import { OrdersKanban, type OrderCard } from "./orders-kanban";

export const dynamic = "force-dynamic";

interface OrdersPageProps {
  searchParams: Promise<{ patientId?: string }>;
}

export default async function OrdersPage({ searchParams }: OrdersPageProps) {
  const sp = await searchParams;
  // ?patientId= still works for deep-links from patient pages, but isn't
  // surfaced in UI — the kanban has its own search bar now.
  const patientId = sp.patientId || undefined;

  const orders = await listOrders({ patientId });

  // Marshal to a fully serializable shape — Dates become ISO strings so the
  // client component doesn't have to think about hydration mismatches.
  // Validate the persistence -> UI seam: Prisma returns `string` for status
  // (the column is plain text, with the Zod enum as the source of truth), so
  // we narrow each row through assertOrderStatus rather than an unsafe cast.
  const cards: OrderCard[] = orders.map((o) => {
    assertOrderStatus(o.status);
    return {
      id: o.id,
      status: o.status,
      patientFirstName: o.patient.firstName,
      patientLastName: o.patient.lastName,
      totalCents: o.totalCents,
      lineCount: o._count.lines,
      readyDate: o.readyDate ? o.readyDate.toISOString() : null,
      createdAt: o.createdAt.toISOString(),
    };
  });

  return (
    <div>
      <PageHeader
        eyebrow="Pipeline"
        title="Orders"
        description="Drag a card between columns to change its status. Every move runs through the order policy — illegal transitions (like submitting an empty draft) are rejected and the card snaps back."
        actions={
          <Button asChild>
            <Link href="/orders/new"><Plus className="h-4 w-4" />New order</Link>
          </Button>
        }
      />

      {patientId ? (
        <p className="mb-4 text-xs text-muted-foreground">
          Filtered to one patient via URL.{" "}
          <Link href="/orders" className="text-foreground hover:underline">
            Show all
          </Link>
        </p>
      ) : null}

      {cards.length === 0 ? (
        <EmptyState
          title="No orders match this filter"
          description={
            patientId
              ? "Try clearing the patient filter or create a new order."
              : "Create a draft order to get started."
          }
          action={
            <Button asChild>
              <Link href="/orders/new">New order</Link>
            </Button>
          }
        />
      ) : (
        <OrdersKanban initial={cards} />
      )}
    </div>
  );
}
