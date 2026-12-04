import { createServerClient } from "@supabase/ssr";

import { getSupabaseServerOptions } from "@/lib/supabase/server";
import { supabaseEnv } from "@/retail/lib/supabase/env";

/**
 * Per-request client for the retail app. Same project, same session cookies as
 * `/shop`; every query targets the `retail` schema, where the OpticShop tables live.
 */
export async function createClient() {
  const { url, key } = supabaseEnv();

  return createServerClient(url, key, {
    ...(await getSupabaseServerOptions()),
    db: { schema: "retail" },
  });
}
