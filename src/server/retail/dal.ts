import "server-only";

import { cache } from "react";
import { redirect } from "next/navigation";
import type { SupabaseClient } from "@supabase/supabase-js";
import { getRetailSupabaseClient } from "@/lib/supabase/retail";
import type { RetailDatabase } from "@/types/retail-database";

/**
 * Data access layer for `/retail`. Mirrors `src/server/shop/dal.ts`: the session
 * is re-verified here for every entry point, because `proxy.ts` is only a
 * redirect and not the security boundary.
 */

export interface RetailSession {
  user: { id: string; email: string | null };
  supabase: SupabaseClient<RetailDatabase, "retail">;
}

export const requireRetailUser = cache(async (): Promise<RetailSession> => {
  const supabase = await getRetailSupabaseClient();
  const { data } = await supabase.auth.getClaims();
  const claims = data?.claims;

  // Same rule as the wholesale back-office: anonymous sessions count as signed out.
  if (!claims?.sub || claims.is_anonymous === true) redirect("/shop/login");

  return {
    user: {
      id: claims.sub,
      email: typeof claims.email === "string" ? claims.email : null,
    },
    supabase,
  };
});
