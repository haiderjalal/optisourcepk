import { createHash, timingSafeEqual } from "node:crypto";

import { NextResponse } from "next/server";

import { logger } from "@/lib/logger";
import { readJsonBody } from "@/lib/request-body";
import {
  voiceFieldErrors,
  voiceSubmissionSchema,
} from "@/lib/validations/voice-assistant";
import { submitVoiceRequest } from "@/services/voice-submission.service";
import type { ApiResponse } from "@/types/api";

type Body = ApiResponse<{ reference: string }>;

/** A full request from the voice agent: a few short fields, far below the trade inquiry limit. */
const MAX_BODY_BYTES = 16 * 1024;

const RECEIVED_MESSAGE =
  "Your request has been received. We will contact you on WhatsApp to confirm.";
const NOT_DELIVERED_MESSAGE =
  "We could not send your request just now. Please try again in a moment, or WhatsApp us directly.";

/**
 * Compares two secrets without leaking their length or content through timing.
 * Both sides are hashed first, so the buffers are always the same length.
 */
function secretMatches(provided: string, expected: string): boolean {
  const providedDigest = createHash("sha256").update(provided).digest();
  const expectedDigest = createHash("sha256").update(expected).digest();
  return timingSafeEqual(providedDigest, expectedDigest);
}

/** Reads `Authorization: Bearer <secret>`. Returns null when the header is absent or malformed. */
function bearerSecret(request: Request): string | null {
  const header = request.headers.get("authorization") ?? "";
  const match = /^Bearer (.+)$/.exec(header);
  return match?.[1] ?? null;
}

/**
 * POST /api/voice-assistant/submissions: a request the voice agent captured.
 *
 * Not for visitors. The agent calls it with a shared secret, so a stranger
 * cannot send emails through it. The same schemas as the typed forms check the fields.
 */
export async function POST(request: Request): Promise<NextResponse<Body>> {
  const expectedSecret = process.env.VOICE_ASSISTANT_SECRET;
  const providedSecret = bearerSecret(request);

  // Fails closed: with no secret configured, nothing is accepted.
  if (
    !expectedSecret ||
    !providedSecret ||
    !secretMatches(providedSecret, expectedSecret)
  ) {
    logger.warn("Voice submission rejected — bad or missing secret");
    return NextResponse.json(
      { success: false, message: "Not authorised." },
      { status: 401 },
    );
  }

  const body = await readJsonBody(request, MAX_BODY_BYTES);

  if (!body.ok) {
    return NextResponse.json(
      { success: false, message: "We could not read that request." },
      { status: body.status === 413 ? 413 : 400 },
    );
  }

  const parsed = voiceSubmissionSchema.safeParse(body.value);

  if (!parsed.success) {
    // The agent reads this back to the visitor, so it names the fields to ask for again.
    const fieldErrors = voiceFieldErrors(parsed.error);
    const missing = Object.keys(fieldErrors).join(", ");
    return NextResponse.json(
      {
        success: false,
        message: `Please ask the visitor again for: ${missing || "the request details"}.`,
        errors: fieldErrors,
      },
      { status: 422 },
    );
  }

  try {
    const outcome = await submitVoiceRequest(parsed.data);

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
    logger.error("Voice submission failed", {
      reason: error instanceof Error ? error.message : "unknown",
    });
    return NextResponse.json(
      { success: false, message: NOT_DELIVERED_MESSAGE },
      { status: 500 },
    );
  }
}
