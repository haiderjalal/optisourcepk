import { logger } from "@/retail/lib/logger";
import { createClient } from "@/retail/lib/supabase/server";
import { checkOperationPayload } from "@/retail/lib/validations/offline.schema";
import {
  orderSchema,
  paymentSchema,
  statusSchema,
  toCreateOrderPayload,
} from "@/retail/lib/validations/order.schema";
import { expenseSchema } from "@/retail/lib/validations/shop.schema";

import type { QueuedOperation } from "@/retail/lib/validations/offline.schema";

type SupabaseClient = Awaited<ReturnType<typeof createClient>>;

/** What the device learns about one queued change. */
export type SyncOutcome =
  /** Saved. `serverOrderId` replaces the device's temporary id for a new order. */
  | {
      state: "done";
      serverOrderId?: string;
      orderNo?: number;
      warning?: string;
    }
  /** Refused for a reason a retry will not fix; the device shows it for review. */
  | { state: "rejected"; message: string }
  /** An earlier attempt may be half-done. A person must check before anything is sent again. */
  | { state: "review"; message: string }
  /** Not saved, and worth sending again later (for example, the database was unreachable). */
  | { state: "retry"; message: string };

const RETRY_MESSAGE =
  "Could not reach the shop database. The change will be sent again.";
const IN_PROGRESS_MESSAGE =
  "This change may already be partly saved. Check the orders and stock before discarding it here.";

interface DbError {
  code?: string;
  message: string;
}

/**
 * Applies one queued change exactly once. The change is claimed in the sync log
 * first, so a repeated request returns the stored result instead of writing again.
 */
export async function applyQueuedOperation(
  op: QueuedOperation,
): Promise<SyncOutcome> {
  const check = checkOperationPayload(op);
  if (!check.ok) return { state: "rejected", message: check.message };

  const supabase = await createClient();
  const claim = await supabase.rpc("claim_sync_operation", {
    p_op: op.opId,
    p_kind: op.kind,
  });
  if (claim.error) return retryFrom(claim.error, "claim");

  const claimed = claim.data as { state: string; result?: SyncOutcome };
  if (claimed.state === "done" && claimed.result) return claimed.result;
  if (claimed.state === "in_progress")
    return { state: "review", message: IN_PROGRESS_MESSAGE };

  const outcome = await runOperation(supabase, op);
  if (outcome.state === "retry") {
    await supabase.rpc("release_sync_operation", { p_op: op.opId });
    return outcome;
  }

  const finished = await supabase.rpc("finish_sync_operation", {
    p_op: op.opId,
    p_result: outcome,
  });
  if (finished.error) {
    // The change is written but not recorded, so a retry could repeat it. Log loudly for a person to check.
    logger.error("Sync result not recorded", {
      kind: op.kind,
      code: finished.error.code,
    });
  }
  return outcome;
}

async function runOperation(
  supabase: SupabaseClient,
  op: QueuedOperation,
): Promise<SyncOutcome> {
  switch (op.kind) {
    case "create_order": {
      const parsed = orderSchema.safeParse(op.values);
      if (!parsed.success)
        return {
          state: "rejected",
          message: "Check the order details and try again.",
        };
      const { data, error } = await supabase.rpc("create_order", {
        p: toCreateOrderPayload(parsed.data),
      });
      if (error) return failure(error, "Unable to save the order.");
      const saved = data as { id: string; order_no: number };
      return {
        state: "done",
        serverOrderId: saved.id,
        orderNo: saved.order_no,
      };
    }

    case "add_payment": {
      const parsed = paymentSchema.safeParse({
        order_id: op.orderId,
        amount: op.amount,
        method: op.method,
      });
      if (!parsed.success)
        return {
          state: "rejected",
          message: "Check the payment and try again.",
        };
      // The payment id is the change's own id, so a repeat insert cannot record the money twice.
      const { error } = await supabase.from("payments").insert({
        id: op.opId,
        order_id: parsed.data.order_id,
        amount: parsed.data.amount,
        method: parsed.data.method,
      });
      if (error) return failure(error, "Unable to record the payment.");
      return { state: "done" };
    }

    case "set_status": {
      const parsed = statusSchema.safeParse({
        order_id: op.orderId,
        status: op.status,
      });
      if (!parsed.success)
        return {
          state: "rejected",
          message: "Check the status and try again.",
        };

      const current = await supabase
        .from("orders")
        .select("status")
        .eq("id", op.orderId)
        .maybeSingle();
      if (current.error)
        return failure(current.error, "Unable to update the order.");
      if (!current.data)
        return { state: "rejected", message: "That order no longer exists." };

      const before = current.data.status as string;
      const { error } = await supabase.rpc("set_order_status", {
        p_order: op.orderId,
        p_status: parsed.data.status,
      });
      if (error) return failure(error, "Unable to update the order.");

      const changedElsewhere = before !== op.baseStatus && before !== op.status;
      return changedElsewhere
        ? {
            state: "done",
            warning: `Another device had already changed this order to "${before}". Your status was applied.`,
          }
        : { state: "done" };
    }

    case "add_expense": {
      const parsed = expenseSchema.safeParse({
        spent_on: op.spent_on,
        category: op.category,
        note: op.note,
        amount: op.amount,
        method: op.method,
      });
      if (!parsed.success)
        return {
          state: "rejected",
          message: "Check the expense and try again.",
        };
      const { error } = await supabase.from("expenses").insert({
        id: op.opId,
        spent_on: parsed.data.spent_on,
        category: parsed.data.category,
        note: parsed.data.note || null,
        amount: parsed.data.amount,
        method: parsed.data.method,
      });
      if (error) return failure(error, "Unable to save the expense.");
      return { state: "done" };
    }

    case "adjust_stock": {
      const { data, error } = await supabase.rpc("adjust_stock", {
        p_item: op.itemId,
        p_delta: op.delta,
      });
      if (error) return failure(error, "Unable to change the stock count.");
      const qty = Number(data);
      return qty < 0
        ? {
            state: "done",
            warning: "This item is now below zero in stock. Check the count.",
          }
        : { state: "done" };
    }
  }
}

/** Database messages written for staff (P0001 and similar) are safe to show; anything else is logged. */
function failure(error: DbError, fallback: string): SyncOutcome {
  if (error.code === "P0001" || error.code === "P0003")
    return { state: "rejected", message: error.message };
  if (error.code === "42501")
    return {
      state: "rejected",
      message: "Your account does not have access to do that.",
    };
  if (error.code?.startsWith("23") || error.code?.startsWith("22")) {
    return {
      state: "rejected",
      message:
        "This change does not fit the shop's records. Check it and try again.",
    };
  }
  return retryFrom(error, fallback);
}

function retryFrom(error: DbError, context: string): SyncOutcome {
  logger.error("Sync could not reach the database", {
    context,
    code: error.code,
  });
  return { state: "retry", message: RETRY_MESSAGE };
}
