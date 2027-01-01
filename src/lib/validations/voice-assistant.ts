import { z } from "zod";

import { inquirySchema } from "@/lib/validations/inquiry";
import { firstOrderSchema } from "@/lib/validations/first-order";

/**
 * The forms the "Talk to AI" assistant can fill in. The voice agent sends one of
 * these values, so it must match the agent's own copy in `voice-agent/src/form-kinds.ts`.
 */
export const VOICE_FORM_KINDS = ["first-order", "trade-inquiry"] as const;

export type VoiceFormKind = (typeof VOICE_FORM_KINDS)[number];

/**
 * A finished request from the voice agent. The fields reuse the form schemas
 * themselves, so a spoken request is held to exactly the rules a typed one is.
 * The honeypot and the trade form's line and voice-note fields do not apply to voice.
 */
export const voiceSubmissionSchema = z.discriminatedUnion("kind", [
  z.object({
    kind: z.literal("first-order"),
    fields: firstOrderSchema.omit({ company: true }),
  }),
  z.object({
    kind: z.literal("trade-inquiry"),
    fields: inquirySchema.omit({ company: true, lines: true, voiceNote: true }),
  }),
]);

export type VoiceSubmission = z.infer<typeof voiceSubmissionSchema>;

/** The request body the visitor's browser sends to start a session. */
export const voiceTokenRequestSchema = z.object({
  form: z.enum(VOICE_FORM_KINDS),
});

/**
 * Field-level errors for a rejected voice request, keyed by the field's own name
 * (for example `whatsapp`, not `fields.whatsapp`). The agent reads these names back
 * so it can ask the visitor for exactly the detail that was wrong.
 */
export function voiceFieldErrors(error: z.ZodError): Record<string, string[]> {
  const fieldErrors: Record<string, string[]> = {};
  for (const issue of error.issues) {
    const name =
      issue.path.filter((segment) => segment !== "fields").join(".") ||
      "request";
    (fieldErrors[name] ??= []).push(issue.message);
  }
  return fieldErrors;
}
