import type { ReactNode } from "react";
import Link from "next/link";

import { cn } from "@/retail/lib/utils";

interface FilterChipProps {
  href: string;
  active: boolean;
  children: ReactNode;
  /** "attention" colours the chip amber, for filters that flag work to do. */
  tone?: "default" | "attention";
}

/** A pill link used for list filters. The active chip takes the brand navy. */
export function FilterChip({
  href,
  active,
  children,
  tone = "default",
}: FilterChipProps) {
  return (
    <Link
      href={href}
      aria-current={active ? "page" : undefined}
      className={cn(
        "chip h-9 shrink-0 content-center rounded-full border px-3.5 text-sm font-medium whitespace-nowrap",
        active &&
          tone === "default" &&
          "bg-retail-primary text-retail-primary-foreground border-transparent shadow-md",
        active &&
          tone === "attention" &&
          "bg-retail-status-pending border-transparent text-white shadow-md",
        !active &&
          tone === "default" &&
          "bg-retail-card text-retail-muted-foreground hover:border-retail-foreground/20 hover:text-retail-foreground",
        !active &&
          tone === "attention" &&
          "bg-retail-card text-retail-status-pending hover:bg-retail-status-pending/10",
      )}
    >
      {children}
    </Link>
  );
}
