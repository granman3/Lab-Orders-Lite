import type { ReactNode } from "react";
import { Label } from "@/components/ui/label";

// Shared form-field shell used by patient/test/order forms. Wraps a label, the
// control, and an optional inline error. The `required` flag renders a small red
// asterisk — purely visual; actual validation lives in the Zod schemas.
export function Field({
  label,
  error,
  required,
  children,
}: {
  label: string;
  error?: string;
  required?: boolean;
  children: ReactNode;
}) {
  return (
    <div className="space-y-1.5">
      <Label>
        {label}
        {required ? (
          <span aria-hidden="true" className="ml-0.5 text-destructive">
            *
          </span>
        ) : null}
      </Label>
      {children}
      {error ? <p className="text-sm text-destructive">{error}</p> : null}
    </div>
  );
}
