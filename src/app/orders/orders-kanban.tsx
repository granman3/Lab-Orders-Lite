"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState, useTransition, type DragEvent, type KeyboardEvent } from "react";
import { GripVertical, Search, X } from "lucide-react";
import { StatusBadge } from "@/components/status-badge";
import { Input } from "@/components/ui/input";
import { formatCents, formatDate } from "@/lib/format";
import { ORDER_STATUSES, type OrderStatus } from "@/domain/types";
import { canTransition } from "@/domain/order-policy";
import { cn } from "@/lib/utils";
import { transitionAction } from "./actions";

// Card payload is fully serializable — server passes plain strings, not Date
// objects, across the server/client boundary.
export interface OrderCard {
  id: string;
  status: OrderStatus;
  patientFirstName: string;
  patientLastName: string;
  totalCents: number;
  lineCount: number;
  readyDate: string | null;
  createdAt: string;
}

const COLUMN_LABEL: Record<OrderStatus, string> = {
  DRAFT: "Draft",
  SUBMITTED: "Submitted",
  COMPLETED: "Completed",
  CANCELLED: "Cancelled",
};

// Each column gets a very light brand tint so the board reads as a status
// spectrum without competing with the StatusBadge for attention. The badge in
// the column header carries the saturated color; the column background just
// hints at it.
const COLUMN_TONE: Record<OrderStatus, string> = {
  DRAFT: "bg-accent/10 border-accent/30",
  SUBMITTED: "bg-accent-soft/30 border-accent-soft",
  COMPLETED: "bg-success/5 border-success/15",
  CANCELLED: "bg-pink/15 border-pink/40",
};

const COLUMN_BLURB: Record<OrderStatus, string> = {
  DRAFT: "Editable. Add lines, then submit.",
  SUBMITTED: "With the lab. Locked from edits.",
  COMPLETED: "Terminal. Read-only.",
  CANCELLED: "Terminal. Read-only.",
};

