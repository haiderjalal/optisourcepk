import {
  deleteQueuedInquiry,
  readQueuedInquiries,
  writeQueuedInquiry,
} from "@/features/inquiry/offline/inquiryStore";

import type {
  InquiryRequestBody,
  QueuedInquiry,
} from "@/features/inquiry/offline/inquiryStore";
import type { ApiResponse } from "@/types/api";

export const INQUIRY_OUTBOX_EVENT = "osp-inquiry-outbox-changed";
const INQUIRY_ENDPOINT = "/api/inquiries";

const REFUSED_MESSAGE =
  "This request could not be sent. Please contact us directly.";

type SendOutcome =
  { kind: "sent" } | { kind: "retry" } | { kind: "refused"; message: string };

function announce(): void {
  window.dispatchEvent(new Event(INQUIRY_OUTBOX_EVENT));
}

/** A new client-made id for one inquiry. Kept across every retry of that inquiry. */
export function newInquiryRequestId(): string {
  return crypto.randomUUID();
}

/**
 * Keeps an inquiry on this device until it can be sent. Returns false when the
 * device cannot store it (no IndexedDB, or storage refused), so the caller can say so.
 */
export async function queueInquiry(
  requestId: string,
  body: InquiryRequestBody,
): Promise<boolean> {
  try {
    await writeQueuedInquiry({
      requestId,
      createdAt: new Date().toISOString(),
      body,
      status: "waiting",
      attempts: 0,
    });
  } catch {
    return false;
  }
  announce();
  void sendQueuedInquiries();
  return true;
}

export function listQueuedInquiries(): Promise<QueuedInquiry[]> {
  return readQueuedInquiries();
}

/** Removes an inquiry the visitor has decided not to send. */
export async function discardQueuedInquiry(requestId: string): Promise<void> {
  await deleteQueuedInquiry(requestId);
  announce();
}

let inFlight: Promise<number> | null = null;

/**
 * Sends waiting inquiries one by one. Returns how many the server accepted.
 * A connection problem or a server error stops the run; the entries stay on the
 * device for the next attempt. Only one run is active at a time.
 */
export function sendQueuedInquiries(): Promise<number> {
  inFlight ??= runSend().finally(() => {
    inFlight = null;
  });
  return inFlight;
}

async function runSend(): Promise<number> {
  let sent = 0;
  const entries = await readQueuedInquiries();

  for (const entry of entries) {
    if (entry.status === "rejected") continue;

    const outcome = await post(entry);
    if (outcome.kind === "retry") {
      await writeQueuedInquiry({ ...entry, attempts: entry.attempts + 1 });
      break;
    }
    if (outcome.kind === "sent") {
      await deleteQueuedInquiry(entry.requestId);
      sent += 1;
      continue;
    }
    await writeQueuedInquiry({
      ...entry,
      status: "rejected",
      message: outcome.message,
    });
  }

  announce();
  return sent;
}

async function post(entry: QueuedInquiry): Promise<SendOutcome> {
  let response: Response;
  try {
    response = await fetch(INQUIRY_ENDPOINT, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        ...entry.body.form,
        lines: entry.body.lines,
        requestId: entry.requestId,
      }),
      cache: "no-store",
    });
  } catch {
    return { kind: "retry" };
  }

  const data = (await response
    .json()
    .catch(() => null)) as ApiResponse<unknown> | null;
  if (response.ok && data?.success) return { kind: "sent" };

  // Rate limits and server errors are worth retrying. Anything else is a refusal to show.
  if (response.status === 429 || response.status >= 500 || !data) {
    return { kind: "retry" };
  }
  return { kind: "refused", message: data.message || REFUSED_MESSAGE };
}
