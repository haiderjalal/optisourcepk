// Pure expense roll-ups. No server imports, so client code can use them too.

import type { Expense } from "@/retail/types/domain";

export function expensesByCategory(expenses: Expense[]): { category: string; amount: number }[] {
  const totals = new Map<string, number>();
  expenses.forEach((e) => totals.set(e.category, (totals.get(e.category) ?? 0) + e.amount));
  return [...totals].map(([category, amount]) => ({ category, amount })).sort((a, b) => b.amount - a.amount);
}
