import { randomUUID } from "node:crypto";

import {
  AccessToken,
  RoomAgentDispatch,
  RoomConfiguration,
  TrackSource,
} from "livekit-server-sdk";

import { logger } from "@/lib/logger";
import type { VoiceFormKind } from "@/lib/validations/voice-assistant";

/**
 * The name the voice agent registers under on LiveKit Cloud. It must match
 * `AGENT_NAME` in `voice-agent/src/form-kinds.ts`.
 */
export const VOICE_AGENT_NAME = "optisource-receptionist";

/** A visitor's session lasts at most this long, so a forgotten tab cannot run up minutes. */
const SESSION_TTL = "10m";

export interface VoiceSession {
  serverUrl: string;
  token: string;
  roomName: string;
}

/**
 * Creates a room the visitor can join, plus an explicit dispatch that brings the
 * receptionist agent into it. The form is set here on the server, not taken from
 * the request, so the visitor cannot pick a different agent or form.
 *
 * Returns null when LiveKit is not configured, so the caller can fall back to the form.
 */
export async function createVoiceSession(
  form: VoiceFormKind,
): Promise<VoiceSession | null> {
  const serverUrl = process.env.LIVEKIT_URL;
  const apiKey = process.env.LIVEKIT_API_KEY;
  const apiSecret = process.env.LIVEKIT_API_SECRET;

  if (!serverUrl || !apiKey || !apiSecret) {
    logger.error("Voice assistant not started — LiveKit is not configured");
    return null;
  }

  const roomName = `voice-${randomUUID()}`;
  const token = new AccessToken(apiKey, apiSecret, {
    identity: `visitor-${randomUUID()}`,
    name: "Website visitor",
    ttl: SESSION_TTL,
  });

  token.addGrant({
    roomJoin: true,
    room: roomName,
    canSubscribe: true,
    canPublish: true,
    canPublishSources: [TrackSource.MICROPHONE],
    canPublishData: false,
  });

  token.roomConfig = new RoomConfiguration({
    agents: [
      new RoomAgentDispatch({
        agentName: VOICE_AGENT_NAME,
        metadata: JSON.stringify({ form }),
      }),
    ],
  });

  logger.info("Voice assistant session created", { roomName, form });

  return {
    serverUrl,
    token: await token.toJwt(),
    roomName,
  };
}
