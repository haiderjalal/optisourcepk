import "server-only";

import { requireUser } from "@/server/shop/dal";
import { describePostgresError } from "@/services/shop/errors";
import type { Order, OrderLine } from "@/types/database";

/** One saved RX order, with its lines and the shop it is billed to. */
export interface RxBatchJob {
  order: Order;
  lines: OrderLine[];
  shopName: string;
}

const SAVE_ERROR = "That order is not an RX order that can be saved.";

/**
 * The shop's saved RX batch, in the order each order was saved. Voided orders
 * are left out here; they stay saved until removed.
 */
export async function listRxBatch(): Promise<RxBatchJob[]> {
  const { supabase } = await requireUser();

  const { data: saved, error: savedError } = await supabase
    .from("rx_batch_orders")
    .select("order_id")
    .order("added_at");
  if (savedError) {
    throw new Error(describePostgresError(savedError, "load the RX batch"));
  }

  const savedIds = (saved ?? []).map((row) => row.order_id);
  if (savedIds.length === 0) return [];

  const { data: orders, error: orderError } = await supabase
    .from("orders")
    .select("*")
    .in("id", savedIds)
    .is("voided_at", null);
  if (orderError) {
    throw new Error(describePostgresError(orderError, "load the RX batch"));
  }

  const liveOrders = orders ?? [];
  if (liveOrders.length === 0) return [];

  const [lines, customers] = await Promise.all([
    supabase
      .from("order_lines")
      .select("*")
      .in(
        "order_id",
        liveOrders.map((order) => order.id),
      )
      .order("line_no"),
    supabase
      .from("customers")
      .select("id, shop_name")
      .in(
        "id",
        liveOrders.map((order) => order.bill_to_customer_id),
      ),
  ]);
  if (lines.error || customers.error) {
    throw new Error(
      describePostgresError(lines.error ?? customers.error, "load the RX batch"),
    );
  }

  const shopById = new Map(
    (customers.data ?? []).map((customer) => [customer.id, customer.shop_name]),
  );
  const orderIndex = new Map(savedIds.map((id, index) => [id, index]));

  return liveOrders
    .sort((a, b) => (orderIndex.get(a.id) ?? 0) - (orderIndex.get(b.id) ?? 0))
    .map((order) => ({
      order,
      lines: (lines.data ?? []).filter((line) => line.order_id === order.id),
      shopName: shopById.get(order.bill_to_customer_id) ?? "—",
    }));
}

/** Save an RX order to the batch. Saving it twice is harmless. */
export async function addRxToBatch(orderId: string): Promise<void> {
  const { supabase, user } = await requireUser();

  const { data: order, error: orderError } = await supabase
    .from("orders")
    .select("id, is_rx, voided_at")
    .eq("id", orderId)
    .maybeSingle();
  if (orderError) {
    throw new Error(describePostgresError(orderError, "save to the RX batch"));
  }
  if (!order || !order.is_rx || order.voided_at) throw new Error(SAVE_ERROR);

  const { error } = await supabase.from("rx_batch_orders").upsert(
    { order_id: orderId, added_by: user.id },
    { onConflict: "order_id", ignoreDuplicates: true },
  );
  if (error) {
    throw new Error(describePostgresError(error, "save to the RX batch"));
  }
}

/** Take one order out of the batch. The order itself is untouched. */
export async function removeRxFromBatch(orderId: string): Promise<void> {
  const { supabase } = await requireUser();

  const { error } = await supabase
    .from("rx_batch_orders")
    .delete()
    .eq("order_id", orderId);
  if (error) {
    throw new Error(describePostgresError(error, "remove from the RX batch"));
  }
}

/** Empty the batch, for example once it has been sent to the lab. */
export async function clearRxBatch(): Promise<void> {
  const { supabase } = await requireUser();

  const { error } = await supabase
    .from("rx_batch_orders")
    .delete()
    .not("order_id", "is", null);
  if (error) {
    throw new Error(describePostgresError(error, "clear the RX batch"));
  }
}
