"use client";

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";

import {
  MAX_VOICE_NOTE_BYTES,
  MAX_VOICE_NOTE_SECONDS,
  type VoiceNoteMimeType,
} from "@/lib/voice-note";

import { pickRecordingMimeType } from "./voiceNoteEncoding";

/** Speech quality is plenty for a spoken request, and keeps the upload small. */
const AUDIO_BITS_PER_SECOND = 32_000;
const TIMER_TICK_MS = 250;

export interface RecordedVoiceNote {
  blob: Blob;
  mimeType: VoiceNoteMimeType;
  /** Object URL for the preview player. Revoked when the note is replaced or discarded. */
  url: string;
  seconds: number;
}

export type VoiceRecorderStatus = "idle" | "recording" | "ready";

export interface VoiceNoteRecorder {
  /** Null until the browser has been checked, so the server render matches the first client render. */
  supported: boolean | null;
  status: VoiceRecorderStatus;
  /** Seconds elapsed in the current recording. */
  seconds: number;
  note: RecordedVoiceNote | null;
  error: string | null;
  start: () => Promise<void>;
  stop: () => void;
  discard: () => void;
}

const noopSubscribe = () => () => {};

function isRecordingSupported(): boolean {
  return (
    pickRecordingMimeType() !== null &&
    Boolean(navigator.mediaDevices?.getUserMedia)
  );
}

function microphoneErrorMessage(error: unknown): string {
  const name = error instanceof DOMException ? error.name : "";
  if (name === "NotAllowedError" || name === "SecurityError") {
    return "Microphone access was blocked. Allow the microphone for this site in your browser settings, then try again. You can also type your request.";
  }
  if (name === "NotFoundError") {
    return "No microphone was found. Check it is connected, or type your request.";
  }
  return "Recording could not start. Try again, or type your request.";
}

/**
 * Records a spoken message for the inquiry form.
 *
 * Owns the microphone while recording and always releases it: on stop, on
 * unmount, and when the recording is too large to keep.
 */
export function useVoiceNoteRecorder(): VoiceNoteRecorder {
  const [status, setStatus] = useState<VoiceRecorderStatus>("idle");
  const [seconds, setSeconds] = useState(0);
  const [note, setNote] = useState<RecordedVoiceNote | null>(null);
  const [error, setError] = useState<string | null>(null);

  const noteRef = useRef<RecordedVoiceNote | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<number | undefined>(undefined);
  const startedAtRef = useRef(0);

  // Null on the server, so the first render matches and the browser check runs after hydration.
  const supported = useSyncExternalStore(
    noopSubscribe,
    isRecordingSupported,
    () => null,
  );

  const replaceNote = useCallback((next: RecordedVoiceNote | null) => {
    if (noteRef.current) URL.revokeObjectURL(noteRef.current.url);
    noteRef.current = next;
    setNote(next);
  }, []);

  const releaseMicrophone = useCallback(() => {
    window.clearInterval(timerRef.current);
    timerRef.current = undefined;
    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;
  }, []);

  const stop = useCallback(() => {
    const recorder = recorderRef.current;
    if (recorder && recorder.state !== "inactive") recorder.stop();
  }, []);

  const start = useCallback(async () => {
    const mimeType = pickRecordingMimeType();
    if (!mimeType || !navigator.mediaDevices?.getUserMedia) {
      setError(
        "This browser cannot record audio. You can type your request instead.",
      );
      return;
    }

    setError(null);
    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    } catch (caught) {
      setError(microphoneErrorMessage(caught));
      return;
    }

    streamRef.current = stream;
    chunksRef.current = [];
    const recorder = new MediaRecorder(stream, {
      mimeType,
      audioBitsPerSecond: AUDIO_BITS_PER_SECOND,
    });

    recorder.ondataavailable = (event) => {
      if (event.data.size > 0) chunksRef.current.push(event.data);
    };

    recorder.onstop = () => {
      const elapsed = Math.min(
        MAX_VOICE_NOTE_SECONDS,
        Math.round((performance.now() - startedAtRef.current) / 1000),
      );
      const blob = new Blob(chunksRef.current, { type: mimeType });
      releaseMicrophone();
      setStatus("idle");
      setSeconds(0);

      if (blob.size === 0) {
        setError("Nothing was recorded. Try again.");
        return;
      }
      if (blob.size > MAX_VOICE_NOTE_BYTES) {
        setError(
          `That recording is too long. Keep it under ${MAX_VOICE_NOTE_SECONDS} seconds.`,
        );
        return;
      }
      replaceNote({
        blob,
        mimeType,
        url: URL.createObjectURL(blob),
        seconds: elapsed,
      });
      setStatus("ready");
    };

    recorderRef.current = recorder;
    startedAtRef.current = performance.now();
    recorder.start();
    setSeconds(0);
    setStatus("recording");

    timerRef.current = window.setInterval(() => {
      const elapsed = Math.floor(
        (performance.now() - startedAtRef.current) / 1000,
      );
      setSeconds(elapsed);
      if (elapsed >= MAX_VOICE_NOTE_SECONDS) stop();
    }, TIMER_TICK_MS);
  }, [releaseMicrophone, replaceNote, stop]);

  const discard = useCallback(() => {
    replaceNote(null);
    setError(null);
    setSeconds(0);
  }, [replaceNote]);

  useEffect(() => {
    return () => {
      const recorder = recorderRef.current;
      if (recorder) {
        // Unmounting must not publish a half-finished recording.
        recorder.onstop = null;
        if (recorder.state !== "inactive") recorder.stop();
      }
      releaseMicrophone();
      if (noteRef.current) URL.revokeObjectURL(noteRef.current.url);
    };
  }, [releaseMicrophone]);

  return { supported, status, seconds, note, error, start, stop, discard };
}
