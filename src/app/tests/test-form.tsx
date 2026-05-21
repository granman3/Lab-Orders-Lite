"use client";

import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useState, useTransition } from "react";
import { labTestSchema, type LabTestInput } from "@/schemas/test";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { ActionResult } from "@/lib/action-result";

interface TestFormProps {
  action: (input: LabTestInput) => Promise<ActionResult<{ id: string }>>;
}

export function TestForm({ action }: TestFormProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [formError, setFormError] = useState<string | undefined>();

  const form = useForm<LabTestInput>({
    resolver: zodResolver(labTestSchema),
    defaultValues: { code: "", name: "", priceDollars: "", turnaroundDays: 1, active: true },
  });

  function onSubmit(values: LabTestInput) {
    setFormError(undefined);
    startTransition(async () => {
      const result = await action(values);
      if (!result.success) {
        setFormError(result.formError ?? "Could not save test.");
        if (result.fieldErrors) {
          for (const [field, messages] of Object.entries(result.fieldErrors)) {
            form.setError(field as keyof LabTestInput, { type: "server", message: messages[0] });
          }
        }
        return;
      }
      router.push("/tests");
    });
  }

  return (
    <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-5 max-w-lg">
      <div className="grid grid-cols-1 sm:grid-cols-[1fr_2fr] gap-4">
        <Field label="Code" error={form.formState.errors.code?.message}>
          <Input placeholder="e.g. CBC" {...form.register("code")} className="uppercase" />
        </Field>
        <Field label="Name" error={form.formState.errors.name?.message}>
          <Input placeholder="e.g. Complete Blood Count" {...form.register("name")} />
        </Field>
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <Field label="Price (USD)" error={form.formState.errors.priceDollars?.message}>
          <Input placeholder="25.00" {...form.register("priceDollars")} inputMode="decimal" />
        </Field>
        <Field label="Turnaround (days)" error={form.formState.errors.turnaroundDays?.message}>
          <Input type="number" min={0} step={1} {...form.register("turnaroundDays")} />
        </Field>
      </div>
      <label className="flex items-center gap-2 text-sm">
        <input type="checkbox" {...form.register("active")} className="h-4 w-4" defaultChecked />
        Active (show in the order line picker)
      </label>

      {formError ? <p className="text-sm text-destructive">{formError}</p> : null}

      <div className="flex gap-2">
        <Button type="submit" disabled={isPending}>{isPending ? "Saving…" : "Create test"}</Button>
        <Button type="button" variant="outline" onClick={() => router.back()} disabled={isPending}>
          Cancel
        </Button>
      </div>
    </form>
  );
}

function Field({
  label,
  error,
  children,
}: {
  label: string;
  error?: string;
  children: React.ReactNode;
}) {
  return (
    <div className="space-y-1.5">
      <Label>{label}</Label>
      {children}
      {error ? <p className="text-sm text-destructive">{error}</p> : null}
    </div>
  );
}
