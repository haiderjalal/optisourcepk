import { NextResponse } from "next/server";

import { logger } from "@/lib/logger";
import { clientKey, rateLimit } from "@/lib/rateLimit";
import { readJsonBody } from "@/lib/request-body";
import { voiceTokenRequestSchema } from "@/lib/validations/voice-assistant";
import { createVoiceSession } from "@/services/voice-assistant.service";
import type { ApiResponse } from "@/types/api";

type Body = ApiResponse<{ serverUrl: string; token: string; roomName: string }>;

/** A session request carries one small field. */
const MAX_BODY_BYTES = 1024;
/** Each session runs a paid voice agent, so starting one is limited per visitor. */
const RATE_LIMIT = { limit: 6, windowMs: 10 * 60 * 1000 };

const UNAVAILABLE_MESSAGE =
  "The assistant is not available right now. Please fill in the form below instead.";

/**
 * POST /api/voice-assistant/token: starts a voice session with the receptionist.
 *
 * The handler stays thin: rate limit, read, validate, hand to the service.
 */
export async function POST(request: Request): Promise<NextResponse<Body>> {
  const limit = rateLimit(`voice-token:${clientKey(request)}`, RATE_LIMIT);

  if (!limit.allowed) {
    logger.warn("Voice session requests throttled", {
      retryAfterSeconds: limit.retryAfter,
    });
    return NextResponse.json(
      {
        success: false,
        message:
          "That is a lot of requests in a short time. Please try again shortly.",
      },
      { status: 429, headers: { "Retry-After": String(limit.retryAfter) } },
    );
  }

  const body = await readJsonBody(request, MAX_BODY_BYTES);

  if (!body.ok) {
    return NextResponse.json(
      { success: false, message: "We could not read that request." },
      { status: body.status === 413 ? 413 : 400 },
    );
  }

  const parsed = voiceTokenRequestSchema.safeParse(body.value);

  if (!parsed.success) {
    return NextResponse.json(
      {
        success: false,
        message: "We could not start the assistant for that form.",
      },
      { status: 422 },
    );
  }

  try {
    const session = await createVoiceSession(parsed.data.form);

    if (!session) {
      return NextResponse.json(
        { success: false, message: UNAVAILABLE_MESSAGE },
        { status: 503, headers: { "Cache-Control": "no-store" } },
      );
    }

    return NextResponse.json(
      {
        success: true,
        message: "Connecting you to the assistant.",
        data: session,
      },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    logger.error("Voice session could not be created", {
      reason: error instanceof Error ? error.message : "unknown",
    });
    return NextResponse.json(
      { success: false, message: UNAVAILABLE_MESSAGE },
      { status: 500, headers: { "Cache-Control": "no-store" } },
    );
  }
}
