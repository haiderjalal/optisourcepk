// Pure selectors over a saved shop snapshot. The offline viewer uses these,
// and they carry the same rules as the online queries (open orders, due
// follow-ups, customer balances), so both views show the same numbers.
// No server imports: this module runs in the browser.

import { OPEN_STATUSES } from "@/retail/constants/app";
import {
  followUpSchedule,
  followUpWindowStart,
} from "@/retail/features/orders/followUp";
import { toSearchTerm, digitsOnly } from "@/retail/lib/format";

import type { SnapshotOrder } from "@/retail/features/offline/types";
import type {
  InventoryItem,
  ItemCategory,
  OrderStatus,
} from "@/retail/types/domain";

export type OrderFilter = OrderStatus | "open" | "due" | "all";

const SORTED_BY_DELIVERY: OrderFilter[] = ["open", "due", "ready", "at_lab"];
export const LIST_LIMIT = 200;

export function paidOf(order: SnapshotOrder): number {
  return order.payments.reduce((sum, p) => sum + p.amount, 0);
}

export function balanceOf(order: SnapshotOrder): number {
  return Math.max(0, order.total - paidOf(order));
}

export function isOpen(order: SnapshotOrder): boolean {
  return order.status !== "delivered" && order.status !== "cancelled";
}

/** Orders matching a status tab and a search, in the same order as the online list. */
export function filterOrders(
  orders: SnapshotOrder[],
  {
    filter = "all",
    query = "",
    today,
  }: { filter?: OrderFilter; query?: string; today: string },
): SnapshotOrder[] {
  const matches = orders.filter(
    (o) => matchesFilter(o, filter, today) && matchesQuery(o, query),
  );
  const sorted = SORTED_BY_DELIVERY.includes(filter)
    ? matches.sort(
        (a, b) =>
          compareNullableDates(a.delivery_date, b.delivery_date) ||
          a.order_no - b.order_no,
      )
    : matches.sort((a, b) => b.order_no - a.order_no);
  return sorted.slice(0, LIST_LIMIT);
}

function matchesFilter(
  order: SnapshotOrder,
  filter: OrderFilter,
  today: string,
): boolean {
  if (filter === "all") return true;
  if (filter === "open")
    return (OPEN_STATUSES as string[]).includes(order.status);
  if (filter === "due")
    return (
      (OPEN_STATUSES as string[]).includes(order.status) &&
      order.delivery_date !== null &&
      order.delivery_date <= today
    );
  return order.status === filter;
}

function matchesQuery(order: SnapshotOrder, query: string): boolean {
  const q = toSearchTerm(query).toLowerCase();
  if (!q) return true;
  if (order.customer.name.toLowerCase().includes(q)) return true;
  if (/^\d{1,9}$/.test(q) && String(order.order_no) === q) return true;
  const digits = digitsOnly(q);
  return (
    digits.length >= 3 && digitsOnly(order.customer.phone).includes(digits)
  );
}

/** Nulls sort last, as they do in the online list. */
function compareNullableDates(a: string | null, b: string | null): number {
  if (a === b) return 0;
  if (a === null) return 1;
  if (b === null) return -1;
  return a < b ? -1 : 1;
}

export function outstanding(orders: SnapshotOrder[]): {
  amount: number;
  orders: number;
} {
  return orders
    .filter((o) => o.status !== "cancelled")
    .reduce(
      (acc, o) => {
        const balance = balanceOf(o);
        return balance > 0
          ? { amount: acc.amount + balance, orders: acc.orders + 1 }
          : acc;
      },
      { amount: 0, orders: 0 },
    );
}

export interface DueFollowUp {
  order: SnapshotOrder;
  deliveredAt: string;
}

/** Delivered orders whose after-delivery follow-up is due now, oldest first. */
export function followUpsDue(
  orders: SnapshotOrder[],
  now: Date = new Date(),
): DueFollowUp[] {
  const windowStart = followUpWindowStart(now).getTime();
  return orders
    .filter(
      (o): o is SnapshotOrder & { delivered_at: string } =>
        o.status === "delivered" &&
        o.delivered_at !== null &&
        new Date(o.delivered_at).getTime() >= windowStart,
    )
    .filter(
      (o) => followUpSchedule(o.delivered_at, o.follow_up_sent_at, now).due,
    )
    .sort((a, b) => (a.delivered_at < b.delivered_at ? -1 : 1))
    .map((order) => ({ order, deliveredAt: order.delivered_at }));
}

export function customerOrders(
  orders: SnapshotOrder[],
  customerId: string,
): SnapshotOrder[] {
  return orders
    .filter((o) => o.customer.id === customerId)
    .sort((a, b) =>
      a.order_date === b.order_date
        ? b.order_no - a.order_no
        : a.order_date < b.order_date
          ? 1
          : -1,
    );
}

export function customerBalance(
  orders: SnapshotOrder[],
  customerId: string,
): number {
  return customerOrders(orders, customerId)
    .filter((o) => o.status !== "cancelled")
    .reduce((sum, o) => sum + balanceOf(o), 0);
}

export function filterCustomers<T extends { name: string; phone: string }>(
  customers: T[],
  query: string,
): T[] {
  const q = toSearchTerm(query).toLowerCase();
  if (!q) return customers.slice(0, LIST_LIMIT);
  const digits = digitsOnly(q);
  return customers
    .filter(
      (c) =>
        c.name.toLowerCase().includes(q) ||
        (digits.length >= 3 && digitsOnly(c.phone).includes(digits)),
    )
    .slice(0, LIST_LIMIT);
}

export interface StockFilter {
  category?: ItemCategory;
  query?: string;
  lowOnly?: boolean;
}

/** Stock matching the filters, sorted like the online list (brand, then name). */
export function filterItems(
  items: InventoryItem[],
  { category, query = "", lowOnly = false }: StockFilter,
): InventoryItem[] {
  const q = toSearchTerm(query).toLowerCase();
  return items
    .filter((i) => !category || i.category === category)
    .filter((i) => !lowOnly || isLowStock(i))
    .filter(
      (i) =>
        !q ||
        [i.name, i.brand ?? "", i.details ?? ""].some((v) =>
          v.toLowerCase().includes(q),
        ),
    )
    .sort(
      (a, b) =>
        (a.brand ?? "\uffff").localeCompare(b.brand ?? "\uffff") ||
        a.name.localeCompare(b.name),
    )
    .slice(0, LIST_LIMIT);
}

export function isLowStock(item: InventoryItem): boolean {
  return item.qty <= item.low_stock;
}

export function lowStock(items: InventoryItem[], limit = 6): InventoryItem[] {
  return items
    .filter(isLowStock)
    .sort((a, b) => a.qty - b.qty)
    .slice(0, limit);
}

export function stockSummary(items: InventoryItem[]): {
  pieces: number;
  costValue: number;
  saleValue: number;
  low: number;
} {
  return items.reduce(
    (s, i) => {
      const qty = Math.max(0, i.qty);
      return {
        pieces: s.pieces + qty,
        costValue: s.costValue + qty * i.cost,
        saleValue: s.saleValue + qty * i.price,
        low: s.low + (isLowStock(i) ? 1 : 0),
      };
    },
    { pieces: 0, costValue: 0, saleValue: 0, low: 0 },
  );
}
