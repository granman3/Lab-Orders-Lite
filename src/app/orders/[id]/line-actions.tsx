"use client";

import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { removeLineAction } from "../actions";

export function RemoveLineButton({ orderId, lineId }: { orderId: string; lineId: string }) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();

  return (
    <Button
      variant="ghost"
      size="icon"
      disabled={isPending}
      aria-label="Remove line"
      onClick={() =>
        startTransition(async () => {
          await removeLineAction({ orderId, lineId });
          router.refresh();
        })
      }
    >
      <Trash2 className="h-4 w-4" />
    </Button>
  );
}
