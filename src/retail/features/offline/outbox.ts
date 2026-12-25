import { logger } from "@/retail/lib/logger";
import {
  deleteQueuedEntry,
  readQueuedEntries,
  writeQueuedEntry,
} from "@/retail/lib/offline/vault";
import { checkOperationPayload } from "@/retail/lib/validations/offline.schema";

import type {
  QueuedEntry,
  ServerOutcome,
} from "@/retail/features/offline/outboxTypes";
import type { QueuedOperation } from "@/retail/lib/validations/offline.schema";

/** Identity and time for a change made on this device. The id lets the server spot a repeat. */
export function newOperationEnvelope(): { opId: string; createdAt: string } {
  return { opId: crypto.randomUUID(), createdAt: new Date().toISOString() };
}

export const OUTBOX_CHANGED_EVENT = "retail-outbox-changed";
export const SYNC_ENDPOINT = "/retail/sync";

/** A change that has failed this many times in a row stops retrying and waits for the person. */
const MAX_ATTEMPTS = 8;

const DEPENDENT_MESSAGE =
  "The order this belongs to was not saved, so this change was not sent.";

export interface QueueResult {
  ok: boolean;
  message: string;
}

function announce(): void {
  window.dispatchEvent(new Event(OUTBOX_CHANGED_EVENT));
}

/** Validates a change and stores it on the device. Nothing is sent here. */
export async function queueChange(op: QueuedOperation): Promise<QueueResult> {
  const check = checkOperationPayload(op);
  if (!check.ok) return { ok: false, message: check.message };

  await writeQueuedEntry({ op, status: "waiting", attempts: 0 });
  announce();
  void flushOutbox();
  return {
    ok: true,
    message: "Saved on this device. It will be sent when you are online.",
  };
}

export function listOutbox(): Promise<QueuedEntry[]> {
  return readQueuedEntries();
}

/** Removes a change the person has decided not to send. */
export async function discardOutboxEntry(opId: string): Promise<void> {
  await deleteQueuedEntry(opId);
  announce();
}

let flushing: Promise<void> | null = null;

/**
 * Sends queued changes one at a time, in the order they were made. Stops at the
 * first connection problem so later changes never overtake earlier ones. Only one
 * flush runs at a time.
 */
export function flushOutbox(): Promise<void> {
  if (!flushing) {
    flushing = runFlush().finally(() => {
      flushing = null;
    });
  }
  return flushing;
}

async function runFlush(): Promise<void> {
  const entries = await readQueuedEntries();
  // Maps a temporary order id to the real one, for changes made to an order created offline.
  const savedOrderIds = new Map<string, string>();
  const blockedOrderIds = new Set<string>();

  for (const entry of entries) {
    if (entry.status === "review" || entry.status === "rejected") {
      if (entry.op.kind === "create_order")
        blockedOrderIds.add(entry.op.tempOrderId);
      continue;
    }

    const op = withSavedOrderId(entry.op, savedOrderIds);
    if (dependsOnBlockedOrder(entry.op, blockedOrderIds)) {
      await writeQueuedEntry({
        ...entry,
        status: "rejected",
        message: DEPENDENT_MESSAGE,
      });
      announce();
      continue;
    }

    const outcome = await sendOne(op);
    if (outcome === "offline") break;

    await applyOutcome(entry, op, outcome, savedOrderIds, blockedOrderIds);
    // A retry-able failure holds back everything after it, so changes keep their order.
    if (outcome.state === "retry") break;
  }
}

async function applyOutcome(
  entry: QueuedEntry,
  op: QueuedOperation,
  outcome: ServerOutcome,
  savedOrderIds: Map<string, string>,
  blockedOrderIds: Set<string>,
): Promise<void> {
  if (outcome.state === "done") {
    if (op.kind === "create_order" && outcome.serverOrderId) {
      savedOrderIds.set(op.tempOrderId, outcome.serverOrderId);
    }
    await deleteQueuedEntry(op.opId);
    announce();
    return;
  }

  if (outcome.state === "retry") {
    const attempts = entry.attempts + 1;
    if (attempts >= MAX_ATTEMPTS) {
      await writeQueuedEntry({
        ...entry,
        op,
        status: "review",
        attempts,
        message: outcome.message,
      });
    } else {
      await writeQueuedEntry({ ...entry, attempts });
    }
    announce();
    return;
  }

  // Refused or needs a person to check: keep it on the device for review.
  const status = outcome.state === "rejected" ? "rejected" : "review";
  if (op.kind === "create_order") blockedOrderIds.add(op.tempOrderId);
  await writeQueuedEntry({
    ...entry,
    op,
    status,
    message: outcome.message,
    attempts: entry.attempts,
  });
  announce();
}

type SendResult = ServerOutcome | "offline";

/** Sends one change. A network failure or a sign-out stops the whole flush. */
async function sendOne(op: QueuedOperation): Promise<SendResult> {
  let response: Response;
  try {
    response = await fetch(SYNC_ENDPOINT, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(op),
      cache: "no-store",
    });
  } catch {
    return "offline";
  }

  if (response.status === 401) return "offline";

  const body = (await response.json().catch(() => null)) as {
    data?: ServerOutcome;
  } | null;
  if (body?.data) return body.data;

  logger.warn("Sync answer not understood", {
    status: response.status,
    kind: op.kind,
  });
  return {
    state: "retry",
    message: "The shop database did not answer. The change will be sent again.",
  };
}

function withSavedOrderId(
  op: QueuedOperation,
  saved: Map<string, string>,
): QueuedOperation {
  if (op.kind === "add_payment" || op.kind === "set_status") {
    const real = saved.get(op.orderId);
    if (real) return { ...op, orderId: real };
  }
  return op;
}

function dependsOnBlockedOrder(
  op: QueuedOperation,
  blocked: Set<string>,
): boolean {
  if (op.kind === "add_payment" || op.kind === "set_status")
    return blocked.has(op.orderId);
  return false;
}
