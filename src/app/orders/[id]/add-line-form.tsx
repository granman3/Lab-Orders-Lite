"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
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
  // Field-level error for the labTestId field — surfaced when the server
  // returns Zod-style fieldErrors (e.g. invalid id format from a stale select).
  const [fieldError, setFieldError] = useState<string | undefined>();

  function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(undefined);
    setFieldError(undefined);
    if (!labTestId) {
      setFieldError("Pick a test to add.");
      return;
    }
    startTransition(async () => {
      const result = await addLineAction({ orderId, labTestId });
      if (!result.success) {
        if (result.fieldErrors?.labTestId?.[0]) {
          setFieldError(result.fieldErrors.labTestId[0]);
        }
        // Show a form-level error too unless we already have a field-level one
        // explaining the problem more precisely.
        if (result.formError || !result.fieldErrors?.labTestId) {
          setError(result.formError ?? "Could not add line.");
        }
        return;
      }
      setLabTestId("");
      router.refresh();
    });
  }

  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-2 sm:flex-row sm:items-end">
      <div className="flex-1 space-y-1.5">
        <Label htmlFor="add-line-test" className="text-xs text-muted-foreground">Add a test</Label>
        <Select id="add-line-test" value={labTestId} onChange={(e) => setLabTestId(e.target.value)}>
          <option value="">Pick a test…</option>
          {tests.map((t) => (
            <option key={t.id} value={t.id}>
              {t.code} — {t.name} ({formatCents(t.priceCents)}, {t.turnaroundDays}d)
            </option>
          ))}
        </Select>
        {fieldError ? <p className="text-sm text-destructive">{fieldError}</p> : null}
      </div>
      <Button type="submit" disabled={isPending || tests.length === 0}>
        {isPending ? "Adding…" : "Add line"}
      </Button>
      {error ? <p className="text-sm text-destructive sm:ml-3 sm:self-center">{error}</p> : null}
    </form>
  );
}
