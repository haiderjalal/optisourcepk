import { describe, expect, it } from "vitest";

import {
  customerBalance,
  customerOrders,
  filterCustomers,
  filterItems,
  filterOrders,
  followUpsDue,
  lowStock,
  outstanding,
  stockSummary,
} from "@/retail/features/offline/snapshotViews";
import { resolveOfflineRoute } from "@/retail/features/offline/offlineRoutes";
import { extractStaticAssetPaths } from "@/retail/features/offline/shellCache";
import {
  generateVaultKey,
  openText,
  sealText,
} from "@/retail/lib/offline/crypto";

import type { SnapshotOrder } from "@/retail/features/offline/types";
import type { InventoryItem } from "@/retail/types/domain";

const ORDER_ID = "7d1a2b3c-4d5e-4f60-8a9b-0c1d2e3f4a5b";
const CUSTOMER_A = "11111111-2222-4333-8444-555555555555";
const CUSTOMER_B = "66666666-7777-4888-8999-aaaaaaaaaaaa";
const TODAY = "2026-06-10";

function order(
  overrides: Partial<SnapshotOrder> & { id: string; order_no: number },
): SnapshotOrder {
  const customer = overrides.customer ?? {
    id: CUSTOMER_A,
    name: "Ali Raza",
    phone: "0300 1111111",
    address: null,
    created_at: "2026-01-01T00:00:00Z",
  };
  return {
    order_date: "2026-06-01",
    delivery_date: null,
    status: "pending",
    rx_source: "none",
    rx: null,
    prescribed_by: null,
    checked_by: null,
    lens_source: "stock",
    lab_name: null,
    subtotal: 0,
    discount: 0,
    total: 1000,
    remarks: null,
    delivered_at: null,
    follow_up_sent_at: null,
    created_at: "2026-06-01T00:00:00Z",
    items: [],
    payments: [],
    ...overrides,
    customer,
  };
}

const ORDERS: SnapshotOrder[] = [
  order({
    id: "o1",
    order_no: 101,
    status: "ready",
    delivery_date: "2026-06-09",
    total: 2000,
    payments: [
      {
        id: "p1",
        amount: 500,
        method: "cash",
        paid_on: "2026-06-01",
        created_at: "",
      },
    ],
  }),
  order({
    id: "o2",
    order_no: 102,
    status: "pending",
    delivery_date: "2026-06-20",
    total: 1500,
  }),
  order({
    id: "o3",
    order_no: 103,
    status: "delivered",
    delivered_at: "2026-05-20T10:00:00Z",
    total: 900,
    payments: [
      {
        id: "p2",
        amount: 900,
        method: "card",
        paid_on: "2026-05-20",
        created_at: "",
      },
    ],
  }),
  order({ id: "o4", order_no: 104, status: "cancelled", total: 700 }),
  order({
    id: "o5",
    order_no: 105,
    status: "delivered",
    delivered_at: "2026-06-01T10:00:00Z",
    follow_up_sent_at: null,
    total: 1200,
    customer: {
      id: CUSTOMER_B,
      name: "Sara Khan",
      phone: "0321 2222222",
      address: null,
      created_at: "2026-01-02T00:00:00Z",
    },
  }),
];

describe("offline order filters", () => {
  it("open shows booked, lab and ready orders, nearest delivery first", () => {
    const rows = filterOrders(ORDERS, { filter: "open", today: TODAY });
    expect(rows.map((o) => o.order_no)).toEqual([101, 102]);
  });

  it("due shows open orders whose delivery date has arrived", () => {
    const rows = filterOrders(ORDERS, { filter: "due", today: TODAY });
    expect(rows.map((o) => o.order_no)).toEqual([101]);
  });

  it("status tabs match the status exactly", () => {
    expect(
      filterOrders(ORDERS, { filter: "cancelled", today: TODAY }).map(
        (o) => o.order_no,
      ),
    ).toEqual([104]);
  });

  it("search matches customer name, order number and phone digits", () => {
    expect(
      filterOrders(ORDERS, { filter: "all", query: "sara", today: TODAY }).map(
        (o) => o.order_no,
      ),
    ).toEqual([105]);
    expect(
      filterOrders(ORDERS, { filter: "all", query: "103", today: TODAY }).map(
        (o) => o.order_no,
      ),
    ).toEqual([103]);
    expect(
      filterOrders(ORDERS, { filter: "all", query: "0321", today: TODAY }).map(
        (o) => o.order_no,
      ),
    ).toEqual([105]);
  });
});

describe("balances", () => {
  it("outstanding ignores cancelled orders and paid balances", () => {
    expect(outstanding(ORDERS)).toEqual({
      amount: 1500 + 1500 + 1200,
      orders: 3,
    });
  });

  it("customer balance counts only that customer's live orders", () => {
    expect(customerBalance(ORDERS, CUSTOMER_A)).toBe(1500 + 1500);
    expect(customerBalance(ORDERS, CUSTOMER_B)).toBe(1200);
  });

  it("customer history is newest first", () => {
    expect(customerOrders(ORDERS, CUSTOMER_A).map((o) => o.order_no)).toEqual([
      104, 103, 102, 101,
    ]);
  });
});

