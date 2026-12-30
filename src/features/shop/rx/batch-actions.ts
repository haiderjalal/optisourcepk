"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireUser } from "@/server/shop/dal";
import {
  addRxToBatch,
  clearRxBatch,
  removeRxFromBatch,
} from "@/services/shop/rx-batch.service";

const orderSchema = z.object({ orderId: z.uuid() });

/** Save an RX order to the shop's batch, or take it out again. */
export async function toggleRxBatchAction(formData: FormData): Promise<void> {
  await requireUser();

  const parsed = orderSchema.safeParse({ orderId: formData.get("orderId") });
  if (!parsed.success) return;

  const remove = formData.get("remove") === "true";
  if (remove) {
    await removeRxFromBatch(parsed.data.orderId);
  } else {
    await addRxToBatch(parsed.data.orderId);
  }
  revalidatePath("/shop/rx");
  revalidatePath("/shop/orders", "layout");
}

const sentSchema = z.object({
  orderIds: z.array(z.uuid()).min(1).max(50),
});

/**
 * Save the RX orders in a message just sent to the lab, in the order they were
 * sent, so the batch follows the sends.
 */
export async function saveSentRxToBatchAction(orderIds: string[]): Promise<void> {
  await requireUser();

  const parsed = sentSchema.safeParse({ orderIds });
  if (!parsed.success) return;

  for (const orderId of parsed.data.orderIds) {
    await addRxToBatch(orderId);
  }
  revalidatePath("/shop/rx");
  revalidatePath("/shop/orders", "layout");
}

/** Empty the batch, once it has been sent to the lab. */
export async function clearRxBatchAction(): Promise<void> {
  await requireUser();

  await clearRxBatch();
  revalidatePath("/shop/rx");
  revalidatePath("/shop/orders", "layout");
}
