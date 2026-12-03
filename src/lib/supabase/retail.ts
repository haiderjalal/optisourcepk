import { createServerClient } from "@supabase/ssr";
import type { SupabaseClient } from "@supabase/supabase-js";
import { supabaseAnonKey, supabaseUrl } from "./env";
import { getSupabaseServerOptions } from "./server";
import type { RetailDatabase } from "@/types/retail-database";

/**
 * Per-request Supabase client that reads and writes the `retail` schema.
 *
 * The schema must be listed under the project's exposed schemas, or PostgREST
 * refuses the request. Same session cookies and login as `/shop`: the schema is
 * the only difference.
 */
export async function getRetailSupabaseClient(): Promise<
  SupabaseClient<RetailDatabase, "retail">
> {
  return createServerClient<RetailDatabase, "retail">(
    supabaseUrl(),
    supabaseAnonKey(),
    { ...(await getSupabaseServerOptions()), db: { schema: "retail" } },
  );
}
