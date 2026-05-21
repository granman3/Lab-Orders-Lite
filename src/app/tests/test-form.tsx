"use client";

import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useState, useTransition } from "react";
import { labTestSchema, type LabTestInput } from "@/schemas/test";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Field } from "@/components/form-field";
import type { ActionResult } from "@/lib/action-result";

interface TestFormProps {
  action: (input: LabTestInput) => Promise<ActionResult<{ id: string }>>;
  defaultValues?: Partial<LabTestInput>;
}

export function TestForm({ action, defaultValues }: TestFormProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [formError, setFormError] = useState<string | undefined>();

  // Only autofocus on create — edit pages should keep page header visible.
  const firstFieldAutoFocus = !defaultValues;

  const form = useForm<LabTestInput>({
    resolver: zodResolver(labTestSchema),
    defaultValues: {
      code: defaultValues?.code ?? "",
      name: defaultValues?.name ?? "",
      priceDollars: defaultValues?.priceDollars ?? "",
      turnaroundDays: defaultValues?.turnaroundDays ?? 1,
      active: defaultValues?.active ?? true,
    },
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

  // Code field is uppercase by both styling AND value — the styling alone left
  // lowercase characters in the form state, which the Zod regex then rejected
  // with a confusing "must be uppercase" error even though the input *looked*
  // uppercase. setValueAs normalizes on every keystroke.
  const codeRegister = form.register("code", {
    setValueAs: (v: unknown) => (typeof v === "string" ? v.toUpperCase() : v),
  });

  return (
    <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-5 max-w-lg">
      <div className="grid grid-cols-1 sm:grid-cols-[1fr_2fr] gap-4">
        <Field label="Code" required error={form.formState.errors.code?.message}>
          <Input
            placeholder="e.g. CBC"
            {...codeRegister}
            className="uppercase"
            autoFocus={firstFieldAutoFocus}
          />
        </Field>
        <Field label="Name" required error={form.formState.errors.name?.message}>
          <Input placeholder="e.g. Complete Blood Count" {...form.register("name")} />
        </Field>
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <Field label="Price (USD)" required error={form.formState.errors.priceDollars?.message}>
          <Input placeholder="25.00" {...form.register("priceDollars")} inputMode="decimal" />
        </Field>
        <Field label="Turnaround (days)" required error={form.formState.errors.turnaroundDays?.message}>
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
