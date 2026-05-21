"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { transitionAction } from "../actions";
import type { OrderStatus } from "@/domain/types";

interface Action {
  to: OrderStatus;
  label: string;
  variant: "default" | "destructive" | "secondary" | "outline";
}

export function TransitionButtons({
  orderId,
  actions,
}: {
  orderId: string;
  actions: Action[];
}) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [error, setError] = useState<string | undefined>();

  function go(to: OrderStatus) {
    setError(undefined);
    startTransition(async () => {
      const result = await transitionAction({ orderId, to });
      if (!result.success) {
        setError(result.formError ?? "Could not change status.");
        return;
      }
      router.refresh();
    });
  }

  return (
    <div className="flex flex-col items-end gap-2">
      <div className="flex flex-wrap gap-2 justify-end">
        {actions.map((a) => (
          <Button
            key={a.to}
            variant={a.variant}
            size="sm"
            disabled={isPending}
            onClick={() => go(a.to)}
          >
            {a.label}
          </Button>
        ))}
      </div>
      {error ? <p className="text-sm text-destructive">{error}</p> : null}
    </div>
  );
}