describe("follow-ups", () => {
  it("lists delivered orders whose follow-up is due, oldest first", () => {
    // Delivered 2026-05-20: due 15 days later (2026-06-04); on 2026-06-10 it is due.
    // Delivered 2026-06-01: due 2026-06-16, not yet.
    const due = followUpsDue(ORDERS, new Date("2026-06-10T12:00:00Z"));
    expect(due.map((d) => d.order.order_no)).toEqual([103]);
  });

  it("stops after the follow-up window", () => {
    const due = followUpsDue(ORDERS, new Date("2027-01-01T00:00:00Z"));
    expect(due).toEqual([]);
  });
});

describe("customers", () => {
  it("filters by name or phone digits", () => {
    const customers = [
      { id: CUSTOMER_A, name: "Ali Raza", phone: "0300 1111111" },
      { id: CUSTOMER_B, name: "Sara Khan", phone: "0321 2222222" },
    ];
    expect(filterCustomers(customers, "khan").map((c) => c.id)).toEqual([
      CUSTOMER_B,
    ]);
    expect(filterCustomers(customers, "0300").map((c) => c.id)).toEqual([
      CUSTOMER_A,
    ]);
  });
});

const ITEMS: InventoryItem[] = [
  {
    id: "i1",
    category: "frame",
    brand: "Ray",
    name: "Aviator",
    details: "Gold",
    cost: 500,
    price: 900,
    qty: 0,
    low_stock: 2,
  },
  {
    id: "i2",
    category: "lens",
    brand: null,
    name: "Blue cut 1.56",
    details: null,
    cost: 300,
    price: 600,
    qty: 2,
    low_stock: 2,
  },
  {
    id: "i3",
    category: "accessory",
    brand: "Acme",
    name: "Case",
    details: null,
    cost: 50,
    price: 100,
    qty: 10,
    low_stock: 3,
  },
];

describe("stock", () => {
  it("low stock is quantity at or below the threshold, lowest first", () => {
    expect(lowStock(ITEMS).map((i) => i.id)).toEqual(["i1", "i2"]);
  });

  it("search covers name, brand and details", () => {
    expect(filterItems(ITEMS, { query: "gold" }).map((i) => i.id)).toEqual([
      "i1",
    ]);
    expect(filterItems(ITEMS, { query: "acme" }).map((i) => i.id)).toEqual([
      "i3",
    ]);
  });

  it("category and low-only filters combine", () => {
    expect(
      filterItems(ITEMS, { category: "lens", lowOnly: true }).map((i) => i.id),
    ).toEqual(["i2"]);
  });

  it("summary values stock at cost and at price", () => {
    expect(stockSummary(ITEMS)).toEqual({
      pieces: 12,
      costValue: 2 * 300 + 10 * 50,
      saleValue: 2 * 600 + 10 * 100,
      low: 2,
    });
  });
});

describe("offline route resolver", () => {
  it.each([
    ["/retail/offline", { name: "dashboard" }],
    ["/retail/offline/orders", { name: "orders" }],
    ["/retail/offline/orders/" + ORDER_ID, { name: "order", id: ORDER_ID }],
    ["/retail/offline/stock", { name: "stock" }],
    [
      "/retail/offline/customers/" + CUSTOMER_A,
      { name: "customer", id: CUSTOMER_A },
    ],
    ["/retail/offline/expenses", { name: "expenses" }],
    ["/retail/offline/reports", { name: "reports" }],
    ["/retail/offline/settings", { name: "settings" }],
    ["/retail/offline/orders/not-a-uuid", { name: "unknown" }],
    ["/retail/offline/stock/extra", { name: "unknown" }],
    ["/retail/offline/nowhere", { name: "unknown" }],
  ])("%s", (path, expected) => {
    expect(resolveOfflineRoute(path)).toEqual(expected);
  });
});

describe("offline shell cache", () => {
  it("finds build assets referenced by the page, without duplicates", () => {
    const html =
      '<script src="/_next/static/chunks/app.js"></script><link href="/_next/static/css/site.css" rel="stylesheet"><script src="/_next/static/chunks/app.js"></script>';
    expect(extractStaticAssetPaths(html)).toEqual([
      "/_next/static/chunks/app.js",
      "/_next/static/css/site.css",
    ]);
  });
});

describe("offline vault encryption", () => {
  it("round-trips the snapshot text", async () => {
    const key = await generateVaultKey();
    const sealed = await sealText(
      key,
      JSON.stringify({ shop: "OptiSource PK" }),
    );
    expect(JSON.parse(await openText(key, sealed))).toEqual({
      shop: "OptiSource PK",
    });
  });

  it("does not store the plaintext", async () => {
    const key = await generateVaultKey();
    const sealed = await sealText(key, "Ali Raza 0300 1111111");
    const bytes = Buffer.from(sealed.data).toString("utf8");
    expect(bytes).not.toContain("Ali Raza");
  });

  it("refuses to open with a different key", async () => {
    const sealed = await sealText(await generateVaultKey(), "secret");
    await expect(openText(await generateVaultKey(), sealed)).rejects.toThrow();
  });

  it("detects altered bytes", async () => {
    const key = await generateVaultKey();
    const sealed = await sealText(key, "secret");
    const tampered = new Uint8Array(sealed.data);
    tampered[0] ^= 0xff;
    await expect(
      openText(key, { iv: sealed.iv, data: tampered.buffer }),
    ).rejects.toThrow();
  });

  it("keys cannot be exported", async () => {
    const key = await generateVaultKey();
    expect(key.extractable).toBe(false);
  });
});
