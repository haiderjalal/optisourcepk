import type { SupabaseClient } from "@supabase/supabase-js";

import { logger } from "@/retail/lib/logger";

/**
 * Each scope has a fixed limit and window, defined in the database (count_attempt). A caller
 * picks the scope, never the numbers, so it cannot loosen its own limit.
 */
export type RateLimitScope = "sign_in_ip" | "sign_in_account" | "sign_up_ip" | "invoice_ip";

/**
 * True while the caller is inside its allowance. The count lives in Postgres so every
 * serverless instance shares it. If the check itself fails, the request is allowed and the
 * failure logged: a database hiccup must not lock staff out.
 */
export async function withinRateLimit(supabase: Pick<SupabaseClient, "rpc">, scope: RateLimitScope, key: string): Promise<boolean> {
  const { data, error } = await supabase.rpc("count_attempt", { p_scope: scope, p_key: key });
  if (error) {
    logger.error("Rate limit check failed", { code: error.code });
    return true;
  }
  return data === true;
}
