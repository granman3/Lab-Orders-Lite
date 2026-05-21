"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { removeLineAction } from "../actions";

export function RemoveLineButton({ orderId, lineId }: { orderId: string; lineId: string }) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [open, setOpen] = useState(false);
  // Last attempt's error — if the action fails we keep the dialog open so the
  // user can see why and decide whether to retry. On success the dialog closes
  // and we refresh, so this state is naturally reset.
  const [error, setError] = useState<string | undefined>();

  function confirm() {
    setError(undefined);
    startTransition(async () => {
      const result = await removeLineAction({ orderId, lineId });
      if (!result.success) {
        setError(result.formError ?? "Could not remove line.");
        return;
      }
      setOpen(false);
      router.refresh();
    });
  }

  return (
    <ConfirmDialog
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (!next) setError(undefined);
      }}
      title="Remove this test?"
      description="Remove this test from the order? The order total and estimated ready date will recompute."
      confirmLabel="Remove line"
      confirmVariant="destructive"
      pending={isPending}
      error={error}
      onConfirm={confirm}
    >
      <Button
        variant="ghost"
        size="icon"
        disabled={isPending}
        aria-label="Remove line"
      >
        <Trash2 className="h-4 w-4" />
      </Button>
    </ConfirmDialog>
  );
}
