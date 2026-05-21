"use client";

import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useState, useTransition } from "react";
import { patientSchema, type PatientInput } from "@/schemas/patient";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Field } from "@/components/form-field";
import type { ActionResult } from "@/lib/action-result";
import { toDateInputValue } from "@/lib/format";

interface PatientFormProps {
  defaultValues?: Partial<PatientInput> & { id?: string };
  submitLabel: string;
  action: (input: PatientInput) => Promise<ActionResult<{ id: string }>>;
  // Path template; `:id` is replaced with the result id. Plain strings cross the
  // server→client boundary without trouble — closures can't.
  redirectOnSuccessTo?: string;
}

export function PatientForm({ defaultValues, submitLabel, action, redirectOnSuccessTo }: PatientFormProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [formError, setFormError] = useState<string | undefined>();

  // Only autofocus on create. On the edit page the page header already explains
  // the context — stealing focus into the first field would scroll past it.
  const firstFieldAutoFocus = !defaultValues;

  const form = useForm<PatientInput>({
    resolver: zodResolver(patientSchema),
    defaultValues: {
      firstName: defaultValues?.firstName ?? "",
      lastName: defaultValues?.lastName ?? "",
      dateOfBirth: toDateInputValue(defaultValues?.dateOfBirth as string | undefined) || "",
      email: defaultValues?.email ?? "",
      phone: defaultValues?.phone ?? "",
    },
  });

  function onSubmit(values: PatientInput) {
    setFormError(undefined);
    startTransition(async () => {
      const result = await action(values);
      if (!result.success) {
        setFormError(result.formError ?? "Could not save patient.");
        if (result.fieldErrors) {
          for (const [field, messages] of Object.entries(result.fieldErrors)) {
            form.setError(field as keyof PatientInput, { type: "server", message: messages[0] });
          }
        }
        return;
      }
      if (redirectOnSuccessTo) {
        router.push(redirectOnSuccessTo.replace(":id", result.data.id));
      } else {
        router.refresh();
      }
    });
  }

  return (
    <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-5 max-w-lg">
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <Field label="First name" required error={form.formState.errors.firstName?.message}>
          <Input
            {...form.register("firstName")}
            autoComplete="given-name"
            autoFocus={firstFieldAutoFocus}
          />
        </Field>
        <Field label="Last name" required error={form.formState.errors.lastName?.message}>
          <Input {...form.register("lastName")} autoComplete="family-name" />
        </Field>
      </div>
      <Field label="Date of birth" required error={form.formState.errors.dateOfBirth?.message}>
        <Input type="date" {...form.register("dateOfBirth")} />
      </Field>
      <Field label="Email (optional)" error={form.formState.errors.email?.message}>
        <Input type="email" {...form.register("email")} autoComplete="email" />
      </Field>
      <Field label="Phone (optional)" error={form.formState.errors.phone?.message}>
        <Input type="tel" {...form.register("phone")} autoComplete="tel" />
      </Field>

      {formError ? (
        <p className="text-sm text-destructive">{formError}</p>
      ) : null}

      <div className="flex gap-2">
        <Button type="submit" disabled={isPending}>
          {isPending ? "Saving…" : submitLabel}
        </Button>
        <Button type="button" variant="outline" onClick={() => router.back()} disabled={isPending}>
          Cancel
        </Button>
      </div>
    </form>
  );
}
