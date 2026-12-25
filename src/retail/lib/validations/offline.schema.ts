import { z } from "zod";

import {
  PAYMENT_METHOD_VALUES,
  isoDate,
} from "@/retail/lib/validations/common";
import {
  orderSchema,
  paymentSchema,
  statusSchema,
} from "@/retail/lib/validations/order.schema";
import { expenseSchema } from "@/retail/lib/validations/shop.schema";

// Changes made offline. The same rules check a change on the device before it is
// queued and on the server before it is written, so the two cannot disagree.

/** Statuses an offline change may set. Delivery takes a payment, so it waits for a connection. */
const OFFLINE_STATUSES = ["pending", "at_lab", "ready", "cancelled"] as const;
const ALL_STATUSES = [
  "pending",
  "at_lab",
  "ready",
  "delivered",
  "cancelled",
] as const;
export const STOCK_ADJUST_LIMIT = 100;

const envelope = {
  opId: z.uuid(),
  createdAt: z.string().max(40),
};

export const queuedOperationSchema = z.discriminatedUnion("kind", [
  z.object({
    ...envelope,
    kind: z.literal("create_order"),
    tempOrderId: z.uuid(),
    values: z.record(z.string(), z.unknown()),
  }),
  z.object({
    ...envelope,
    kind: z.literal("add_payment"),
    orderId: z.uuid(),
    amount: z.string().max(20),
    method: z.enum(PAYMENT_METHOD_VALUES),
  }),
  z.object({
    ...envelope,
    kind: z.literal("set_status"),
    orderId: z.uuid(),
    status: z.enum(ALL_STATUSES),
    /** The status the device last saw. A different status on the server means another device changed it. */
    baseStatus: z.enum(ALL_STATUSES),
  }),
  z.object({
    ...envelope,
    kind: z.literal("add_expense"),
    spent_on: isoDate,
    category: z.string().max(60),
    note: z.string().max(300),
    amount: z.string().max(20),
    method: z.enum(PAYMENT_METHOD_VALUES),
  }),
  z.object({
    ...envelope,
    kind: z.literal("adjust_stock"),
    itemId: z.uuid(),
    delta: z
      .number()
      .int()
      .min(-STOCK_ADJUST_LIMIT)
      .max(STOCK_ADJUST_LIMIT)
      .refine((n) => n !== 0, "Enter a change in stock"),
  }),
]);

export type QueuedOperation = z.infer<typeof queuedOperationSchema>;
export type QueuedOperationKind = QueuedOperation["kind"];

/** Checks the fields of a queued change against the same rules the online forms use. */
export function checkOperationPayload(
  op: QueuedOperation,
): { ok: true } | { ok: false; message: string } {
  const result = (() => {
    switch (op.kind) {
      case "create_order":
        return orderSchema.safeParse(op.values);
      case "add_payment":
        return paymentSchema.safeParse({
          order_id: op.orderId,
          amount: op.amount,
          method: op.method,
        });
      case "set_status":
        if (op.status === "delivered") {
          return {
            success: false as const,
            error: {
              issues: [
                { message: "Mark the order delivered when you are online." },
              ],
            },
          };
        }
        return statusSchema.safeParse({
          order_id: op.orderId,
          status: op.status,
        });
      case "add_expense":
        return expenseSchema.safeParse({
          spent_on: op.spent_on,
          category: op.category,
          note: op.note,
          amount: op.amount,
          method: op.method,
        });
      case "adjust_stock":
        return { success: true as const, data: op };
    }
  })();

  if (result.success) return { ok: true };
  const message =
    result.error.issues[0]?.message ?? "Check the details and try again.";
  return { ok: false, message };
}

export const OFFLINE_STATUS_VALUES = OFFLINE_STATUSES;
