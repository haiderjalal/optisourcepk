"use server";

import { revalidatePath } from "next/cache";

import { fromDbError, fromZodError } from "@/retail/lib/action-result";
import { logger } from "@/retail/lib/logger";
import { imageTypeFromHeader, MAX_LOGO_BYTES } from "@/retail/lib/security/upload";
import { createClient } from "@/retail/lib/supabase/server";
import { settingsSchema } from "@/retail/lib/validations/shop.schema";

import type { ActionResult } from "@/retail/types/domain";

const FIELDS = [
  "shop_name",
  "tagline",
  "phone",
  "email",
  "address",
  "brand_color",
  "currency",
  "country_code",
  "timezone",
  "delivery_days",
  "invoice_note",
] as const;

export async function updateSettings(_prev: ActionResult | null, form: FormData): Promise<ActionResult> {
  const parsed = settingsSchema.safeParse(Object.fromEntries(FIELDS.map((f) => [f, String(form.get(f) ?? "")])));
  if (!parsed.success) return fromZodError(parsed.error);

  const supabase = await createClient();

  // Shop identity and the logo belong to the owner. The database enforces this too.
  const { data: isOwner, error: ownerError } = await supabase.rpc("is_owner");
  if (ownerError) {
    logger.error("Owner check failed", { code: ownerError.code });
    return { ok: false, message: "Unable to save settings. Please try again." };
  }
  if (isOwner !== true) {
    logger.warn("Settings change refused: not the owner", { event: "settings_refused" });
    return { ok: false, message: "Only the shop owner can change these settings." };
  }

  const values = Object.fromEntries(Object.entries(parsed.data).map(([k, v]) => [k, v === "" ? null : v]));
  const update: Record<string, unknown> = values;

  const logo = form.get("logo");
  if (logo instanceof File && logo.size > 0) {
    if (logo.size > MAX_LOGO_BYTES) return { ok: false, message: "The logo must be under 1 MB." };
    const type = imageTypeFromHeader(new Uint8Array(await logo.slice(0, 4).arrayBuffer()));
    if (!type) {
      logger.warn("Logo refused: not a PNG or JPEG", { event: "upload_refused", bytes: logo.size });
      return { ok: false, message: "The logo must be a PNG or JPG image." };
    }

    // A new file name each time so browsers and invoices never show a cached old logo.
    const path = `logo-${Date.now()}.${type === "png" ? "png" : "jpg"}`;
    const { error: uploadError } = await supabase.storage.from("branding").upload(path, logo, { contentType: `image/${type}` });
    if (uploadError) {
      logger.error("Logo upload failed", { detail: uploadError.message });
      return { ok: false, message: "Unable to upload the logo. Please try again." };
    }
    update.logo_url = supabase.storage.from("branding").getPublicUrl(path).data.publicUrl;
  } else if (form.get("remove_logo") === "on") {
    update.logo_url = null;
  }

  const { error } = await supabase.from("settings").update(update).eq("id", true);
  if (error) return fromDbError(error, "Unable to save settings.");

  revalidatePath("/retail", "layout");
  return { ok: true, message: "Settings saved." };
}
