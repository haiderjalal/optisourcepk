import { beforeEach, describe, expect, it, vi } from "vitest";

import { applyQueuedOperation } from "@/retail/features/offline/syncOperations";
import { createClient } from "@/retail/lib/supabase/server";

import type { QueuedOperation } from "@/retail/lib/validations/offline.schema";

vi.mock("@/retail/lib/supabase/server", () => ({ createClient: vi.fn() }));
vi.mock("@/retail/lib/logger", () => ({
  logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn() },
}));

const OP_ID = "44444444-4444-4444-8444-444444444444";
const ORDER_ID = "11111111-1111-4111-8111-111111111111";
const ITEM_ID = "33333333-3333-4333-8333-333333333333";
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

type Rpc = (
  name: string,
  args?: Record<string, unknown>,
) => Promise<{ data?: unknown; error?: unknown }>;

function fakeSupabase(rpc: Rpc, orderStatus: string | null = "pending") {
  const maybeSingle = vi.fn().mockResolvedValue({
    data: orderStatus === null ? null : { status: orderStatus },
    error: null,
  });
  const eq = vi.fn(() => ({ maybeSingle }));
  const select = vi.fn(() => ({ eq }));
  const from = vi.fn(() => ({ select }));
  return { rpc: vi.fn(rpc), from };
}

function mockSupabase(client: ReturnType<typeof fakeSupabase>): void {
  vi.mocked(createClient).mockResolvedValue(client as never);
}

const statusChange = (): QueuedOperation => ({
  opId: OP_ID,
  createdAt: CREATED,
  kind: "set_status",
  orderId: ORDER_ID,
  status: "ready",
  baseStatus: "pending",
});

describe("applyQueuedOperation", () => {
  beforeEach(() => {
    vi.mocked(createClient).mockReset();
  });

  it("refuses an invalid change without touching the database", async () => {
    const bad = { ...statusChange(), status: "delivered" } as QueuedOperation;
    const client = fakeSupabase(async () => ({ data: null }));
    mockSupabase(client);

    const outcome = await applyQueuedOperation(bad);

    expect(outcome).toEqual({
      state: "rejected",
      message: "Mark the order delivered when you are online.",
    });
    expect(client.rpc).not.toHaveBeenCalled();
  });

  it("returns the stored result for a change that was already saved, without writing it again", async () => {
    const stored = { state: "done", serverOrderId: ORDER_ID, orderNo: 9 };
    const client = fakeSupabase(async (name) =>
      name === "claim_sync_operation"
        ? { data: { state: "done", result: stored } }
        : { data: null },
    );
    mockSupabase(client);

    const outcome = await applyQueuedOperation(statusChange());

    expect(outcome).toEqual(stored);
    expect(client.rpc).toHaveBeenCalledTimes(1);
    expect(client.rpc).toHaveBeenCalledWith("claim_sync_operation", {
      p_op: OP_ID,
      p_kind: "set_status",
    });
  });

  it("asks a person to check a change that an earlier attempt may have half-saved", async () => {
    const client = fakeSupabase(async () => ({
      data: { state: "in_progress" },
    }));
    mockSupabase(client);

    const outcome = await applyQueuedOperation(statusChange());

    expect(outcome.state).toBe("review");
    expect(client.rpc).not.toHaveBeenCalledWith(
      "set_order_status",
      expect.anything(),
    );
  });

  it("saves a new order and records its number with the result", async () => {
    const client = fakeSupabase(async (name) => {
      if (name === "claim_sync_operation")
        return { data: { state: "claimed" } };
      if (name === "create_order")
        return { data: { id: ORDER_ID, order_no: 12 } };
      return { data: null };
    });
    mockSupabase(client);

    const op: QueuedOperation = {
      opId: OP_ID,
      createdAt: CREATED,
      kind: "create_order",
      tempOrderId: "22222222-2222-4222-8222-222222222222",
      values: {
        phone: "03001234567",
        name: "Ali Khan",
        address: "",
        rx_source: "none",
        rx: { r: EMPTY_EYE, l: EMPTY_EYE },
        prescribed_by: "",
        checked_by: "",
        items: [
          {
            item_id: ITEM_ID,
            description: "Frame",
            qty: "1",
            price: "2500",
            cost: "",
          },
        ],
        lens_source: "stock",
        lab_name: "",
        order_date: "2026-12-20",
        delivery_date: "",
        discount: "",
        advance: "",
        method: "cash",
        remarks: "",
      },
    };

    const outcome = await applyQueuedOperation(op);

    expect(outcome).toEqual({
      state: "done",
      serverOrderId: ORDER_ID,
      orderNo: 12,
    });
    expect(client.rpc).toHaveBeenCalledWith(
      "finish_sync_operation",
      expect.objectContaining({ p_op: OP_ID, p_result: outcome }),
    );
  });

  it("reports a refusal from the database to the device and records it", async () => {
    const client = fakeSupabase(async (name) => {
      if (name === "claim_sync_operation")
        return { data: { state: "claimed" } };
      if (name === "set_order_status")
        return {
          error: { code: "P0001", message: "This order is cancelled." },
        };
      return { data: null };
    });
    mockSupabase(client);

    const outcome = await applyQueuedOperation(statusChange());

    expect(outcome).toEqual({
      state: "rejected",
      message: "This order is cancelled.",
    });
    expect(client.rpc).toHaveBeenCalledWith(
      "finish_sync_operation",
      expect.objectContaining({ p_op: OP_ID }),
    );
  });

  it("releases the claim when the database cannot be reached, so the change is sent again", async () => {
    const client = fakeSupabase(async (name) => {
      if (name === "claim_sync_operation")
        return { data: { state: "claimed" } };
      if (name === "set_order_status")
        return { error: { message: "fetch failed" } };
      return { data: null };
    });
    mockSupabase(client);

    const outcome = await applyQueuedOperation(statusChange());

    expect(outcome.state).toBe("retry");
    expect(client.rpc).toHaveBeenCalledWith("release_sync_operation", {
      p_op: OP_ID,
    });
    expect(client.rpc).not.toHaveBeenCalledWith(
      "finish_sync_operation",
      expect.anything(),
    );
  });
});
