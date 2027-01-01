/**
 * The name this agent registers under. The site dispatches it by this name, so it
 * must match `VOICE_AGENT_NAME` in `src/services/voice-assistant.service.ts`.
 */
export const AGENT_NAME = "optisource-receptionist";

/**
 * The forms the assistant can fill in. Must match `VOICE_FORM_KINDS` in
 * `src/lib/validations/voice-assistant.ts` on the site.
 */
export const FORM_KINDS = ["first-order", "trade-inquiry"] as const;

export type FormKind = (typeof FORM_KINDS)[number];

/** Reads which form the visitor opened, from the dispatch metadata set by the site. */
export function readFormKind(metadata: string | undefined): FormKind {
  try {
    const parsed = JSON.parse(metadata ?? "{}") as { form?: unknown };
    const match = FORM_KINDS.find((kind) => kind === parsed.form);
    if (match) return match;
  } catch {
    // Malformed metadata falls through to the default below.
  }
  return "first-order";
}
