import { useState } from "react";
import { ChevronLeftIcon, ChevronRightIcon } from "lucide-react";

import { EmptyState } from "@/retail/components/shared/EmptyState";
import { PAYMENT_METHODS } from "@/retail/constants/app";
import { expensesByCategory } from "@/retail/features/expenses/totals";
import {
  formatDate,
  formatMoney,
  formatMonth,
  monthRange,
  shiftMonth,
  todayIn,
} from "@/retail/lib/format";
import { OfflineExpenseForm } from "@/retail/features/offline/components/OfflineExpenseForm";
import { cn } from "@/retail/lib/utils";

import type { OfflineShop } from "@/retail/features/offline/types";

export function OfflineExpenses({ shop }: { shop: OfflineShop }) {
  const { settings, expenses } = shop.snapshot;
  const currentMonth = todayIn(settings.timezone).slice(0, 7);
  const [month, setMonth] = useState(currentMonth);
  const { start, end } = monthRange(month);

  const rows = expenses.filter((e) => e.spent_on >= start && e.spent_on <= end);
  const total = rows.reduce((sum, e) => sum + e.amount, 0);
  const categories = expensesByCategory(rows);
  const money = (n: number) => formatMoney(n, settings.currency);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-retail-heading text-3xl font-bold">Expenses</h1>
          <p className="text-retail-muted-foreground mt-1 text-sm">
            Expenses saved on this device, the last 13 months.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <NavButton
            label="Previous month"
            onClick={() => setMonth(shiftMonth(month, -1))}
          >
            <ChevronLeftIcon className="size-4" />
          </NavButton>
          <span className="min-w-36 text-center text-sm font-semibold">
            {formatMonth(month)}
          </span>
          <NavButton
            label="Next month"
            disabled={month >= currentMonth}
            onClick={() => setMonth(shiftMonth(month, 1))}
          >
            <ChevronRightIcon className="size-4" />
          </NavButton>
        </div>
      </div>

      <OfflineExpenseForm today={todayIn(settings.timezone)} />

      <div className="card-surface p-5">
        <p className="text-retail-muted-foreground text-xs font-medium">
          Total spent
        </p>
        <p className="font-retail-mono mt-1 text-2xl font-semibold">
          {money(total)}
        </p>
        {categories.length > 0 && (
          <ul className="mt-4 space-y-1.5 text-sm">
            {categories.map((c) => (
              <li key={c.category} className="flex justify-between gap-4">
                <span>{c.category}</span>
                <span className="font-retail-mono">{money(c.amount)}</span>
              </li>
            ))}
          </ul>
        )}
      </div>

      <div className="card-surface overflow-hidden">
        {rows.length === 0 ? (
          <EmptyState title="No expenses this month" />
        ) : (
          <ul className="divide-y">
            {rows.map((e) => (
              <li
                key={e.id}
                className="flex items-center justify-between gap-4 px-5 py-3 text-sm"
              >
                <span className="min-w-0">
                  <span className="block font-medium">{e.category}</span>
                  <span className="text-retail-muted-foreground block truncate text-xs">
                    {formatDate(e.spent_on)} · {PAYMENT_METHODS[e.method]}
                    {e.note ? ` · ${e.note}` : ""}
                  </span>
                </span>
                <span className="font-retail-mono shrink-0 font-semibold">
                  {money(e.amount)}
                </span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}

function NavButton({
  label,
  disabled,
  onClick,
  children,
}: {
  label: string;
  disabled?: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      disabled={disabled}
      onClick={onClick}
      className={cn(
        "border-retail-input bg-retail-card rounded-retail-lg inline-flex size-9 items-center justify-center border",
        disabled && "opacity-40",
      )}
    >
      {children}
    </button>
  );
}
