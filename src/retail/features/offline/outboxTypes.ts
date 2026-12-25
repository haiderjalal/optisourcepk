import type { QueuedOperation } from "@/retail/lib/validations/offline.schema";

/** Where a queued change stands on this device. */
export type OutboxStatus = "waiting" | "review" | "rejected";

/** One change kept on the device until the server has saved it. */
export interface QueuedEntry {
  op: QueuedOperation;
  status: OutboxStatus;
  /** Shown to the person for review or rejection. */
  message?: string;
  /** Number of times sending failed for a reason a retry may fix. */
  attempts: number;
}

/** The server's answer for one change, as sent by the sync route. */
export type ServerOutcome =
  | {
      state: "done";
      serverOrderId?: string;
      orderNo?: number;
      warning?: string;
    }
  | { state: "rejected"; message: string }
  | { state: "review"; message: string }
  | { state: "retry"; message: string };
