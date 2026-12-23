"use server";

import { revalidatePath } from "next/cache";

import { requireUser } from "@/server/shop/dal";
import { rxLensNameSchema } from "@/lib/validations/shop/rx-lens";
import { archiveProduct, renameRxLens } from "@/services/shop/product.service";

export interface RxLensState {
  error?: string;
  saved?: boolean;
}

function refreshLensViews() {
  revalidatePath("/shop/rx/lenses");
  revalidatePath("/shop/rx/new");
  revalidatePath("/shop/rx");
}

export async function renameRxLensAction(
  _previous: RxLensState,
  formData: FormData,
): Promise<RxLensState> {
  await requireUser();

  const parsed = rxLensNameSchema.safeParse({
    id: formData.get("id") ?? "",
    name: formData.get("name") ?? "",
  });
  if (!parsed.success) {
    return {
      error: parsed.error.issues[0]?.message ?? "Check the description.",
    };
  }

  try {
    await renameRxLens(parsed.data.id, parsed.data.name);
  } catch (error) {
    return {
      error: error instanceof Error ? error.message : "Could not save that.",
    };
  }

  refreshLensViews();
  return { saved: true };
}

/** Removes a description from the suggestions. The row is kept, so old orders still show it. */
export async function removeRxLensAction(formData: FormData): Promise<void> {
  await requireUser();

  const id = formData.get("id");
  if (typeof id !== "string" || !id) return;

  await archiveProduct(id);
  refreshLensViews();
}
