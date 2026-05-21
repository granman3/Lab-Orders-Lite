"use client";

import { useTransition } from "react";
import { Button } from "@/components/ui/button";
import { toggleLabTestActiveAction } from "./actions";

export function ToggleActiveButton({ id, active }: { id: string; active: boolean }) {
  const [isPending, startTransition] = useTransition();
  return (
    <Button
      size="sm"
      variant="ghost"
      disabled={isPending}
      onClick={() => startTransition(() => toggleLabTestActiveAction(id, !active).then(() => {}))}
    >
      {active ? "Disable" : "Enable"}
    </Button>
  );
}
