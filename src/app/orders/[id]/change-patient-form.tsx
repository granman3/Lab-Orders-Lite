"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import { changePatientAction } from "../actions";

interface Patient {
  id: string;
  firstName: string;
  lastName: string;
}

export function ChangePatientForm({
  orderId,
  currentPatientId,
  patients,
}: {
  orderId: string;
  currentPatientId: string;
  patients: Patient[];
}) {
  const router = useRouter();
  const [patientId, setPatientId] = useState(currentPatientId);
  const [isPending, startTransition] = useTransition();
  const [error, setError] = useState<string | undefined>();
  const [fieldError, setFieldError] = useState<string | undefined>();

  function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(undefined);
    setFieldError(undefined);
    if (patientId === currentPatientId) return;
    startTransition(async () => {
      const result = await changePatientAction({ orderId, patientId });
      if (!result.success) {
        if (result.fieldErrors?.patientId?.[0]) {
          setFieldError(result.fieldErrors.patientId[0]);
        }
        if (result.formError || !result.fieldErrors?.patientId) {
          setError(result.formError ?? "Could not change patient.");
        }
        return;
      }
      router.refresh();
    });
  }

  return (
    <form onSubmit={onSubmit} className="flex flex-col sm:flex-row gap-2 sm:items-end">
      <div className="flex-1 space-y-1.5">
        <Label htmlFor="change-patient" className="text-xs text-muted-foreground">Change patient</Label>
        <Select id="change-patient" value={patientId} onChange={(e) => setPatientId(e.target.value)}>
          {patients.map((p) => (
            <option key={p.id} value={p.id}>
              {p.lastName}, {p.firstName}
            </option>
          ))}
        </Select>
        {fieldError ? <p className="text-sm text-destructive">{fieldError}</p> : null}
      </div>
      <Button type="submit" variant="outline" disabled={isPending || patientId === currentPatientId}>
        {isPending ? "Saving…" : "Update"}
      </Button>
      {error ? <p className="text-sm text-destructive sm:ml-3 sm:self-center">{error}</p> : null}
    </form>
  );
}
