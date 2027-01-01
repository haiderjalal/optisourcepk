import type { InquiryPayload } from "@/lib/validations/inquiry";
import type { VoiceSubmission } from "@/lib/validations/voice-assistant";
import { acceptInquiry, notifyInquiry } from "@/services/inquiry.service";
import { submitFirstOrder } from "@/services/first-order.service";

export interface VoiceSubmissionOutcome {
  /** True only once the email has gone to the sales inbox. */
  delivered: boolean;
  reference: string;
}

/**
 * Sends a request the voice assistant captured through the same delivery the
 * typed forms use, so a spoken request produces the same Resend email.
 *
 * Nothing is reported as delivered unless the email provider accepted it.
 */
export async function submitVoiceRequest(
  submission: VoiceSubmission,
): Promise<VoiceSubmissionOutcome> {
  if (submission.kind === "first-order") {
    const outcome = await submitFirstOrder(submission.fields);
    return { delivered: outcome.delivered, reference: outcome.reference };
  }

  // The trade inquiry's catalogue lines are not captured by voice, so the list is empty.
  const payload: InquiryPayload = { ...submission.fields, lines: [] };
  const accepted = acceptInquiry(payload);
  const delivered = await notifyInquiry(payload, accepted);
  return { delivered, reference: accepted.reference };
}