export function OrdersKanban({ initial }: { initial: OrderCard[] }) {
  const router = useRouter();
  const [orders, setOrders] = useState<OrderCard[]>(initial);
  const [hoverColumn, setHoverColumn] = useState<OrderStatus | null>(null);
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [, startTransition] = useTransition();

  // Re-sync with the server's truth whenever the parent passes new data
  // (e.g., after navigating back to the page or a router.refresh).
  useEffect(() => setOrders(initial), [initial]);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 3500);
    return () => clearTimeout(t);
  }, [toast]);

  // Case-insensitive substring match across patient name + order id prefix —
  // enough to find an order without a separate filter UI.
  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return orders;
    return orders.filter((o) => {
      const name = `${o.patientFirstName} ${o.patientLastName}`.toLowerCase();
      return name.includes(q) || o.id.toLowerCase().startsWith(q);
    });
  }, [orders, query]);

  const byStatus = ORDER_STATUSES.reduce<Record<OrderStatus, OrderCard[]>>(
    (acc, s) => {
      acc[s] = filtered.filter((o) => o.status === s);
      return acc;
    },
    { DRAFT: [], SUBMITTED: [], COMPLETED: [], CANCELLED: [] },
  );

  function onCardDragStart(e: DragEvent<HTMLDivElement>, id: string) {
    e.dataTransfer.setData("text/order-id", id);
    e.dataTransfer.effectAllowed = "move";
    setDraggingId(id);
  }

  function onCardDragEnd() {
    setDraggingId(null);
    setHoverColumn(null);
  }

  function onColumnDragOver(e: DragEvent<HTMLDivElement>, status: OrderStatus) {
    e.preventDefault();
    e.dataTransfer.dropEffect = "move";
    setHoverColumn(status);
  }

  function onColumnDrop(e: DragEvent<HTMLDivElement>, target: OrderStatus) {
    e.preventDefault();
    setHoverColumn(null);

    const id = e.dataTransfer.getData("text/order-id");
    const order = orders.find((o) => o.id === id);
    setDraggingId(null);
    if (!order || order.status === target) return;

    // Pre-flight the same domain check the Server Action will run. Catches
    // illegal transitions (e.g. DRAFT→COMPLETED, SUBMITTED→DRAFT, submitting
    // an empty draft) before we even hit the server.
    const check = canTransition(order.status, target, { lineCount: order.lineCount });
    if (!check.ok) {
      setToast(check.reason);
      return;
    }

    // Optimistic move — snap the card to the target column immediately, then
    // reconcile with the server. If the action fails, snap back.
    const prev = orders;
    setOrders(orders.map((o) => (o.id === id ? { ...o, status: target } : o)));

    startTransition(async () => {
      const result = await transitionAction({ orderId: id, to: target });
      if (!result.success) {
        setOrders(prev);
        setToast(result.formError ?? "Could not update status.");
        return;
      }
      router.refresh();
    });
  }

  return (
    <>
      <div className="flex flex-wrap items-center gap-3 mb-5">
        <div className="relative flex-1 min-w-[240px] max-w-md">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground pointer-events-none" />
          <Input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search by patient name or order id…"
            aria-label="Search orders"
            className="pl-9 pr-9 bg-card"
          />
          {query ? (
            <button
              type="button"
              onClick={() => setQuery("")}
              aria-label="Clear search"
              className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-1 text-muted-foreground hover:text-foreground hover:bg-muted transition-colors"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          ) : null}
        </div>
        {query.trim() ? (
          <p className="text-xs text-muted-foreground tabular-nums">
            {filtered.length} of {orders.length} {orders.length === 1 ? "order" : "orders"}
          </p>
        ) : null}
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
        {ORDER_STATUSES.map((status) => {
          const cards = byStatus[status];
          const isHover = hoverColumn === status;
          return (
            <div
              key={status}
              onDragOver={(e) => onColumnDragOver(e, status)}
              onDragLeave={() => setHoverColumn(null)}
              onDrop={(e) => onColumnDrop(e, status)}
              className={cn(
                "rounded-xl border p-3 min-h-[360px] transition-all",
                COLUMN_TONE[status],
                isHover ? "ring-2 ring-primary/30 shadow-card" : "",
              )}
              aria-label={`${COLUMN_LABEL[status]} column, ${cards.length} ${cards.length === 1 ? "order" : "orders"}`}
            >
              <div className="flex items-center justify-between px-1 pt-1 pb-3">
                <div className="flex items-center gap-2">
                  <StatusBadge status={status} />
                  <span className="text-xs text-muted-foreground tabular-nums">{cards.length}</span>
                </div>
              </div>
              <p className="px-1 pb-3 text-[11px] text-muted-foreground/80 leading-snug">
                {COLUMN_BLURB[status]}
              </p>

              <div className="space-y-2">
                {cards.length === 0 ? (
                  <div className="rounded-lg border border-dashed border-foreground/10 py-8 text-center text-xs text-muted-foreground/70">
                    {isHover
                      ? "Drop to move here"
                      : query.trim()
                        ? "No matches"
                        : "No orders"}
                  </div>
                ) : (
                  cards.map((o) => (
                    <KanbanCard
                      key={o.id}
                      order={o}
                      dragging={draggingId === o.id}
                      onDragStart={onCardDragStart}
                      onDragEnd={onCardDragEnd}
                    />
                  ))
                )}
              </div>
            </div>
          );
        })}
      </div>

      {toast ? (
        <div
          role="status"
          className="fixed bottom-6 left-1/2 -translate-x-1/2 z-50 max-w-md rounded-full px-4 py-2 text-sm bg-primary text-primary-foreground shadow-lg"
        >
          {toast}
        </div>
      ) : null}
    </>
  );
}

interface KanbanCardProps {
  order: OrderCard;
  dragging: boolean;
  onDragStart: (e: DragEvent<HTMLDivElement>, id: string) => void;
  onDragEnd: () => void;
}

// A11y choice: the card is focusable (tabIndex 0, role=button) and Enter/Space
// navigates to the order detail page. Drag-and-drop is the power-user shortcut
// for keyboard-equivalent moves between columns; the detail page exposes the
// full transition controls — including confirmation dialogs — so keyboard
// users have feature parity, just one click further. We keep the inner <Link>
// for mouse users (still works, propagation-friendly) but the card-level
// keyboard handler is the canonical accessible entry point.
function KanbanCard({ order, dragging, onDragStart, onDragEnd }: KanbanCardProps) {
  const router = useRouter();

  function onKeyDown(e: KeyboardEvent<HTMLDivElement>) {
    if (e.key === "Enter" || e.key === " ") {
      // Don't intercept keys aimed at the inner anchor (which handles its own
      // Enter), but for the card itself, treat space/enter as activation.
      if (e.currentTarget === e.target) {
        e.preventDefault();
        router.push(`/orders/${order.id}`);
      }
    }
  }

  const ariaLabel = `Order for ${order.patientFirstName} ${order.patientLastName}, status ${COLUMN_LABEL[order.status]}, ${order.lineCount} ${order.lineCount === 1 ? "line" : "lines"}, total ${formatCents(order.totalCents)}. Press Enter to open.`;

  return (
    <div
      draggable
      role="button"
      tabIndex={0}
      aria-label={ariaLabel}
      onKeyDown={onKeyDown}
      onDragStart={(e) => onDragStart(e, order.id)}
      onDragEnd={onDragEnd}
      className={cn(
        "group rounded-lg border border-border/60 bg-card shadow-card p-3 cursor-grab active:cursor-grabbing transition-all hover:-translate-y-0.5 hover:shadow-md",
        "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2",
        dragging ? "opacity-40" : "",
      )}
    >
      <div className="flex items-start justify-between gap-2">
        <Link
          href={`/orders/${order.id}`}
          // The card handles activation; the inner link is for mouse users who
          // click directly on the name. We stop the click from also firing a
          // synthetic card activation by keeping the handler at the card root
          // bound only to keyboard.
          className="font-medium text-sm leading-tight hover:underline line-clamp-1"
        >
          {order.patientLastName}, {order.patientFirstName}
        </Link>
        <GripVertical className="h-4 w-4 text-muted-foreground/40 shrink-0 opacity-0 group-hover:opacity-100 transition-opacity" aria-hidden="true" />
      </div>
      <p className="text-[11px] text-muted-foreground mt-0.5">
        {formatDate(order.createdAt)}
      </p>

      <div className="flex items-center justify-between mt-3 text-xs">
        <span className="text-muted-foreground tabular-nums">
          {order.lineCount} line{order.lineCount === 1 ? "" : "s"}
        </span>
        <span className="font-medium tabular-nums">{formatCents(order.totalCents)}</span>
      </div>
      {order.readyDate ? (
        <p className="text-[11px] text-muted-foreground mt-1.5">
          Ready by {formatDate(order.readyDate)}
        </p>
      ) : null}
    </div>
  );
}
