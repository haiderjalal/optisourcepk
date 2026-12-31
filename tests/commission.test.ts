import { describe, expect, it } from "vitest";

import {
  COMMISSION_PER_ORDER,
  currentKarachiMonth,
  isValidMonth,
  monthRange,
  summarizeCommission,
  type CommissionOrder,
} from "@/features/shop/commission/commission";

function order(kind: CommissionOrder["kind"], id: string = kind): CommissionOrder {
  return {
    id,
    kind,
    invoiceNo: 1,
    invoicedAt: "2026-12-05T10:00:00+05:00",
    shopName: "Vision Care",
  };
}

describe("monthRange", () => {
  it("runs from the first instant of the month up to the next month", () => {
    expect(monthRange("2026-12")).toEqual({
      from: "2026-12-01T00:00:00+05:00",
      to: "2027-01-01T00:00:00+05:00",
    });
  });

  it("moves to the next month within the year", () => {
    expect(monthRange("2026-03")).toEqual({
      from: "2026-03-01T00:00:00+05:00",
      to: "2026-04-01T00:00:00+05:00",
    });
  });

  it("rejects a value that is not a month", () => {
    expect(() => monthRange("2026-13")).toThrow();
    expect(() => monthRange("December")).toThrow();
  });
});

describe("isValidMonth", () => {
  it("accepts YYYY-MM only", () => {
    expect(isValidMonth("2026-12")).toBe(true);
    expect(isValidMonth("2026-1")).toBe(false);
    expect(isValidMonth("2026-12-01")).toBe(false);
  });
});

describe("currentKarachiMonth", () => {
  it("reads the month in Karachi time, not the server's", () => {
    // 2026-12-31 20:00 UTC is already 2027-01-01 01:00 in Karachi.
    expect(currentKarachiMonth(new Date("2026-12-31T20:00:00Z"))).toBe("2027-01");
  });
});

describe("summarizeCommission", () => {
  it("pays the fixed amount for each invoiced order, stock or RX", () => {
    const summary = summarizeCommission([
      order("stock", "a"),
      order("stock", "b"),
      order("rx", "c"),
    ]);

    expect(COMMISSION_PER_ORDER).toBe(10);
    expect(summary).toEqual({
      orderCount: 3,
      stockCount: 2,
      rxCount: 1,
      amount: 30,
    });
  });

  it("is zero for a month with no invoiced orders", () => {
    expect(summarizeCommission([])).toEqual({
      orderCount: 0,
      stockCount: 0,
      rxCount: 0,
      amount: 0,
    });
  });
});
