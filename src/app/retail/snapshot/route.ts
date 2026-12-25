import { NextResponse } from "next/server";

import { buildShopSnapshot } from "@/retail/features/offline/snapshotBuilder";
import { logger } from "@/retail/lib/logger";
import { createClient } from "@/retail/lib/supabase/server";

// Shop data for the offline copy. Never cached by browsers or CDNs: it is
// private and must reflect the current signed-in session.
const NO_STORE = { "Cache-Control": "no-store" } as const;

/**
 * GET /retail/snapshot — the signed-in shop's data for offline use.
 * Authenticates here, because the proxy lets this path through so that a
 * signed-out device gets a JSON 401 instead of a login redirect.
 */
export async function GET(): Promise<NextResponse> {
  const supabase = await createClient();
  const { data, error } = await supabase.auth.getUser();
  if (error || !data.user) {
    return NextResponse.json(
      { success: false, message: "Sign in to load shop data." },
      { status: 401, headers: NO_STORE },
    );
  }

  try {
    const snapshot = await buildShopSnapshot();
    return NextResponse.json(
      { success: true, message: "Shop data loaded.", data: snapshot },
      { headers: NO_STORE },
    );
  } catch (cause) {
    logger.error("Offline copy failed", {
      reason: cause instanceof Error ? cause.message : "unknown",
    });
    return NextResponse.json(
      { success: false, message: "Unable to prepare the offline copy." },
      { status: 500, headers: NO_STORE },
    );
  }
}
