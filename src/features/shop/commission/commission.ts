/**
 * Commission on invoiced orders: a fixed amount for each stock order and each
 * RX order that has been invoiced. Pure, so the page and the tests share one
 * definition of the rule.
 */

/** Rupees earned for each invoiced order, stock or RX. */
export const COMMISSION_PER_ORDER = 10;

/** Whose commission this is, as shown on the page. */
export const COMMISSION_RECIPIENT = "Haider";

export type CommissionKind = "stock" | "rx";

export interface CommissionOrder {
  id: string;
  kind: CommissionKind;
  /** The invoice the order was issued on, if it has a number. */
  invoiceNo: number | null;
  /** When the invoice was issued (ISO timestamp). */
  invoicedAt: string;
  shopName: string;
}

export interface CommissionSummary {
  orderCount: number;
  stockCount: number;
  rxCount: number;
  amount: number;
}

const MONTH_PATTERN = /^(\d{4})-(0[1-9]|1[0-2])$/;

/** The current month in Karachi, as "YYYY-MM". */
export function currentKarachiMonth(now: Date = new Date()): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Karachi",
    year: "numeric",
    month: "2-digit",
  }).formatToParts(now);
  const year = parts.find((p) => p.type === "year")?.value ?? "1970";
  const month = parts.find((p) => p.type === "month")?.value ?? "01";
  return `${year}-${month}`;
}

/** True when the value is a real "YYYY-MM" month. */
export function isValidMonth(value: string): boolean {
  return MONTH_PATTERN.test(value);
}

/**
 * The Karachi month as a half-open range: from its first instant, up to the
 * first instant of the next month. Half-open so an invoice at midnight on the
 * 1st belongs to that month, never the one before.
 */
export function monthRange(month: string): { from: string; to: string } {
  const match = MONTH_PATTERN.exec(month);
  if (!match) throw new Error(`Not a month: ${month}`);

  const year = Number(match[1]);
  const monthIndex = Number(match[2]) - 1;
  const nextYear = monthIndex === 11 ? year + 1 : year;
  const nextMonth = String((monthIndex + 1) % 12 + 1).padStart(2, "0");

  return {
    from: `${year}-${match[2]}-01T00:00:00+05:00`,
    to: `${nextYear}-${nextMonth}-01T00:00:00+05:00`,
  };
}

/** Count and total commission for a set of invoiced orders. */
export function summarizeCommission(orders: CommissionOrder[]): CommissionSummary {
  const stockCount = orders.filter((order) => order.kind === "stock").length;
  const rxCount = orders.length - stockCount;

  return {
    orderCount: orders.length,
    stockCount,
    rxCount,
    amount: orders.length * COMMISSION_PER_ORDER,
  };
}
