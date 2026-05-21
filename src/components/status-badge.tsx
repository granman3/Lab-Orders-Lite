import { Badge } from "@/components/ui/badge";
import type { OrderStatus } from "@/domain/types";

const VARIANT_BY_STATUS: Record<OrderStatus, "draft" | "submitted" | "completed" | "cancelled"> = {
  DRAFT: "draft",
  SUBMITTED: "submitted",
  COMPLETED: "completed",
  CANCELLED: "cancelled",
};

// Humanized label — the DB-shouty SCREAMING_CASE was bleeding into the UI. The
// Badge component already applies uppercase + tracking, so a "Draft" string
// renders visually identical to "DRAFT" but reads cleaner in tooltips, screen
// readers, and any place we ever drop the badge styling.
const LABEL_BY_STATUS: Record<OrderStatus, string> = {
  DRAFT: "Draft",
  SUBMITTED: "Submitted",
  COMPLETED: "Completed",
  CANCELLED: "Cancelled",
};

export function StatusBadge({ status }: { status: OrderStatus }) {
  return <Badge variant={VARIANT_BY_STATUS[status]}>{LABEL_BY_STATUS[status]}</Badge>;
}
