import { MonthChart } from "@/retail/features/reports/components/MonthChart";
import { byMonth } from "@/retail/features/reports/totals";
import {
  monthRange,
  formatMoney,
  formatMonth,
  todayIn,
} from "@/retail/lib/format";

import { EmptyState } from "@/retail/components/shared/EmptyState";

import type { OfflineShop } from "@/retail/features/offline/types";

const MONTHS_SHOWN = 12;

export function OfflineReports({ shop }: { shop: OfflineShop }) {
  const { settings, dailyTotals } = shop.snapshot;
  const today = todayIn(settings.timezone);
  const currentMonth = today.slice(0, 7);
  const { start, end } = monthRange(currentMonth);
  const money = (n: number) => formatMoney(n, settings.currency);

  const months = [...byMonth(dailyTotals)]
    .sort(([a], [b]) => (a < b ? 1 : -1))
    .slice(0, MONTHS_SHOWN);
  const thisMonth = dailyTotals.filter((d) => d.day >= start && d.day <= end);

  return (
    <div className="space-y-5">
      <div>
        <h1 className="font-retail-heading text-3xl font-bold">Reports</h1>
        <p className="text-retail-muted-foreground mt-1 text-sm">
          Sales and cash by month, as of the last saved copy.
        </p>
      </div>

      <div className="card-surface p-5">
        <h2 className="font-retail-heading mb-4 text-lg font-semibold">
          {formatMonth(currentMonth)}
        </h2>
        {thisMonth.length === 0 ? (
          <EmptyState title="No sales yet this month" />
        ) : (
          <MonthChart
            days={thisMonth}
            start={start}
            end={end}
            today={today}
            currency={settings.currency}
          />
        )}
      </div>

      <div className="card-surface overflow-x-auto">
        <table className="w-full min-w-[560px] text-sm">
          <caption className="sr-only">Totals by month</caption>
          <thead>
            <tr className="text-retail-muted-foreground border-b text-left text-xs">
              <th scope="col" className="px-5 py-3 font-semibold">
                Month
              </th>
              <th scope="col" className="px-5 py-3 text-right font-semibold">
                Sales
              </th>
              <th scope="col" className="px-5 py-3 text-right font-semibold">
                Collected
              </th>
              <th scope="col" className="px-5 py-3 text-right font-semibold">
                Expenses
              </th>
              <th scope="col" className="px-5 py-3 text-right font-semibold">
                Orders
              </th>
            </tr>
          </thead>
          <tbody className="divide-y">
            {months.map(([month, t]) => (
              <tr key={month}>
                <th scope="row" className="px-5 py-3 text-left font-medium">
                  {formatMonth(month)}
                </th>
                <td className="font-retail-mono px-5 py-3 text-right">
                  {money(t.sales)}
                </td>
                <td className="font-retail-mono px-5 py-3 text-right">
                  {money(t.collected)}
                </td>
                <td className="font-retail-mono px-5 py-3 text-right">
                  {money(t.expenses)}
                </td>
                <td className="font-retail-mono px-5 py-3 text-right">
                  {t.orders}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {months.length === 0 && <EmptyState title="No figures saved yet" />}
      </div>
    </div>
  );
}
