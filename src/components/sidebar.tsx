"use client";

import Link from "next/link";
import Image from "next/image";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { ClipboardList, FlaskConical, Home, Menu, Users, X } from "lucide-react";
import { cn } from "@/lib/utils";

const NAV = [
  { href: "/", label: "Dashboard", icon: Home, match: "exact" as const },
  { href: "/patients", label: "Patients", icon: Users },
  { href: "/tests", label: "Test Catalog", icon: FlaskConical },
  { href: "/orders", label: "Orders", icon: ClipboardList },
];

function isActive(pathname: string, href: string, match?: "exact"): boolean {
  return match === "exact"
    ? pathname === href
    : pathname === href || pathname.startsWith(href + "/");
}

// Permanent expanded sidebar (60 = 240px). Labels are always visible so the
// nav doesn't depend on hover discovery. The layout reserves the matching
// width via `lg:pl-60` so the main content sits beside it.
export function Sidebar() {
  const pathname = usePathname();

  return (
    <aside className="fixed left-0 top-0 z-50 h-screen w-60 hidden lg:flex flex-col overflow-hidden bg-primary text-card border-r border-primary/40">
      <div className="flex items-center gap-2.5 px-5 py-5">
        <Image
          src="/enzo-logo.jpg"
          alt="Enzo Health"
          width={32}
          height={32}
          priority
          className="rounded-md shrink-0"
        />
        <span className="font-display text-lg leading-none whitespace-nowrap">
          Lab Orders
          <span className="ml-1.5 font-sans text-sm font-normal text-card/60">Lite</span>
        </span>
      </div>

      <nav className="flex-1 px-2.5">
        <p className="label-tag h-5 px-3 pt-3 pb-1 text-card/40 whitespace-nowrap">
          Workspace
        </p>
        <div className="space-y-1 pt-1">
          {NAV.map(({ href, label, icon: Icon, match }) => {
            const active = isActive(pathname, href, match);
            return (
              <Link
                key={href}
                href={href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  // The `before:` pseudo is a 2px-wide vertical bar pinned to the
                  // left edge of the row. Hidden by default, revealed only when
                  // the row is active — gives keyboard tabbers a clear
                  // "you are here" signal.
                  "relative flex items-center gap-2.5 rounded-lg h-9 px-3 text-sm transition-colors whitespace-nowrap",
                  "before:absolute before:left-0 before:top-1.5 before:bottom-1.5 before:w-0.5 before:rounded-r-full before:bg-accent before:transition-opacity",
                  active
                    ? "bg-accent text-primary font-medium before:opacity-100"
                    : "text-card/75 hover:bg-card/10 hover:text-card before:opacity-0",
                )}
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span>{label}</span>
              </Link>
            );
          })}
        </div>
      </nav>

      <div className="px-5 py-4 border-t border-card/10 whitespace-nowrap">
        <p className="label-tag text-card/40">Take-home MVP</p>
        <p className="text-xs text-card/60 mt-1">Lab Orders demo</p>
      </div>
    </aside>
  );
}

export function MobileTopBar() {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);

  // Close the panel whenever the user navigates. Without this the slide-down
  // would stay open across route changes, which feels broken on mobile.
  function handleNav() {
    setOpen(false);
  }

  return (
    <div className="lg:hidden glass sticky top-0 z-40 border-b border-border/60">
      <div className="flex h-14 items-center justify-between gap-3 px-4">
        <Link
          href="/"
          onClick={handleNav}
          className="flex items-center gap-2 font-semibold tracking-tight"
        >
          <Image src="/enzo-logo.jpg" alt="Enzo" width={24} height={24} className="rounded-md" />
          <span className="font-display">Lab Orders Lite</span>
        </Link>
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          aria-expanded={open}
          aria-controls="mobile-nav-panel"
          aria-label={open ? "Close navigation" : "Open navigation"}
          className="inline-flex h-9 w-9 items-center justify-center rounded-md text-foreground hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          {open ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
        </button>
      </div>

      <div
        id="mobile-nav-panel"
        // Use grid-rows + overflow-hidden for a clean slide. `grid-rows-[0fr]`
        // collapsed, `grid-rows-[1fr]` open — the inner div fills the row, so
        // the height animates from 0 to its natural content height.
        className={cn(
          "grid overflow-hidden transition-[grid-template-rows] duration-200 ease-out",
          open ? "grid-rows-[1fr]" : "grid-rows-[0fr]",
        )}
      >
        <div className="min-h-0">
          <nav className="border-t border-border/60 px-2 py-2 space-y-1">
            {NAV.map(({ href, label, icon: Icon, match }) => {
              const active = isActive(pathname, href, match);
              return (
                <Link
                  key={href}
                  href={href}
                  onClick={handleNav}
                  aria-current={active ? "page" : undefined}
                  className={cn(
                    "flex items-center gap-2.5 rounded-md h-10 px-3 text-sm transition-colors",
                    active
                      ? "bg-accent text-primary font-medium"
                      : "text-foreground/80 hover:bg-accent/60 hover:text-foreground",
                  )}
                >
                  <Icon className="h-4 w-4 shrink-0" />
                  {label}
                </Link>
              );
            })}
          </nav>
        </div>
      </div>
    </div>
  );
}
