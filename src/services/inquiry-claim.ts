import { logger } from "@/lib/logger";
import { getSupabaseServerClient } from "@/lib/supabase/server";

export type ClaimResult =
  /** First time this request id arrived: the inquiry should be emailed. */
  | { state: "new" }
  /** Already received under another reference: do not email it again. */
  | { state: "duplicate"; reference: string }
  /** The database has no claim function yet (migration not applied). */
  | { state: "unavailable" };

/** Postgres "undefined_function" and PostgREST's "function not in schema cache". */
const MISSING_FUNCTION_CODES = new Set(["42883", "PGRST202"]);

/**
 * Records a client's request id so a retried inquiry is emailed only once.
 *
 * Throws on a database failure. The route turns that into a 500, and the
 * visitor's browser keeps the request and sends it again, so nothing is lost.
 */
export async function claimInquiryRequest(
  requestId: string,
  reference: string,
): Promise<ClaimResult> {
  const supabase = await getSupabaseServerClient();
  const { data, error } = await supabase.rpc("claim_inquiry_request", {
    p_request: requestId,
    p_reference: reference,
  });

  if (error) {
    if (MISSING_FUNCTION_CODES.has(error.code)) {
      // Inquiries keep flowing; a repeat is possible until the migration is applied.
      logger.warn("Inquiry duplicate check unavailable", { code: error.code });
      return { state: "unavailable" };
    }
    throw new Error(`Inquiry claim failed: ${error.code ?? "unknown"}`);
  }

  if (typeof data !== "string") {
    throw new Error("Inquiry claim returned no reference");
  }

  return data === reference
    ? { state: "new" }
    : { state: "duplicate", reference: data };
}
