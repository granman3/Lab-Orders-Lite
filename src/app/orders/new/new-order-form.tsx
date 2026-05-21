"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import { createDraftOrderAction } from "../actions";

interface Patient {
  id: string;
  firstName: string;
  lastName: string;
}

export function NewOrderForm({ patients }: { patients: Patient[] }) {
  const router = useRouter();
  const search = useSearchParams();
  const presetId = search.get("patientId") ?? "";

  const [patientId, setPatientId] = useState(presetId);
  const [error, setError] = useState<string | undefined>();
  const [isPending, startTransition] = useTransition();

  function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(undefined);
    if (!patientId) {
      setError("Pick a patient.");
      return;
    }
    startTransition(async () => {
      const result = await createDraftOrderAction({ patientId });
      if (!result.success) {
        setError(result.formError ?? "Could not create order.");
        return;
      }
      router.push(`/orders/${result.data.id}`);
    });
  }

  return (
    <form onSubmit={onSubmit} className="space-y-5 max-w-lg">
      <div className="space-y-1.5">
        <Label htmlFor="patient">Patient</Label>
        <Select
          id="patient"
          value={patientId}
          onChange={(e) => setPatientId(e.target.value)}
          autoFocus
        >
          <option value="">Select a patient…</option>
          {patients.map((p) => (
            <option key={p.id} value={p.id}>
              {p.lastName}, {p.firstName}
            </option>
          ))}
        </Select>
      </div>

      {error ? <p className="text-sm text-destructive">{error}</p> : null}

      <div className="flex gap-2">
        <Button type="submit" disabled={isPending}>
          {isPending ? "Creating…" : "Create draft order"}
        </Button>
        <Button type="button" variant="outline" onClick={() => router.back()} disabled={isPending}>
          Cancel
        </Button>
      </div>
      <p className="text-xs text-muted-foreground">
        Orders are always created in <code>DRAFT</code>. Lines are added on the next screen.
      </p>
    </form>
  );
}
