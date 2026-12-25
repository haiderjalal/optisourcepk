import { beforeEach, describe, expect, it, vi } from "vitest";

import {
  checkOperationPayload,
  queuedOperationSchema,
} from "@/retail/lib/validations/offline.schema";

import type { QueuedOperation } from "@/retail/lib/validations/offline.schema";

const ORDER_ID = "11111111-1111-4111-8111-111111111111";
const TEMP_ORDER_ID = "22222222-2222-4222-8222-222222222222";
const ITEM_ID = "33333333-3333-4333-8333-333333333333";
const OP_ID = "44444444-4444-4444-8444-444444444444";
const CREATED = "2026-12-20T10:00:00.000Z";

const EMPTY_EYE = {
  sph: "",
  cyl: "",
  axis: "",
  add: "",
  prism: "",
  pd: "",
  hd: "",
};

function orderValues(
  overrides: Record<string, unknown> = {},
): Record<string, unknown> {
  return {
    phone: "03001234567",
    name: "Ali Khan",
    address: "",
    rx_source: "none",
    rx: { r: EMPTY_EYE, l: EMPTY_EYE },
    prescribed_by: "",
    checked_by: "",
    items: [
      { item_id: "", description: "Frame", qty: "1", price: "2500", cost: "" },
    ],
    lens_source: "stock",
    lab_name: "",
    order_date: "2026-12-20",
    delivery_date: "",
    discount: "",
    advance: "",
    method: "cash",
    remarks: "",
    ...overrides,
  };
}

function expense(
  overrides: Partial<{ amount: string; category: string }> = {},
): QueuedOperation {
  return {
    opId: OP_ID,
    createdAt: CREATED,
    kind: "add_expense",
    spent_on: "2026-12-20",
    category: overrides.category ?? "Rent",
    note: "",
    amount: overrides.amount ?? "2500",
    method: "cash",
  };
}

describe("queued change schema", () => {
  it("accepts each kind of change made offline", () => {
    const ops: unknown[] = [
      {
        opId: OP_ID,
        createdAt: CREATED,
        kind: "create_order",
        tempOrderId: TEMP_ORDER_ID,
        values: orderValues(),
      },
      {
        opId: OP_ID,
        createdAt: CREATED,
        kind: "add_payment",
        orderId: ORDER_ID,
        amount: "500",
        method: "card",
      },
      {
        opId: OP_ID,
        createdAt: CREATED,
        kind: "set_status",
        orderId: ORDER_ID,
        status: "ready",
        baseStatus: "pending",
      },
      expense(),
      {
        opId: OP_ID,
        createdAt: CREATED,
        kind: "adjust_stock",
        itemId: ITEM_ID,
        delta: -1,
      },
    ];
    for (const op of ops) {
      expect(queuedOperationSchema.safeParse(op).success).toBe(true);
    }
  });

  it("refuses a stock change of zero and an unknown kind", () => {
    expect(
      queuedOperationSchema.safeParse({
        opId: OP_ID,
        createdAt: CREATED,
        kind: "adjust_stock",
        itemId: ITEM_ID,
        delta: 0,
      }).success,
    ).toBe(false);
    expect(
      queuedOperationSchema.safeParse({
        opId: OP_ID,
        createdAt: CREATED,
        kind: "delete_order",
      }).success,
    ).toBe(false);
  });
});

describe("checkOperationPayload", () => {
  it("accepts a valid order and reports why an invalid one is refused", () => {
    const valid = {
      opId: OP_ID,
      createdAt: CREATED,
      kind: "create_order" as const,
      tempOrderId: TEMP_ORDER_ID,
      values: orderValues(),
    };
    expect(checkOperationPayload(valid)).toEqual({ ok: true });

    const noItems = { ...valid, values: orderValues({ items: [] }) };
    const result = checkOperationPayload(noItems);
    expect(result.ok).toBe(false);
  });

  it("refuses a payment of zero", () => {
    const op: QueuedOperation = {
      opId: OP_ID,
      createdAt: CREATED,
      kind: "add_payment",
      orderId: ORDER_ID,
      amount: "0",
      method: "cash",
    };
    expect(checkOperationPayload(op).ok).toBe(false);
  });

  it("refuses to mark an order delivered offline", () => {
    const op: QueuedOperation = {
      opId: OP_ID,
      createdAt: CREATED,
      kind: "set_status",
      orderId: ORDER_ID,
      status: "delivered",
      baseStatus: "ready",
    };
    expect(checkOperationPayload(op)).toEqual({
      ok: false,
      message: "Mark the order delivered when you are online.",
    });
  });

  it("applies the expense rules to an expense", () => {
    expect(checkOperationPayload(expense()).ok).toBe(true);
    expect(checkOperationPayload(expense({ amount: "abc" })).ok).toBe(false);
    expect(checkOperationPayload(expense({ category: "" })).ok).toBe(false);
  });
});

