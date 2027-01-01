"use client";

import dynamic from "next/dynamic";
import { useRef, useState } from "react";
import { Mic } from "lucide-react";

import { Button } from "@/components/ui/button";
import type { VoiceFormKind } from "@/lib/validations/voice-assistant";

/**
 * The conversation loads only when a visitor opens it, so the LiveKit client
 * stays out of the first page load for everyone who types the form.
 */
const VoiceAssistantDialog = dynamic(
  () => import("./VoiceAssistantDialog").then((m) => m.VoiceAssistantDialog),
  { ssr: false, loading: () => null },
);

interface VoiceAssistantButtonProps {
  form: VoiceFormKind;
  /** Short line above the button, saying what the assistant does for this form. */
  hint: string;
}

/**
 * A small "Talk to AI" control that sits beside a form. It offers the same
 * request as the form, spoken rather than typed.
 */
export function VoiceAssistantButton({
  form,
  hint,
}: VoiceAssistantButtonProps) {
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  /** Returns focus to the trigger, since the dialog is unmounted when it closes. */
  function handleClose(): void {
    setOpen(false);
    containerRef.current?.querySelector<HTMLButtonElement>("button")?.focus();
  }

  return (
    <div
      ref={containerRef}
      className="border-navy-100 bg-navy-50/50 flex flex-col gap-3 rounded-xl border p-4 sm:flex-row sm:items-center sm:justify-between"
    >
      <p className="text-navy-600 text-sm">{hint}</p>
      <Button
        type="button"
        variant="navy"
        size="sm"
        onClick={() => setOpen(true)}
        className="shrink-0"
      >
        <Mic className="size-4" aria-hidden />
        Talk to AI
      </Button>
      {open && <VoiceAssistantDialog form={form} onClose={handleClose} />}
    </div>
  );
}
