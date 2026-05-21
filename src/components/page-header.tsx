import type { ReactNode } from "react";

export function PageHeader({
  title,
  description,
  eyebrow,
  actions,
}: {
  title: ReactNode;
  description?: ReactNode;
  eyebrow?: ReactNode;
  actions?: ReactNode;
}) {
  return (
    <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between border-b border-border/70 pb-6 mb-8">
      <div className="space-y-1">
        {eyebrow ? <p className="label-tag text-muted-foreground">{eyebrow}</p> : null}
        <h1 className="font-display text-4xl font-medium leading-[1.05] tracking-tight text-foreground sm:text-[2.75rem]">
          {title}
        </h1>
        {description ? (
          <p className="text-sm text-muted-foreground max-w-2xl">{description}</p>
        ) : null}
      </div>
      {actions ? <div className="flex gap-2 sm:flex-shrink-0">{actions}</div> : null}
    </div>
  );
}
