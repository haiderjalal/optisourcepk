"use client";

import { useEffect, useRef, useState } from "react";
import { Room, RoomEvent, Track } from "livekit-client";

import type { ApiResponse } from "@/types/api";
import type { VoiceFormKind } from "@/lib/validations/voice-assistant";

export type AssistantStatus = "connecting" | "live" | "ended" | "failed";

export interface TranscriptLine {
  id: string;
  speaker: "visitor" | "assistant";
  text: string;
}

export interface VoiceSessionDetails {
  serverUrl: string;
  token: string;
  roomName: string;
}

export interface VoiceAssistantState {
  status: AssistantStatus;
  /** The agent's own state, for example listening, thinking or speaking. Null until it joins. */
  agentState: string | null;
  muted: boolean;
  transcript: TranscriptLine[];
  /** The reference the team will quote, set once the agent has sent the request. */
  reference: string | null;
  errorMessage: string | null;
  toggleMute: () => void;
  endCall: () => void;
}

const TOKEN_ENDPOINT = "/api/voice-assistant/token";
/** Must match the topic the voice agent publishes on. */
const SUBMITTED_TOPIC = "voice-assistant.submitted";
const TRANSCRIPTION_TOPIC = "lk.transcription";
const AGENT_STATE_ATTRIBUTE = "lk.agent.state";
/** Matches the token's lifetime on the server, so the call ends when the token would. */
const SESSION_LIMIT_MS = 10 * 60 * 1000;
/** A reference looks like OSP-202601-ABCDE or OSP-FO-ABCDEFGH. Anything else is not shown. */
const REFERENCE_PATTERN = /^OSP-[A-Z0-9-]{1,40}$/;

const CONNECT_FAILED_MESSAGE =
  "We could not connect you to the assistant. Check your connection, or fill in the form below.";
const MICROPHONE_BLOCKED_MESSAGE =
  "Microphone access was blocked. Allow the microphone for this site in your browser settings, then try again, or fill in the form below.";

function microphoneMessage(error: unknown): string {
  const name = error instanceof DOMException ? error.name : "";
  if (name === "NotAllowedError" || name === "SecurityError")
    return MICROPHONE_BLOCKED_MESSAGE;
  if (name === "NotFoundError") {
    return "No microphone was found. Check it is connected, or fill in the form below.";
  }
  return CONNECT_FAILED_MESSAGE;
}

/** Reads the reference from a data message, and drops anything that does not look like one. */
function referenceFrom(payload: Uint8Array): string | null {
  try {
    const parsed = JSON.parse(new TextDecoder().decode(payload)) as {
      reference?: unknown;
    };
    return typeof parsed.reference === "string" &&
      REFERENCE_PATTERN.test(parsed.reference)
      ? parsed.reference
      : null;
  } catch {
    return null;
  }
}

/**
 * Runs one voice call with the receptionist. Owns the room and the microphone for
 * its lifetime and releases both on end, on unmount, and at the session limit.
 */
export function useVoiceAssistant(form: VoiceFormKind): VoiceAssistantState {
  const [status, setStatus] = useState<AssistantStatus>("connecting");
  const [agentState, setAgentState] = useState<string | null>(null);
  const [muted, setMuted] = useState(false);
  const [transcript, setTranscript] = useState<TranscriptLine[]>([]);
  const [reference, setReference] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const roomRef = useRef<Room | null>(null);

  useEffect(() => {
    let cancelled = false;
    const room = new Room({
      audioCaptureDefaults: {
        echoCancellation: true,
        noiseSuppression: true,
        autoGainControl: true,
      },
    });
    const playback: HTMLMediaElement[] = [];
    roomRef.current = room;

    room.on(RoomEvent.TrackSubscribed, (track) => {
      if (track.kind !== Track.Kind.Audio) return;
      const element = track.attach();
      element.hidden = true;
      document.body.appendChild(element);
      playback.push(element);
    });

    room.on(RoomEvent.ParticipantAttributesChanged, (changed, participant) => {
      if (participant.isLocal) return;
      const next = changed[AGENT_STATE_ATTRIBUTE];
      if (next) setAgentState(next);
    });

    room.on(RoomEvent.ParticipantConnected, (participant) => {
      const current = participant.attributes[AGENT_STATE_ATTRIBUTE];
      if (current) setAgentState(current);
    });

    room.on(RoomEvent.DataReceived, (payload, _participant, _kind, topic) => {
      if (topic !== SUBMITTED_TOPIC) return;
      const confirmed = referenceFrom(payload);
      if (confirmed) setReference(confirmed);
    });

    room.on(RoomEvent.Disconnected, () => {
      if (!cancelled) setStatus("ended");
    });

    room.registerTextStreamHandler(
      TRANSCRIPTION_TOPIC,
      async (reader, info) => {
        const text = (await reader.readAll()).trim();
        if (!text || cancelled) return;
        const speaker =
          info.identity === room.localParticipant.identity
            ? "visitor"
            : "assistant";
        setTranscript((lines) => [
          ...lines,
          { id: reader.info.id, speaker, text },
        ]);
      },
    );

    const sessionTimer = window.setTimeout(() => {
      void room.disconnect();
    }, SESSION_LIMIT_MS);

    async function connect(): Promise<void> {
      try {
        const response = await fetch(TOKEN_ENDPOINT, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ form }),
        });
        const body =
          (await response.json()) as ApiResponse<VoiceSessionDetails>;

        if (!response.ok || !body.success || !body.data) {
          throw new Error(body.message || CONNECT_FAILED_MESSAGE);
        }
        if (cancelled) return;

        await room.connect(body.data.serverUrl, body.data.token);
        if (cancelled) {
          await room.disconnect();
          return;
        }

        await room.localParticipant.setMicrophoneEnabled(true);
        if (!cancelled) setStatus("live");
      } catch (error) {
        if (cancelled) return;
        setErrorMessage(
          error instanceof DOMException
            ? microphoneMessage(error)
            : (error as Error).message || CONNECT_FAILED_MESSAGE,
        );
        setStatus("failed");
      }
    }

    void connect();

    return () => {
      cancelled = true;
      window.clearTimeout(sessionTimer);
      room.unregisterTextStreamHandler(TRANSCRIPTION_TOPIC);
      void room.disconnect();
      playback.forEach((element) => element.remove());
      roomRef.current = null;
    };
  }, [form]);

  async function toggleMute(): Promise<void> {
    const room = roomRef.current;
    if (!room) return;
    const nextMuted = !muted;
    try {
      await room.localParticipant.setMicrophoneEnabled(!nextMuted);
      setMuted(nextMuted);
    } catch (error) {
      setErrorMessage(microphoneMessage(error));
    }
  }

  function endCall(): void {
    void roomRef.current?.disconnect();
    setStatus("ended");
  }

  return {
    status,
    agentState,
    muted,
    transcript,
    reference,
    errorMessage,
    toggleMute: () => void toggleMute(),
    endCall,
  };
}
