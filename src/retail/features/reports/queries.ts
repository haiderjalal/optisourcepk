import { logger } from "@/retail/lib/logger";
import { createClient } from "@/retail/lib/supabase/server";

import type { DailyTotal } from "@/retail/types/domain";

export async function getDailyTotals(start: string, end: string): Promise<DailyTotal[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("daily_totals")
    .select("day, sales, orders, collected, expenses")
    .gte("day", start)
    .lte("day", end)
    .order("day");
  if (error) {
    logger.error("Failed to load daily totals", { code: error.code });
    throw new Error("Unable to load sales figures.");
  }
  return (data ?? []).map((d) => ({
    day: d.day as string,
    sales: Number(d.sales),
    orders: Number(d.orders),
    collected: Number(d.collected),
    expenses: Number(d.expenses),
  }));
}
