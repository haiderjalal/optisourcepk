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
}

/** Empty the batch, once it has been sent to the lab. */
export async function clearRxBatchAction(): Promise<void> {
  await requireUser();

  await clearRxBatch();
  revalidatePath("/shop/rx");
}
