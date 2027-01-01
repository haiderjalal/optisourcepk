"use client";

import { useEffect, useRef } from "react";
import { CheckCircle2, Mic, MicOff, PhoneOff } from "lucide-react";

import { Button } from "@/components/ui/button";
import type { VoiceFormKind } from "@/lib/validations/voice-assistant";
import { cn } from "@/lib/utils";

import { VoiceWaveform } from "./VoiceWaveform";
import {
  type VoiceAssistantState,
  useVoiceAssistant,
} from "./useVoiceAssistant";

const AGENT_STATE_LABELS: Record<string, string> = {
  connecting: "Connecting…",
  initializing: "Starting…",
  idle: "Connected",
  listening: "Listening to you",
  thinking: "Thinking…",
  speaking: "Speaking",
};

interface VoiceAssistantDialogProps {
  form: VoiceFormKind;
  /** Called when the dialog closes, however it closes. The parent unmounts it, which ends the call. */
  onClose: () => void;
}

/**
 * The "Talk to AI" conversation. Modal, so focus stays inside it. It stays
 * mounted only while open, so the microphone is released as soon as it closes.
 */
export function VoiceAssistantDialog({
  form,
  onClose,
}: VoiceAssistantDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const assistant = useVoiceAssistant(form);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (dialog && !dialog.open) dialog.showModal();
  }, []);

  function close(): void {
    assistant.endCall();
    dialogRef.current?.close();
  }

  return (
    <dialog
      ref={dialogRef}
      onClose={onClose}
      aria-labelledby="voice-assistant-title"
      className="shadow-lift-lg backdrop:bg-navy-900/50 m-auto w-[min(94vw,30rem)] rounded-3xl bg-white p-0 text-left"
    >
      <div className="flex flex-col gap-5 p-6 sm:p-8">
        <header className="flex items-start justify-between gap-4">
          <div>
            <p className="eyebrow text-accent-600">AI assistant</p>
            <h2 id="voice-assistant-title" className="mt-1.5 text-xl font-bold">
              Talk to our receptionist
            </h2>
          </div>
          <Button type="button" variant="ghost" size="sm" onClick={close}>
            Close
          </Button>
        </header>

        <AssistantBody assistant={assistant} form={form} onClose={close} />
      </div>
    </dialog>
  );
}

function AssistantBody({
  assistant,
  form,
  onClose,
}: {
  assistant: VoiceAssistantState;
  form: VoiceFormKind;
  onClose: () => void;
}) {
  if (assistant.reference) {
    return <Confirmation reference={assistant.reference} onClose={onClose} />;
  }

  if (assistant.status === "failed") {
    return (
      <div role="alert" className="space-y-4">
        <p className="text-sm text-amber-800">{assistant.errorMessage}</p>
        <Button type="button" variant="outline" onClick={onClose}>
          Fill in the form instead
        </Button>
      </div>
    );
  }

  if (assistant.status === "ended") {
    return (
      <div className="space-y-4">
        <p className="text-navy-600 text-sm">
          The call has ended. Your details were not sent. You can fill in the
          form instead.
        </p>
        <Button type="button" variant="outline" onClick={onClose}>
          Back to the form
        </Button>
      </div>
    );
  }

  if (assistant.status === "connecting") {
    return (
      <div role="status" className="py-10 text-center">
        <p className="text-navy-600 text-sm">
          Connecting you to the assistant…
        </p>
      </div>
    );
  }

  return <LiveCall assistant={assistant} form={form} />;
}

function LiveCall({
  assistant,
  form,
}: {
  assistant: VoiceAssistantState;
  form: VoiceFormKind;
}) {
  const speaking = assistant.agentState === "speaking";
  const listening = assistant.agentState === "listening" && !assistant.muted;
  const stateLabel = assistant.muted
    ? "Microphone muted"
    : (AGENT_STATE_LABELS[assistant.agentState ?? ""] ?? "Connected");
  const tone = speaking ? "assistant" : listening ? "visitor" : "idle";

  return (
    <div className="space-y-5">
      <div className="rounded-2xl bg-mist-100 px-4 py-5 text-center">
        <VoiceWaveform active={speaking || listening} tone={tone} />
        <p
          role="status"
          aria-live="polite"
          className="text-navy-700 mt-3 text-sm font-semibold"
        >
          {stateLabel}
        </p>
        <p className="text-navy-500 mt-1 text-xs">
          {form === "first-order"
            ? "Tell the assistant your name, WhatsApp number, address and prescription."
            : "Tell the assistant about your practice or business and what you need."}
        </p>
      </div>

      <div
        className="border-navy-100 max-h-56 min-h-24 space-y-3 overflow-y-auto rounded-xl border p-4"
        aria-label="Conversation transcript"
      >
        {assistant.transcript.length === 0 ? (
          <p className="text-navy-400 text-sm">
            The conversation will appear here.
          </p>
        ) : (
          assistant.transcript.map((line) => (
            <p key={line.id} className="text-sm leading-relaxed">
              <span
                className={cn(
                  "mr-2 text-xs font-semibold tracking-wide uppercase",
                  line.speaker === "assistant"
                    ? "text-accent-700"
                    : "text-emerald-700",
                )}
              >
                {line.speaker === "assistant" ? "Assistant" : "You"}
              </span>
              <span className="text-navy-700">{line.text}</span>
            </p>
          ))
        )}
      </div>

      {assistant.errorMessage && (
        <p role="alert" className="text-sm text-amber-800">
          {assistant.errorMessage}
        </p>
      )}

      <div className="flex flex-wrap gap-3">
        <Button
          type="button"
          variant="outline"
          onClick={assistant.toggleMute}
          aria-pressed={assistant.muted}
        >
          {assistant.muted ? (
            <MicOff className="size-4" aria-hidden />
          ) : (
            <Mic className="size-4" aria-hidden />
          )}
          {assistant.muted ? "Unmute microphone" : "Mute microphone"}
        </Button>
        <Button type="button" variant="navy" onClick={assistant.endCall}>
          <PhoneOff className="size-4" aria-hidden />
          End conversation
        </Button>
      </div>

      <p className="text-navy-400 text-xs">
        Calls are limited to 10 minutes. The assistant reads your details back
        and asks for your confirmation before anything is sent.
      </p>
    </div>
  );
}

function Confirmation({
  reference,
  onClose,
}: {
  reference: string;
  onClose: () => void;
}) {
  return (
    <div role="status" className="space-y-4 text-center">
      <span className="motion-safe:animate-confirm mx-auto grid size-14 place-items-center rounded-full bg-emerald-600/10">
        <CheckCircle2 className="size-7 text-emerald-700" aria-hidden />
      </span>
      <div>
        <h3 className="text-lg font-bold">Your request has been received.</h3>
        <p className="text-navy-600 mx-auto mt-2 max-w-sm text-sm leading-relaxed">
          Our team will contact you on WhatsApp to confirm. Please keep this
          reference.
        </p>
      </div>
      <p className="font-display text-navy-700 mx-auto inline-block rounded-full bg-white px-4 py-2 text-sm font-semibold tracking-wide ring-1 ring-emerald-200 ring-inset">
        Reference {reference}
      </p>
      <div>
        <Button type="button" variant="outline" onClick={onClose}>
          Close
        </Button>
      </div>
    </div>
  );
}
