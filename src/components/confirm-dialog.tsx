"use client";

import type { ReactNode } from "react";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";

// Reusable confirmation dialog for destructive / irreversible actions. Both the
// transition buttons on the order detail page and the remove-line trash icon
// route through this so the affirmation copy stays consistent — title, body,
// confirm label, and inline error treatment all live in one place.
//
// Behavior notes:
//   - `onConfirm` is called when the user clicks the confirm button. We do NOT
//     auto-close the dialog on click; the parent controls open state via the
//     `open` / `onOpenChange` props so it can keep the dialog open while the
//     transition is pending and surface server errors inline.
//   - `error` renders as an inline message inside the dialog footer area —
//     useful when the action rejected for a domain reason (e.g. policy) so the
//     user can see why and either cancel or retry.
export interface ConfirmDialogProps {
  /** The trigger element (usually a Button). Rendered as the AlertDialogTrigger child. */
  children: ReactNode;
  title: string;
  description: ReactNode;
  confirmLabel: string;
  confirmVariant?: "default" | "destructive" | "outline" | "secondary";
  cancelLabel?: string;
  pending?: boolean;
  error?: string;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  onConfirm: () => void;
}

export function ConfirmDialog({
  children,
  title,
  description,
  confirmLabel,
  confirmVariant = "default",
  cancelLabel = "Cancel",
  pending = false,
  error,
  open,
  onOpenChange,
  onConfirm,
}: ConfirmDialogProps) {
  return (
    <AlertDialog open={open} onOpenChange={onOpenChange}>
      <AlertDialogTrigger asChild>{children}</AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{title}</AlertDialogTitle>
          <AlertDialogDescription>{description}</AlertDialogDescription>
        </AlertDialogHeader>
        {error ? (
          <p className="text-sm text-destructive" role="alert">
            {error}
          </p>
        ) : null}
        <AlertDialogFooter>
          <AlertDialogCancel disabled={pending}>{cancelLabel}</AlertDialogCancel>
          <AlertDialogAction
            variant={confirmVariant}
            disabled={pending}
            // Don't let Radix auto-close — we want the dialog to stay open while
            // the server action is in flight so we can surface errors inline.
            onClick={(e) => {
              e.preventDefault();
              onConfirm();
            }}
          >
            {pending ? "Working…" : confirmLabel}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
