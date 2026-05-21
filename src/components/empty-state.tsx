import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

export function EmptyState({
  title,
  description,
  action,
  icon,
  className,
}: {
  title: string;
  description?: ReactNode;
  action?: ReactNode;
  icon?: ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "flex flex-col items-center justify-center text-center rounded-lg border border-dashed py-12 px-6",
        className,
      )}
    >
      {icon ? (
        <span className="inline-flex h-12 w-12 items-center justify-center rounded-full bg-muted text-muted-foreground mb-3">
          {icon}
        </span>
      ) : null}
      {/* h2 keeps the heading order legal — page header already used h1, so any
          embedded heading on the same page should step down to h2 next. */}
      <h2 className="text-base font-medium">{title}</h2>
      {description ? <p className="text-sm text-muted-foreground mt-1 max-w-md">{description}</p> : null}
      {action ? <div className="mt-4">{action}</div> : null}
    </div>
  );
}
