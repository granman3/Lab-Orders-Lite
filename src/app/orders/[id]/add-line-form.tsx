"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/select";
import { addLineAction } from "../actions";
import { formatCents } from "@/lib/format";

interface AvailableTest {
  id: string;
  code: string;
  name: string;
  priceCents: number;
  turnaroundDays: number;
}

export function AddLineForm({ orderId, tests }: { orderId: string; tests: AvailableTest[] }) {
  const router = useRouter();
  const [labTestId, setLabTestId] = useState("");
  const [isPending, startTransition] = useTransition();
  const [error, setError] = useState<string | undefined>();

  function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(undefined);
    if (!labTestId) {
      setError("Pick a test to add.");
      return;
    }
    startTransition(async () => {
      const result = await addLineAction({ orderId, labTestId });
      if (!result.success) {
        setError(result.formError ?? "Could not add line.");
        return;
      }
      setLabTestId("");
      router.refresh();
    });
  }

  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-2 sm:flex-row sm:items-end">
      <div className="flex-1 space-y-1">
        <label className="text-xs text-muted-foreground" htmlFor="add-line-test">Add a test</label>
        <Select id="add-line-test" value={labTestId} onChange={(e) => setLabTestId(e.target.value)}>
          <option value="">Pick a test…</option>
          {tests.map((t) => (
            <option key={t.id} value={t.id}>
              {t.code} — {t.name} ({formatCents(t.priceCents)}, {t.turnaroundDays}d)
            </option>
          ))}
        </Select>
      </div>
      <Button type="submit" disabled={isPending || tests.length === 0}>
        {isPending ? "Adding…" : "Add line"}
      </Button>
      {error ? <p className="text-sm text-destructive sm:ml-3 sm:self-center">{error}</p> : null}
    </form>
  );
}
