"use client";

import { useEffect, useState } from "react";

import { Button } from "@/retail/components/ui/button";
import {
  OUTBOX_CHANGED_EVENT,
  discardOutboxEntry,
  flushOutbox,
  listOutbox,
} from "@/retail/features/offline/outbox";
import { ORDER_STATUS, PAYMENT_METHODS } from "@/retail/constants/app";
import { cn } from "@/retail/lib/utils";

import type {
  QueuedEntry,
  OutboxStatus,
} from "@/retail/features/offline/outboxTypes";
import type { QueuedOperation } from "@/retail/lib/validations/offline.schema";

const STATUS_LABEL: Record<OutboxStatus, string> = {
  waiting: "Waiting to send",
  review: "Needs review",
  rejected: "Not saved",
};

/**
 * Lists changes made on this device that the shop has not saved yet. A person can
 * send them now or discard one. Renders nothing when there are none.
 */
export function OfflineOutbox() {
  const [entries, setEntries] = useState<QueuedEntry[]>([]);
  const [sending, setSending] = useState(false);

  useEffect(() => {
    let active = true;
    const reload = () => {
      void listOutbox().then((next) => {
        if (active) setEntries(next);
      });
    };
    reload();
    window.addEventListener(OUTBOX_CHANGED_EVENT, reload);
    return () => {
      active = false;
      window.removeEventListener(OUTBOX_CHANGED_EVENT, reload);
    };
  }, []);

  const refresh = async () => {
    setEntries(await listOutbox());
  };

  if (entries.length === 0) return null;

  const sendNow = async () => {
    setSending(true);
    await flushOutbox();
    await refresh();
    setSending(false);
  };

  const discard = async (entry: QueuedEntry) => {
    if (
      !window.confirm("Discard this change? It will not be sent to the shop.")
    )
      return;
    await discardOutboxEntry(entry.op.opId);
    await refresh();
  };

  return (
    <section
      aria-labelledby="offline-outbox"
      className="card-surface space-y-3 p-5"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2
          id="offline-outbox"
          className="font-retail-heading text-lg font-semibold"
        >
          Changes on this device ({entries.length})
        </h2>
        <Button
          type="button"
          size="sm"
          variant="outline"
          onClick={() => void sendNow()}
          disabled={sending}
        >
          {sending ? "Sending…" : "Send now"}
        </Button>
      </div>
      <p className="text-retail-muted-foreground text-sm">
        These are kept on this device until the shop has saved them. Nothing is
        final until it is saved.
      </p>
      <ul className="divide-y">
        {entries.map((entry) => (
          <li
            key={entry.op.opId}
            className="flex flex-wrap items-start justify-between gap-3 py-3 text-sm"
          >
            <span className="min-w-0 space-y-0.5">
              <span className="block font-medium">
                {describeChange(entry.op)}
              </span>
              <span
                className={cn(
                  "block text-xs font-medium",
                  entry.status === "waiting"
                    ? "text-retail-muted-foreground"
                    : "text-amber-700",
                )}
              >
                {STATUS_LABEL[entry.status]}
              </span>
              {entry.message && (
                <span className="text-retail-muted-foreground block text-xs">
                  {entry.message}
                </span>
              )}
            </span>
            <Button
              type="button"
              size="sm"
              variant="ghost"
              onClick={() => void discard(entry)}
            >
              Discard
            </Button>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** A short line for the person, from the stored change. */
function describeChange(op: QueuedOperation): string {
  switch (op.kind) {
    case "create_order":
      return "New order (number given when saved)";
    case "add_payment":
      return `Payment of ${op.amount} by ${PAYMENT_METHODS[op.method]}`;
    case "set_status":
      return `Order status set to ${ORDER_STATUS[op.status].label}`;
    case "add_expense":
      return `Expense: ${op.category} ${op.amount}`;
    case "adjust_stock":
      return `Stock change of ${op.delta > 0 ? "+" : ""}${op.delta} for one item`;
  }
}
