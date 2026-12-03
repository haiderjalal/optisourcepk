"use server";

import { redirect } from "next/navigation";

import { logger } from "@/retail/lib/logger";
import { createClient } from "@/retail/lib/supabase/server";

/**
 * Sign out of the retail app. Sign-in happens on the shared `/shop/login` page:
 * one owner login covers both sections.
 */
export async function signOut(): Promise<void> {
  const supabase = await createClient();
  const { data } = await supabase.auth.getUser();
  await supabase.auth.signOut();
  if (data.user) logger.info("Signed out", { event: "signout", user_id: data.user.id });
  redirect("/shop/login");
}
