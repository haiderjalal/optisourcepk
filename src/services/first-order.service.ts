import { clean, escapeHtml, sendResendEmail } from "@/lib/email";
import { logger } from "@/lib/logger";
import { CONTACT } from "@/lib/site";
import type { FirstOrderPayload } from "@/lib/validations/first-order";

export type FirstOrderOutcome =
  | { delivered: true; reference: string }
  | { delivered: false; reference: string };

/** A short reference the team can quote, for example `OSP-FO-A1B2C3D4`. */
function buildReference(): string {
  return `OSP-FO-${crypto.randomUUID().slice(0, 8).toUpperCase()}`;
}

/** Plain text in the email body: escaped, with line breaks kept for the prescription. */
function multiline(value: string): string {
  return escapeHtml(value).replace(/\r?\n/g, "<br>");
}

/**
 * The email the sales team receives for one first-order request. Every visitor
 * field is escaped before it is placed in the HTML.
 */
export function buildFirstOrderEmail(
  payload: FirstOrderPayload,
  reference: string,
): { subject: string; html: string } {
  const subject = `First-order offer ${reference} — ${clean(payload.name)}`;
  const html = `<div style="font-family:Arial,sans-serif;color:#0f172a;line-height:1.5">
  <h2 style="margin:0 0 12px">First-order offer request</h2>
  <p style="margin:0 0 16px;color:#475569">Reference <strong>${escapeHtml(reference)}</strong> · 50% off the first order</p>
  <table style="border-collapse:collapse;width:100%;max-width:640px">
    <tr><td style="padding:6px 12px 6px 0;color:#64748b;vertical-align:top">Name</td><td style="padding:6px 0">${escapeHtml(payload.name)}</td></tr>
    <tr><td style="padding:6px 12px 6px 0;color:#64748b;vertical-align:top">WhatsApp</td><td style="padding:6px 0">${escapeHtml(payload.whatsapp)}</td></tr>
    <tr><td style="padding:6px 12px 6px 0;color:#64748b;vertical-align:top">Address</td><td style="padding:6px 0">${multiline(payload.address)}</td></tr>
    <tr><td style="padding:6px 12px 6px 0;color:#64748b;vertical-align:top">Prescription</td><td style="padding:6px 0">${multiline(payload.prescription)}</td></tr>
  </table>
</div>`;
  return { subject, html };
}

/**
 * Send a first-order request to the sales inbox.
 *
 * Unlike a trade inquiry, the visitor is only told it was received once the
 * email has gone, so a lost request is never reported as a success.
 */
export async function submitFirstOrder(
  payload: FirstOrderPayload,
): Promise<FirstOrderOutcome> {
  const reference = buildReference();
  const to = process.env.INQUIRY_NOTIFICATION_EMAIL ?? CONTACT.email;
  const from = process.env.INQUIRY_FROM_EMAIL;

  // Logs carry the reference only: the name, number and prescription are not logged.
  if (!process.env.RESEND_API_KEY || !from) {
    logger.error("First-order request not emailed — email not configured", {
      reference,
    });
    return { delivered: false, reference };
  }

  const { subject, html } = buildFirstOrderEmail(payload, reference);
  const delivered = await sendResendEmail(
    { from, to, subject, html },
    { label: "First-order notification", context: { reference } },
  );

  logger.info("First-order request received", { reference, delivered });
  return { delivered, reference };
}
