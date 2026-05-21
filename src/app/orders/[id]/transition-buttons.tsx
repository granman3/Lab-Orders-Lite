"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { transitionAction } from "../actions";
import type { OrderStatus } from "@/domain/types";

interface Action {
  to: OrderStatus;
  label: string;
  variant: "default" | "destructive" | "secondary" | "outline";
}

// Per-target confirmation copy. Every transition here is either irreversible
// (CANCELLED, COMPLETED) or significantly narrows what the user can do next
// (SUBMITTED locks lines), so we make them explicit rather than one-click.
const CONFIRM_COPY: Record<OrderStatus, { title: string; description: string; confirmLabel: string } | null> = {
  DRAFT: null, // not a destination we ever offer
  SUBMITTED: {
    title: "Submit order to lab?",
    description:
      "Once submitted, you can't add or remove tests. You'll still be able to cancel until the lab reports back.",
    confirmLabel: "Submit to lab",
  },
  COMPLETED: {
    title: "Mark this order completed?",
    description: "Completed orders are terminal and read-only.",
    confirmLabel: "Mark completed",
  },
  CANCELLED: {
    title: "Cancel this order?",
    description: "This action is permanent. The order will become read-only.",
    confirmLabel: "Cancel order",
  },
};

export function TransitionButtons({
  orderId,
  actions,
}: {
  orderId: string;
  actions: Action[];
}) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  // Which dialog is currently open, keyed by target status. Only one is open at
  // a time but tracking by key lets each button manage its own trigger state.
  const [openTarget, setOpenTarget] = useState<OrderStatus | null>(null);
  // Error from the most recent attempt, scoped to its target. Cleared when
  // either dialog closes or another transition is attempted.
  const [errors, setErrors] = useState<Partial<Record<OrderStatus, string>>>({});

  function go(to: OrderStatus) {
    setErrors((prev) => ({ ...prev, [to]: undefined }));
    startTransition(async () => {
      const result = await transitionAction({ orderId, to });
      if (!result.success) {
        setErrors((prev) => ({ ...prev, [to]: result.formError ?? "Could not change status." }));
        return;
      }
      // Close the dialog and refresh — server state is the new truth.
      setOpenTarget(null);
      router.refresh();
    });
  }

  return (
    <div className="flex flex-col items-end gap-2">
      <div className="flex flex-wrap gap-2 justify-end">
        {actions.map((a) => {
          const copy = CONFIRM_COPY[a.to];
          // Defensive: if we ever add a transition without confirm copy, fall
          // back to a plain button rather than a broken dialog.
          if (!copy) {
            return (
              <Button
                key={a.to}
                variant={a.variant}
                size="sm"
                disabled={isPending}
                onClick={() => go(a.to)}
              >
                {a.label}
              </Button>
            );
          }
          return (
            <ConfirmDialog
              key={a.to}
              open={openTarget === a.to}
              onOpenChange={(open) => {
                setOpenTarget(open ? a.to : null);
                if (!open) {
                  setErrors((prev) => ({ ...prev, [a.to]: undefined }));
                }
              }}
              title={copy.title}
              description={copy.description}
              confirmLabel={copy.confirmLabel}
              confirmVariant={a.variant === "outline" || a.variant === "secondary" ? "default" : a.variant}
              pending={isPending && openTarget === a.to}
              error={errors[a.to]}
              onConfirm={() => go(a.to)}
            >
              <Button variant={a.variant} size="sm" disabled={isPending}>
                {a.label}
              </Button>
            </ConfirmDialog>
          );
        })}
      </div>
    </div>
  );
}
