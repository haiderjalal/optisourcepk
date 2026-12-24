"use client";

import { AlertCircle, MicIcon, SquareIcon, Trash2Icon } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";

import { Button } from "@/components/ui/button";
import { MAX_VOICE_NOTE_SECONDS } from "@/lib/voice-note";

import type {
  RecordedVoiceNote,
  VoiceNoteRecorder,
} from "./useVoiceNoteRecorder";

function formatClock(totalSeconds: number): string {
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = String(totalSeconds % 60).padStart(2, "0");
  return `${minutes}:${seconds}`;
}

interface VoiceNotePanelProps {
  recorder: VoiceNoteRecorder;
}

/**
 * Lets a visitor speak their request instead of typing it. The recording goes
 * to the sales team as an attachment, so they hear the request in the
 * customer's own words.
 */
export function VoiceNotePanel({ recorder }: VoiceNotePanelProps) {
  const { supported, status, seconds, note, error, start, stop, discard } =
    recorder;

  return (
    <div className="border-navy-100 bg-navy-50/50 rounded-xl border p-4 sm:p-5">
      <div className="flex items-start gap-3">
        <span className="bg-accent-600/10 text-accent-600 grid size-10 shrink-0 place-items-center rounded-full">
          <MicIcon className="size-5" aria-hidden />
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-navy-700 text-sm font-semibold">
            Or speak your request
          </p>
          <p className="text-navy-500 mt-1 text-xs leading-relaxed">
            Record up to {MAX_VOICE_NOTE_SECONDS} seconds instead of typing. Our
            team listens to it directly. Your contact details are still needed
            so we can reply.
          </p>
        </div>
      </div>

      {supported === false && (
        <p className="text-navy-500 mt-4 text-sm">
          Voice messages need a browser with microphone recording. You can type
          your request instead.
        </p>
      )}

      {supported !== false && (
        <div className="mt-4 space-y-3">
          {status === "recording" ? (
            <div className="flex flex-wrap items-center gap-3">
              <Button
                type="button"
                variant="outline"
                onClick={stop}
                className="rounded-xl"
              >
                <SquareIcon className="size-4" aria-hidden />
                Stop recording
              </Button>
              <span
                role="status"
                aria-live="polite"
                className="text-navy-700 flex items-center gap-2 text-sm font-semibold tabular-nums"
              >
                <span
                  className="size-2.5 animate-pulse rounded-full bg-red-500"
                  aria-hidden
                />
                Recording {formatClock(seconds)} /{" "}
                {formatClock(MAX_VOICE_NOTE_SECONDS)}
              </span>
            </div>
          ) : (
            <Button
              type="button"
              variant={note ? "outline" : "primary"}
              onClick={() => void start()}
              className="rounded-xl"
              disabled={status !== "idle" || supported === null}
            >
              <MicIcon className="size-4" aria-hidden />
              {note ? "Record again" : "Start recording"}
            </Button>
          )}

          <AnimatePresence>
            {note && status !== "recording" && (
              <VoiceNotePreview
                key={note.url}
                note={note}
                onDiscard={discard}
              />
            )}
          </AnimatePresence>

          {error && (
            <p
              role="alert"
              className="flex items-start gap-2 text-sm text-red-700"
            >
              <AlertCircle className="mt-0.5 size-4 shrink-0" aria-hidden />
              {error}
            </p>
          )}
        </div>
      )}
    </div>
  );
}

function VoiceNotePreview({
  note,
  onDiscard,
}: {
  note: RecordedVoiceNote;
  onDiscard: () => void;
}) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0 }}
      className="flex flex-wrap items-center gap-3"
    >
      <audio
        controls
        src={note.url}
        className="h-10 max-w-full"
        aria-label="Your recorded message"
      >
        Your browser cannot play this recording.
      </audio>
      <span className="text-navy-500 text-xs tabular-nums">
        {formatClock(note.seconds)}
      </span>
      <Button
        type="button"
        variant="ghost"
        size="sm"
        onClick={onDiscard}
        className="text-navy-600"
      >
        <Trash2Icon className="size-4" aria-hidden />
        Discard
      </Button>
    </motion.div>
  );
}
