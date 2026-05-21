import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

// Pill shape + uppercase label-tag styling. Status variants map to the Enzo
// pastel palette: lime for "needs attention," mint for validated/done, cream
// for warning, pink for cancelled (terminal but not alarming), slate for
// neutral.
const badgeVariants = cva(
  "inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-medium uppercase tracking-[0.05em] transition-colors",
  {
    variants: {
      variant: {
        default: "border-transparent bg-primary text-primary-foreground",
        secondary: "border-transparent bg-secondary text-secondary-foreground",
        destructive: "border-transparent bg-destructive/10 text-destructive",
        outline: "border-border text-muted-foreground bg-background",
        // Status pills
        draft: "border-transparent bg-accent text-accent-foreground",          // lime — "in your court"
        submitted: "border-transparent bg-accent-soft text-primary",           // pale mint — "with the lab"
        completed: "border-transparent bg-success text-success-foreground",    // solid teal-green — validated
        cancelled: "border-transparent bg-pink text-primary",                  // pastel pink — terminal
        warning: "border-transparent bg-warning text-warning-foreground",      // cream
      },
    },
    defaultVariants: { variant: "default" },
  },
);

export interface BadgeProps
  extends React.HTMLAttributes<HTMLDivElement>,
    VariantProps<typeof badgeVariants> {}

function Badge({ className, variant, ...props }: BadgeProps) {
  return <div className={cn(badgeVariants({ variant }), className)} {...props} />;
}

export { Badge, badgeVariants };
