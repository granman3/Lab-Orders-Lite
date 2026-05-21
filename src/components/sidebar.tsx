"use client";

import Link from "next/link";
import Image from "next/image";
import { usePathname } from "next/navigation";
import { ClipboardList, FlaskConical, Home, Users } from "lucide-react";
import { cn } from "@/lib/utils";

const NAV = [
  { href: "/", label: "Dashboard", icon: Home, match: "exact" as const },
  { href: "/patients", label: "Patients", icon: Users },
  { href: "/tests", label: "Test Catalog", icon: FlaskConical },
  { href: "/orders", label: "Orders", icon: ClipboardList },
];

// Collapsed icon rail (16 = 64px) that expands to a full label nav (60 = 240px)
// on hover. Sidebar is fixed/positioned so the main content never shifts — the
// expanded panel just overlays the page like Discord/Notion's rail nav.
export function Sidebar() {
  const pathname = usePathname();

  return (
    <aside
      className="group/sidebar fixed left-0 top-0 z-50 h-screen w-16 hover:w-60 hidden lg:flex flex-col overflow-hidden bg-primary text-card border-r border-primary/40 shadow-none hover:shadow-2xl transition-[width,box-shadow] duration-200 ease-out"
    >
      <div className="flex items-center gap-2.5 px-4 py-5">
        <Image
          src="/enzo-logo.jpg"
          alt="Enzo Health"
          width={32}
          height={32}
          priority
          className="rounded-md shrink-0"
        />
        <span className="font-display text-lg leading-none whitespace-nowrap opacity-0 group-hover/sidebar:opacity-100 transition-opacity duration-150 delay-75">
          Lab Orders
          <span className="ml-1.5 font-sans text-sm font-normal text-card/60">Lite</span>
        </span>
      </div>

      <nav className="flex-1 px-2.5">
        <p className="label-tag h-5 px-3 pt-3 pb-1 text-card/40 whitespace-nowrap opacity-0 group-hover/sidebar:opacity-100 transition-opacity duration-150 delay-75">
          Workspace
        </p>
        <div className="space-y-1 pt-1">
          {NAV.map(({ href, label, icon: Icon, match }) => {
            const active =
              match === "exact"
                ? pathname === href
                : pathname === href || pathname.startsWith(href + "/");
            return (
              <Link
                key={href}
                href={href}
                title={label}
                className={cn(
                  "flex items-center gap-2.5 rounded-lg h-9 px-3 text-sm transition-colors whitespace-nowrap",
                  active
                    ? "bg-accent text-primary font-medium"
                    : "text-card/75 hover:bg-card/10 hover:text-card",
                )}
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span className="opacity-0 group-hover/sidebar:opacity-100 transition-opacity duration-150 delay-75">
                  {label}
                </span>
              </Link>
            );
          })}
        </div>
      </nav>

      <div className="px-5 py-4 border-t border-card/10 opacity-0 group-hover/sidebar:opacity-100 transition-opacity duration-150 delay-75 whitespace-nowrap">
        <p className="label-tag text-card/40">Take-home MVP</p>
        <p className="text-xs text-card/60 mt-1">Lab Orders demo</p>
      </div>
    </aside>
  );
}

export function MobileTopBar() {
  return (
    <div className="lg:hidden glass sticky top-0 z-40 border-b border-border/60">
      <div className="flex h-14 items-center gap-3 px-4">
        <Link href="/" className="flex items-center gap-2 font-semibold tracking-tight">
          <Image src="/enzo-logo.jpg" alt="Enzo" width={24} height={24} className="rounded-md" />
          <span className="font-display">Lab Orders Lite</span>
        </Link>
      </div>
    </div>
  );
}
