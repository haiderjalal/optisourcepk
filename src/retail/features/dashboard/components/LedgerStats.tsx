import Link from "next/link";
import type { LucideIcon } from "lucide-react";

import { CountUp } from "@/retail/components/shared/CountUp";
import { cn } from "@/retail/lib/utils";

export interface LedgerItem {
  label: string;
  value: number;
  note: string;
  icon: LucideIcon;
  href?: string;
  /** "attention" marks money owed, drawing the eye without alarm. */
  tone?: "default" | "attention";
}

interface LedgerStatsProps {
  items: LedgerItem[];
  currencyPrefix: string;
}

/** Today's money at a glance: four tiles that rise in sequence. */
export function LedgerStats({ items, currencyPrefix }: LedgerStatsProps) {
  return (
    <section
      aria-label="Today's figures"
      className="stagger grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4"
    >
      {/* Wrapped so the stagger entrance doesn't pin the tile's hover transform. */}
      {items.map((item) => (
        <div key={item.label} className="h-full">
          <LedgerTile item={item} currencyPrefix={currencyPrefix} />
        </div>
      ))}
    </section>
  );
}

function LedgerTile({
  item,
  currencyPrefix,
}: {
  item: LedgerItem;
  currencyPrefix: string;
}) {
  const { label, value, note, icon: Icon, href, tone = "default" } = item;
  const attention = tone === "attention" && value > 0;

  const body = (
    <>
      <span
        aria-hidden
        className={cn(
          "absolute inset-x-0 top-0 h-[3px] origin-left",
          attention ? "bg-retail-status-pending" : "coating",
        )}
      />
      <span className="flex items-center justify-between gap-3">
        <span className="text-retail-muted-foreground text-sm font-medium">
          {label}
        </span>
        <span
          className={cn(
            "rounded-retail-lg grid size-9 place-items-center transition-transform duration-300 group-hover:scale-110",
            attention
              ? "bg-retail-status-pending/12 text-retail-status-pending"
              : "bg-retail-muted text-retail-coat-violet",
          )}
        >
          <Icon className="size-4" />
        </span>
      </span>
      <span className="font-retail-heading mt-3 block text-2xl font-bold tabular-nums sm:text-3xl">
        <CountUp value={value} prefix={currencyPrefix} />
      </span>
      <span className="text-retail-muted-foreground mt-1 block text-xs">
        {note}
      </span>
    </>
  );

  const className = cn(
    "card-surface lift group relative block h-full overflow-hidden p-4 sm:p-5",
    href && "hover:border-retail-foreground/15",
  );

  return href ? (
    <Link href={href} className={className}>
      {body}
    </Link>
  ) : (
    <div className={className}>{body}</div>
  );
}
