import { after, NextResponse } from "next/server";
import { z } from "zod";
import { logger } from "@/lib/logger";
import { clientKey, rateLimit } from "@/lib/rateLimit";
import { readJsonBody } from "@/lib/request-body";
import {
  inquiryRequestIdSchema,
  inquirySchema,
} from "@/lib/validations/inquiry";
import {
  acceptInquiry,
  notifyInquiry,
  type AcceptedInquiry,
} from "@/services/inquiry.service";
import { claimInquiryRequest } from "@/services/inquiry-claim";
import type { ApiResponse } from "@/types/api";

type Body = ApiResponse<Pick<AcceptedInquiry, "reference">>;

const RECEIVED_MESSAGE =
  "Your inquiry has been received. We will be in touch within one working day. If you do not hear from us, please call us directly.";

/**
 * Reads the optional request id a device sends on every retry. Returns `ok: false`
 * only when an id is present but malformed, which a correct client never sends.
 */
function readRequestId(
  value: unknown,
): { ok: true; requestId?: string } | { ok: false } {
  if (typeof value !== "object" || value === null || !("requestId" in value)) {
    return { ok: true };
  }
  if (value.requestId === undefined) return { ok: true };

  const parsed = inquiryRequestIdSchema.safeParse(value.requestId);
  return parsed.success ? { ok: true, requestId: parsed.data } : { ok: false };
}

/** Room for a 90-second voice message (about 480 KB encoded) plus the text fields. */
const MAX_BODY_BYTES = 1024 * 1024;

/**
 * POST /api/inquiries — accept a trade inquiry.
 *
 * The handler stays thin on purpose: parse, rate limit, validate, hand to the
 * service. Every business decision lives in `inquiry.service.ts`.
 */
export async function POST(request: Request): Promise<NextResponse<Body>> {
  const limit = rateLimit(`inquiry:${clientKey(request)}`);

  if (!limit.allowed) {
    logger.warn("Inquiry throttled", { retryAfterSeconds: limit.retryAfter });
    return NextResponse.json(
      {
        success: false,
        message:
          "That is a lot of inquiries in a short time. Please try again shortly, or call us directly.",
      },
      { status: 429, headers: { "Retry-After": String(limit.retryAfter) } },
    );
  }

  const body = await readJsonBody(request, MAX_BODY_BYTES);

  if (!body.ok) {
    const message =
      body.status === 413
        ? "That request is too large. Please shorten your notes or split the list."
        : "We could not read that request.";

    return NextResponse.json(
      { success: false, message },
      { status: body.status },
    );
  }

  const requestIdField = readRequestId(body.value);

  if (!requestIdField.ok) {
    return NextResponse.json(
      { success: false, message: "We could not read that request." },
      { status: 422 },
    );
  }

  const parsed = inquirySchema.safeParse(body.value);

  if (!parsed.success) {
    return NextResponse.json(
      {
        success: false,
        message: "Please check the highlighted fields and try again.",
        errors: z.flattenError(parsed.error).fieldErrors as Record<
          string,
          string[]
        >,
      },
      { status: 422 },
    );
  }

  // Honeypot: accept silently so the bot learns nothing from the response.
  if (parsed.data.company) {
    logger.warn("Inquiry rejected by honeypot");
    return NextResponse.json({
      success: true,
      message: "Thank you — your inquiry has been received.",
    });
  }

  try {
    const accepted = acceptInquiry(parsed.data);

    // A retried request (same id) is not emailed again: return the reference it was given.
    if (requestIdField.requestId) {
      const claim = await claimInquiryRequest(
        requestIdField.requestId,
        accepted.reference,
      );
      if (claim.state === "duplicate") {
        return NextResponse.json({
          success: true,
          message: RECEIVED_MESSAGE,
          data: { reference: claim.reference },
        });
      }
    }

    // Delivery runs after the response is sent, so a slow email provider never
    // holds the visitor's request open. `notifyInquiry` logs its own failures,
    // and the reference is in the log either way.
    after(() => notifyInquiry(parsed.data, accepted));

    return NextResponse.json({
      success: true,
      message: RECEIVED_MESSAGE,
      data: { reference: accepted.reference },
    });
  } catch (error) {
    logger.error("Inquiry submission failed", {
      reason: error instanceof Error ? error.message : "unknown",
    });

    return NextResponse.json(
      {
        success: false,
        message:
          "We could not submit your inquiry just now. Please try again, or reach us on WhatsApp.",
      },
      { status: 500 },
    );
  }
}
