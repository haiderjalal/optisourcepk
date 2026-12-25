import { logger } from "@/retail/lib/logger";
import { createClient } from "@/retail/lib/supabase/server";
import { getSettings } from "@/retail/features/settings/queries";
import { SNAPSHOT_VERSION } from "@/retail/features/offline/types";

import type {
  SnapshotOrder,
  ShopSnapshot,
  SnapshotTruncation,
} from "@/retail/features/offline/types";
import type {
  Customer,
  DailyTotal,
  Expense,
  InventoryItem,
} from "@/retail/types/domain";

type SupabaseClient = Awaited<ReturnType<typeof createClient>>;

/** PostgREST returns at most this many rows per request, so larger reads are paged. */
const PAGE_SIZE = 1000;
const MAX_ORDERS = 2000;
const MAX_CUSTOMERS = 5000;
const MAX_ITEMS = 5000;
const EXPENSE_DAYS = 400;
const DAILY_TOTAL_DAYS = 760;

const ORDER_COLUMNS =
  "id, order_no, order_date, delivery_date, status, rx_source, rx, prescribed_by, checked_by, lens_source, lab_name, subtotal, discount, total, remarks, delivered_at, follow_up_sent_at, created_at, customer:customers(id, name, phone, address, created_at), items:order_items(id, item_id, description, qty, price, cost), payments(id, amount, method, paid_on, created_at)";
const CUSTOMER_COLUMNS = "id, name, phone, address, created_at";
const ITEM_COLUMNS =
  "id, category, brand, name, details, cost, price, qty, low_stock";
const EXPENSE_COLUMNS = "id, spent_on, category, note, amount, method";

interface PageResult<T> {
  rows: T[];
  truncated: boolean;
}

interface PageError {
  code?: string;
}

/** Reads rows in pages until the source runs out or `maxRows` is reached. */
async function readPages<T>(
  label: string,
  maxRows: number,
  readPage: (
    from: number,
    to: number,
  ) => PromiseLike<{ data: T[] | null; error: PageError | null }>,
): Promise<PageResult<T>> {
  const rows: T[] = [];
  for (let from = 0; from < maxRows; from += PAGE_SIZE) {
    const to = Math.min(from + PAGE_SIZE, maxRows) - 1;
    const { data, error } = await readPage(from, to);
    if (error) {
      logger.error("Failed to read offline copy", { label, code: error.code });
      throw new Error("Unable to prepare the offline copy.");
    }
    const batch = data ?? [];
    rows.push(...batch);
    if (batch.length < to - from + 1) return { rows, truncated: false };
  }
  return { rows, truncated: true };
}

function toNumber(value: unknown): number {
  return Number(value);
}

function toOrder(row: Record<string, unknown>): SnapshotOrder {
  const order = row as unknown as SnapshotOrder;
  return {
    ...order,
    subtotal: toNumber(order.subtotal),
    discount: toNumber(order.discount),
    total: toNumber(order.total),
    items: order.items.map((i) => ({
      ...i,
      price: toNumber(i.price),
      cost: toNumber(i.cost),
    })),
    payments: order.payments.map((p) => ({ ...p, amount: toNumber(p.amount) })),
  };
}

async function readOrders(
  supabase: SupabaseClient,
): Promise<PageResult<SnapshotOrder>> {
  const result = await readPages("orders", MAX_ORDERS, (from, to) =>
    supabase
      .from("orders")
      .select(ORDER_COLUMNS)
      .order("order_no", { ascending: false })
      .order("created_at", { referencedTable: "order_items" })
      .order("created_at", { referencedTable: "payments" })
      .range(from, to),
  );
  return {
    rows: result.rows.map((r) =>
      toOrder(r as unknown as Record<string, unknown>),
    ),
    truncated: result.truncated,
  };
}

async function readCustomers(
  supabase: SupabaseClient,
): Promise<PageResult<Customer>> {
  return readPages(
    "customers",
    MAX_CUSTOMERS,
    (from, to) =>
      supabase
        .from("customers")
        .select(CUSTOMER_COLUMNS)
        .order("name")
        .range(from, to) as unknown as PromiseLike<{
        data: Customer[] | null;
        error: PageError | null;
      }>,
  );
}

async function readItems(
  supabase: SupabaseClient,
): Promise<PageResult<InventoryItem>> {
  const result = await readPages("items", MAX_ITEMS, (from, to) =>
    supabase
      .from("items")
      .select(ITEM_COLUMNS)
      .is("archived_at", null)
      .order("brand", { nullsFirst: false })
      .order("name")
      .range(from, to),
  );
  return {
    rows: result.rows.map((i) => {
      const item = i as unknown as InventoryItem;
      return {
        ...item,
        cost: toNumber(item.cost),
        price: toNumber(item.price),
        qty: toNumber(item.qty),
        low_stock: toNumber(item.low_stock),
      };
    }),
    truncated: result.truncated,
  };
}

async function readExpenses(
  supabase: SupabaseClient,
  since: string,
): Promise<Expense[]> {
  const result = await readPages("expenses", MAX_ITEMS, (from, to) =>
    supabase
      .from("expenses")
      .select(EXPENSE_COLUMNS)
      .gte("spent_on", since)
      .order("spent_on", { ascending: false })
      .range(from, to),
  );
  return result.rows.map((e) => {
    const expense = e as unknown as Expense;
    return { ...expense, amount: toNumber(expense.amount) };
  });
}

async function readDailyTotals(
  supabase: SupabaseClient,
  since: string,
): Promise<DailyTotal[]> {
  const { data, error } = await supabase
    .from("daily_totals")
    .select("day, sales, orders, collected, expenses")
    .gte("day", since)
    .order("day");
  if (error) {
    logger.error("Failed to read offline copy", {
      label: "daily_totals",
      code: error.code,
    });
    throw new Error("Unable to prepare the offline copy.");
  }
  return (data ?? []).map((d) => ({
    day: d.day as string,
    sales: toNumber(d.sales),
    orders: toNumber(d.orders),
    collected: toNumber(d.collected),
    expenses: toNumber(d.expenses),
  }));
}

function daysAgo(now: Date, days: number): string {
  return new Date(now.getTime() - days * 24 * 60 * 60 * 1000)
    .toISOString()
    .slice(0, 10);
}

/**
 * Everything the offline viewer needs, read with the signed-in user's own
 * session, so row-level security applies exactly as it does online.
 */
export async function buildShopSnapshot(
  now: Date = new Date(),
): Promise<ShopSnapshot> {
  const supabase = await createClient();
  const [settings, orders, customers, items, expenses, dailyTotals] =
    await Promise.all([
      getSettings(),
      readOrders(supabase),
      readCustomers(supabase),
      readItems(supabase),
      readExpenses(supabase, daysAgo(now, EXPENSE_DAYS)),
      readDailyTotals(supabase, daysAgo(now, DAILY_TOTAL_DAYS)),
    ]);

  const truncated: SnapshotTruncation = {
    orders: orders.truncated,
    customers: customers.truncated,
    items: items.truncated,
  };
  return {
    version: SNAPSHOT_VERSION,
    savedAt: now.toISOString(),
    truncated,
    settings,
    orders: orders.rows,
    customers: customers.rows,
    items: items.rows,
    expenses,
    dailyTotals,
  };
}
