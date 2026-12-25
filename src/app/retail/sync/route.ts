import { NextResponse } from "next/server";

import { applyQueuedOperation } from "@/retail/features/offline/syncOperations";
import { logger } from "@/retail/lib/logger";
import { createClient } from "@/retail/lib/supabase/server";
import { queuedOperationSchema } from "@/retail/lib/validations/offline.schema";

const NO_STORE = { "Cache-Control": "no-store" } as const;

/**
 * POST /retail/sync — applies one change made offline. The device sends changes
 * one at a time, in order, so a new order's id is known before its payments.
 * Public to the proxy so a signed-out device gets a JSON 401 it can act on.
 */
export async function POST(request: Request): Promise<NextResponse> {
  const supabase = await createClient();
  const { data, error } = await supabase.auth.getUser();
  if (error || !data.user) {
    return NextResponse.json(
      { success: false, message: "Sign in to send changes." },
      { status: 401, headers: NO_STORE },
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { success: false, message: "That change is not valid." },
      { status: 400, headers: NO_STORE },
    );
  }

  const parsed = queuedOperationSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { success: false, message: "That change is not valid." },
      { status: 400, headers: NO_STORE },
    );
  }

  try {
    const outcome = await applyQueuedOperation(parsed.data);
    const status = outcome.state === "retry" ? 503 : 200;
    return NextResponse.json(
      {
        success: outcome.state !== "retry",
        message: "Change processed.",
        data: outcome,
      },
      { status, headers: NO_STORE },
    );
  } catch (cause) {
    logger.error("Sync failed", {
      reason: cause instanceof Error ? cause.name : "unknown",
    });
    return NextResponse.json(
      {
        success: false,
        message: "Could not send the change. It will be tried again.",
      },
      { status: 503, headers: NO_STORE },
    );
  }
}
