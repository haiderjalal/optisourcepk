import { logger } from "@/lib/logger";

const RESEND_URL = "https://api.resend.com/emails";
/** Never let a slow provider hold a visitor's request open. */
const RESEND_TIMEOUT_MS = 8000;

export interface OutgoingEmail {
  from: string;
  to: string;
  replyTo?: string;
  subject: string;
  html: string;
  attachments?: { filename: string; content: string }[];
}

/** What to say in the log when an email fails, and which ids to include. */
export interface EmailLog {
  label: string;
  context: Record<string, string | number>;
}

/**
 * Strip anything that could break out of a header or an HTML body.
 * Everything a visitor typed passes through here before it reaches an email.
 */
export function clean(value: string): string {
  return value
    .replace(/[\r\n]+/g, " ")
    .replace(/[<>]/g, "")
    .trim();
}

export function escapeHtml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

/**
 * Send one email through Resend. Returns false, and logs why, when the
 * provider rejects it, times out or cannot be reached. The caller checks that
 * email is configured before calling, so a missing key is not logged here.
 */
export async function sendResendEmail(
  message: OutgoingEmail,
  log: EmailLog,
): Promise<boolean> {
  const apiKey = process.env.RESEND_API_KEY;
  if (!apiKey) return false;

  try {
    const response = await fetch(RESEND_URL, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      signal: AbortSignal.timeout(RESEND_TIMEOUT_MS),
      body: JSON.stringify({
        from: message.from,
        to: message.to,
        reply_to: message.replyTo,
        subject: message.subject,
        html: message.html,
        attachments: message.attachments,
      }),
    });

    if (!response.ok) {
      logger.error(`${log.label} rejected by provider`, {
        ...log.context,
        status: response.status,
      });
      return false;
    }
    return true;
  } catch (error) {
    logger.error(`${log.label} failed`, {
      ...log.context,
      reason: error instanceof Error ? error.message : "unknown",
    });
    return false;
  }
}
