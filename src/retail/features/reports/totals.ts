// Pure roll-ups of daily totals. No server imports, so client code can use them too.

import type { DailyTotal } from "@/retail/types/domain";

export interface Totals {
  sales: number;
  orders: number;
  collected: number;
  expenses: number;
}

export function sumTotals(days: DailyTotal[]): Totals {
  return days.reduce(
    (t, d) => ({
      sales: t.sales + d.sales,
      orders: t.orders + d.orders,
      collected: t.collected + d.collected,
      expenses: t.expenses + d.expenses,
    }),
    { sales: 0, orders: 0, collected: 0, expenses: 0 },
  );
}

/** Rolls daily rows up into `YYYY-MM` buckets. */
export function byMonth(days: DailyTotal[]): Map<string, Totals> {
  const months = new Map<string, DailyTotal[]>();
  days.forEach((d) => {
    const key = d.day.slice(0, 7);
    months.set(key, [...(months.get(key) ?? []), d]);
  });
  return new Map([...months].map(([month, rows]) => [month, sumTotals(rows)]));
}