describe("device outbox flush", () => {
  type Entry = {
    op: QueuedOperation;
    status: string;
    message?: string;
    attempts: number;
  };
  let store: Map<string, Entry>;
  let fetchMock: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    store = new Map();
    vi.resetModules();
    vi.doMock("@/retail/lib/offline/vault", () => ({
      readQueuedEntries: async () =>
        [...store.values()].sort((a, b) =>
          a.op.createdAt < b.op.createdAt ? -1 : 1,
        ),
      writeQueuedEntry: async (entry: Entry) => {
        store.set(entry.op.opId, entry);
      },
      deleteQueuedEntry: async (opId: string) => {
        store.delete(opId);
      },
    }));
    vi.stubGlobal("window", { dispatchEvent: () => true });
    fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
  });

  function answer(body: unknown, status = 200): Response {
    return new Response(JSON.stringify(body), {
      status,
      headers: { "Content-Type": "application/json" },
    });
  }

  function put(op: QueuedOperation): void {
    store.set(op.opId, { op, status: "waiting", attempts: 0 });
  }

  const createOrder = (createdAt: string): QueuedOperation => ({
    opId: "a0000000-0000-4000-8000-000000000001",
    createdAt,
    kind: "create_order",
    tempOrderId: TEMP_ORDER_ID,
    values: orderValues(),
  });

  const payment = (createdAt: string): QueuedOperation => ({
    opId: "a0000000-0000-4000-8000-000000000002",
    createdAt,
    kind: "add_payment",
    orderId: TEMP_ORDER_ID,
    amount: "500",
    method: "cash",
  });

  it("sends in order and points a payment at the order's real id once saved", async () => {
    put(createOrder("2026-12-20T10:00:00.000Z"));
    put(payment("2026-12-20T10:01:00.000Z"));
    fetchMock
      .mockResolvedValueOnce(
        answer({
          success: true,
          data: { state: "done", serverOrderId: ORDER_ID, orderNo: 7 },
        }),
      )
      .mockResolvedValueOnce(
        answer({ success: true, data: { state: "done" } }),
      );

    const { flushOutbox } = await import("@/retail/features/offline/outbox");
    await flushOutbox();

    expect(store.size).toBe(0);
    const sentPayment = JSON.parse(
      fetchMock.mock.calls[1]?.[1]?.body as string,
    ) as { orderId: string };
    expect(sentPayment.orderId).toBe(ORDER_ID);
  });

  it("stops at a retry-able failure, so later changes are not sent ahead of it", async () => {
    put(createOrder("2026-12-20T10:00:00.000Z"));
    put(payment("2026-12-20T10:01:00.000Z"));
    fetchMock.mockResolvedValueOnce(
      answer(
        { success: false, data: { state: "retry", message: "try later" } },
        503,
      ),
    );

    const { flushOutbox } = await import("@/retail/features/offline/outbox");
    await flushOutbox();

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(store.get(createOrder("").opId)?.attempts).toBe(1);
    expect(store.size).toBe(2);
  });

  it("keeps changes on the device when the connection drops, without counting an attempt", async () => {
    put(createOrder("2026-12-20T10:00:00.000Z"));
    fetchMock.mockRejectedValueOnce(new TypeError("Failed to fetch"));

    const { flushOutbox } = await import("@/retail/features/offline/outbox");
    await flushOutbox();

    expect(store.get("a0000000-0000-4000-8000-000000000001")?.attempts).toBe(0);
    expect(store.size).toBe(1);
  });

  it("does not send a payment for an order that was not saved", async () => {
    put(createOrder("2026-12-20T10:00:00.000Z"));
    put(payment("2026-12-20T10:01:00.000Z"));
    fetchMock.mockResolvedValueOnce(
      answer(
        {
          success: false,
          data: { state: "rejected", message: "Check the order details." },
        },
        200,
      ),
    );

    const { flushOutbox } = await import("@/retail/features/offline/outbox");
    await flushOutbox();

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const blocked = store.get("a0000000-0000-4000-8000-000000000002");
    expect(blocked?.status).toBe("rejected");
    expect(blocked?.message).toMatch(/not saved/);
  });
});
