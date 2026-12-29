import { NextResponse } from "next/server";
import { z } from "zod";

import { logger } from "@/lib/logger";
import { clientKey, rateLimit } from "@/lib/rateLimit";
import { readJsonBody } from "@/lib/request-body";
import { firstOrderSchema } from "@/lib/validations/first-order";
import { submitFirstOrder } from "@/services/first-order.service";
import type { ApiResponse } from "@/types/api";

type Body = ApiResponse<{ reference: string }>;

/** A few short fields and one prescription: far below an inquiry's voice note. */
const MAX_BODY_BYTES = 16 * 1024;
const RATE_LIMIT = { limit: 5, windowMs: 10 * 60 * 1000 };

const RECEIVED_MESSAGE =
  "Thank you. We have received your request and will contact you on WhatsApp to confirm your 50% first-order discount.";
const NOT_DELIVERED_MESSAGE =
  "We could not send your request just now. Please try again in a moment, or WhatsApp us directly.";

/**
 * POST /api/first-order: a first-order request from the QR card.
 *
 * The handler stays thin: rate limit, read, validate, hand to the service.
 */
export async function POST(request: Request): Promise<NextResponse<Body>> {
  const limit = rateLimit(`first-order:${clientKey(request)}`, RATE_LIMIT);

  if (!limit.allowed) {
    logger.warn("First-order requests throttled", {
      retryAfterSeconds: limit.retryAfter,
    });
    return NextResponse.json(
      {
        success: false,
        message: "That is a lot of requests in a short time. Please try again shortly.",
      },
      { status: 429, headers: { "Retry-After": String(limit.retryAfter) } },
    );
  }

  const body = await readJsonBody(request, MAX_BODY_BYTES);

  if (!body.ok) {
    const message =
      body.status === 413
        ? "That request is too large. Please shorten the prescription."
        : "We could not read that request.";
    return NextResponse.json({ success: false, message }, { status: body.status });
  }

  const parsed = firstOrderSchema.safeParse(body.value);

  if (!parsed.success) {
    return NextResponse.json(
      {
        success: false,
        message: "Please check the highlighted fields and try again.",
        errors: z.flattenError(parsed.error).fieldErrors as Record<string, string[]>,
      },
      { status: 422 },
    );
  }

  // Honeypot: answer as if it worked, so the bot learns nothing.
  if (parsed.data.company) {
    logger.warn("First-order request rejected by honeypot");
    return NextResponse.json({ success: true, message: RECEIVED_MESSAGE });
  }

  try {
    const outcome = await submitFirstOrder(parsed.data);

    if (!outcome.delivered) {
      return NextResponse.json(
        { success: false, message: NOT_DELIVERED_MESSAGE },
        { status: 503 },
      );
    }

    return NextResponse.json({
      success: true,
      message: RECEIVED_MESSAGE,
      data: { reference: outcome.reference },
    });
  } catch (error) {
    logger.error("First-order submission failed", {
      reason: error instanceof Error ? error.message : "unknown",
    });
    return NextResponse.json(
      { success: false, message: NOT_DELIVERED_MESSAGE },
      { status: 500 },
    );
  }
}
