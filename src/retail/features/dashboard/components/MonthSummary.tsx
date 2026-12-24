import Link from "next/link";
import { ArrowUpRightIcon, CalendarDaysIcon } from "lucide-react";

import { MonthChart } from "@/retail/features/reports/components/MonthChart";
import { formatMoney } from "@/retail/lib/format";
import { cn } from "@/retail/lib/utils";

import type { DailyTotal } from "@/retail/types/domain";

interface MonthTotals {
  sales: number;
  expenses: number;
  collected: number;
}

interface MonthSummaryProps {
  totals: MonthTotals;
  days: DailyTotal[];
  start: string;
  end: string;
  today: string;
  currency: string;
}

/** This month's totals with the daily sales chart underneath. */
export function MonthSummary({
  totals,
  days,
  start,
  end,
  today,
  currency,
}: MonthSummaryProps) {
  const net = totals.collected - totals.expenses;
  const money = (amount: number) => formatMoney(amount, currency);

  return (
    <section
      aria-labelledby="month-heading"
      className="card-surface overflow-hidden p-5 sm:p-6"
    >
      <header className="mb-5 flex items-center justify-between gap-3">
        <h2
          id="month-heading"
          className="flex items-center gap-2 text-lg font-semibold"
        >
          <CalendarDaysIcon
            className="text-retail-coat-violet size-4"
            aria-hidden
          />
          This month
        </h2>
        <Link
          href="/retail/reports"
          className="text-retail-muted-foreground hover:text-retail-foreground group inline-flex items-center gap-1 text-sm font-medium transition-colors"
        >
          Reports
          <ArrowUpRightIcon className="size-3.5 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
        </Link>
      </header>

      <dl className="stagger mb-6 grid grid-cols-3 gap-2 sm:gap-3">
        <MonthStat label="Sales" value={money(totals.sales)} />
        <MonthStat label="Expenses" value={money(totals.expenses)} />
        <MonthStat
          label="Net cash"
          value={money(net)}
          className={
            net < 0 ? "text-retail-destructive" : "text-retail-success"
          }
        />
      </dl>

      <MonthChart
        days={days}
        start={start}
        end={end}
        today={today}
        currency={currency}
      />
    </section>
  );
}

function MonthStat({
  label,
  value,
  className,
}: {
  label: string;
  value: string;
  className?: string;
}) {
  return (
    <div className="bg-retail-muted/60 rounded-retail-xl p-3">
      <dt className="text-retail-muted-foreground text-xs font-medium">
        {label}
      </dt>
      <dd
        className={cn(
          "font-retail-heading mt-1 truncate text-base font-bold tabular-nums sm:text-lg",
          className,
        )}
      >
        {value}
      </dd>
    </div>
  );
}
