import { Badge } from "@/components/ui/badge";
import type { OrderStatus } from "@/domain/types";

const VARIANT_BY_STATUS: Record<OrderStatus, "draft" | "submitted" | "completed" | "cancelled"> = {
  DRAFT: "draft",
  SUBMITTED: "submitted",
  COMPLETED: "completed",
  CANCELLED: "cancelled",
};

export function StatusBadge({ status }: { status: OrderStatus | string }) {
  const variant = VARIANT_BY_STATUS[status as OrderStatus] ?? "outline";
  return <Badge variant={variant}>{status}</Badge>;
}
