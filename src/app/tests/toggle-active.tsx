"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { toggleLabTestActiveAction } from "./actions";

// `name` is optional so Stream E can wire it in incrementally. When present it
// produces a much more useful screen-reader label than just "Disable"/"Enable".
export function ToggleActiveButton({
  id,
  active,
  name,
}: {
  id: string;
  active: boolean;
  name?: string;
}) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [error, setError] = useState<string | undefined>();

  const label = active ? "Disable" : "Enable";
  const ariaLabel = name
    ? `${label} ${name}`
    : `${label} test`;

  function onClick() {
    setError(undefined);
    startTransition(async () => {
      const result = await toggleLabTestActiveAction(id, !active);
      if (!result.success) {
        setError(result.formError ?? `Could not ${label.toLowerCase()} this test.`);
        return;
      }
      router.refresh();
    });
  }

  return (
    <div className="flex flex-col items-end gap-1">
      <Button
        size="sm"
        variant="ghost"
        disabled={isPending}
        aria-label={ariaLabel}
        onClick={onClick}
      >
        {isPending ? "…" : label}
      </Button>
      {error ? (
        <p className="text-xs text-destructive" role="alert">
          {error}
        </p>
      ) : null}
    </div>
  );
}
